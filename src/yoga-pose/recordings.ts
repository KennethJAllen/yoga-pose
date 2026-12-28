import { Quaternion, type Vector3 } from 'three'
import { parents, type PoseRotations } from './rig'
import { distance2, type FlowMetric } from './geometry'
import take30 from './cmu-30.json'
import take31 from './cmu-31.json'
import take32 from './cmu-32.json'

interface RawClip {
  id: number
  start: number
  stop: number
  deltas: number[][]
}

export interface FlowFrame {
  q: PoseRotations
  time: number
  name: string
  landmark?: string
  /** Pelvis position on the mat, where known; the recordings store rotations only. */
  root?: Vector3
}

export interface Recording {
  name: string
  frames: FlowFrame[]
}

const clips: RawClip[] = [...take30, ...take31, ...take32]
const labels = ['Reach', 'Fold', 'Low plank', 'Backbend', 'Down dog'] as const
const moments: readonly (readonly number[])[] = [
  [5, 8, 12, 13.6, 15.9],
  [2, 4, 8, 9.2, 10.55],
  [5, 7, 12, 13, 15.5],
  [1, 3, 7, 8, 10],
  [5, 7, 11, 12.8, 15],
  [2, 4, 8, 9, 11],
]

export const recordings: readonly Recording[] = clips.map(({ id, start, stop, deltas }, i) => {
  const duration = (stop - start) / 120
  const row = new Int32Array(parents.length * 4)
  const frames: FlowFrame[] = deltas.map((delta, k) => {
    delta.forEach((value, j) => (row[j] += value))
    const time = Math.round((k * (stop - start)) / (deltas.length - 1)) / 120
    const q = parents.map((_, j) => new Quaternion().fromArray(row, j * 4).normalize())
    return { q, time, name: time.toFixed(2) + ' s' }
  })
  moments[i].forEach((t, j) => {
    const frame = frames[Math.round((t / duration) * (frames.length - 1))]
    frame.landmark = labels[j]
    frame.name = labels[j] + ' · ' + frame.name
  })
  return { name: `Take ${id} · ${start ? 'Second' : 'First'} flow`, frames }
})

export function journey(
  frames: readonly FlowFrame[],
  metric: FlowMetric,
): { length: number; gap: number } {
  const dist = (a: FlowFrame, b: FlowFrame) => Math.sqrt(distance2(a.q, b.q, metric))
  let length = 0
  for (let i = 1; i < frames.length; i++) length += dist(frames[i - 1], frames[i])
  return { length, gap: dist(frames[0], frames[frames.length - 1]) }
}
