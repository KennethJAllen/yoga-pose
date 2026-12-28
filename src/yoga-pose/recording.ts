import { Quaternion } from 'three'
import { parents } from './rig'
import type { FlowFrame } from './flows'
import take from './cmu-30.json'

/** Seconds at which each landmark pose was reached. */
const landmarks: Readonly<Record<string, number>> = {
  Reach: 5,
  Fold: 8,
  'Low plank': 12,
  Backbend: 13.6,
  'Down dog': 15.9,
}

/** Decode the first Sun Salutation of CMU subject 144, take 30: delta-coded joint rotations at 120 Hz. */
export function recordedFrames(): FlowFrame[] {
  const { start, stop, deltas } = take
  const duration = (stop - start) / 120
  const row = new Int32Array(parents.length * 4)
  const frames: FlowFrame[] = deltas.map((delta, k) => {
    delta.forEach((value, j) => (row[j] += value))
    const time = Math.round((k * (stop - start)) / (deltas.length - 1)) / 120
    return { q: parents.map((_, j) => new Quaternion().fromArray(row, j * 4).normalize()), time }
  })
  for (const [name, t] of Object.entries(landmarks)) {
    frames[Math.round((t / duration) * (frames.length - 1))].landmark = name
  }
  return frames
}
