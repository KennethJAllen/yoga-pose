import { distance2 } from './geometry.js'
import { Quaternion } from 'three'
import { parents } from './rig.js'
import take30 from './cmu-30.json' with { type: 'json' }
import take31 from './cmu-31.json' with { type: 'json' }
import take32 from './cmu-32.json' with { type: 'json' }
const clips = [...take30, ...take31, ...take32]

// Approximate visual landmarks, in seconds from the start of each excerpt.
// The original motion capture does not carry pose labels.
const labels = ['Reach', 'Fold', 'Low plank', 'Backbend', 'Down dog']
const moments = [
  [5, 8, 12, 13.6, 15.9],
  [2, 4, 8, 9.2, 10.55],
  [5, 7, 12, 13, 15.5],
  [1, 3, 7, 8, 10],
  [5, 7, 11, 12.8, 15],
  [2, 4, 8, 9, 11],
]

export const recordings = clips.map(({ id, start, stop, deltas }, i) => {
  const duration = (stop - start) / 120
  const row = new Int32Array(parents.length * 4)
  const frames = deltas.map((delta, k) => {
    delta.forEach((value, j) => (row[j] += value))
    const time = Math.round((k * (stop - start)) / (deltas.length - 1)) / 120
    const q = parents.map((_, j) => new Quaternion().fromArray(row, j * 4).normalize())
    return { q, time, name: time.toFixed(2) + ' s', family: 'CMU' }
  })
  moments[i].forEach((t, j) => {
    const frame = frames[Math.round((t / duration) * (frames.length - 1))]
    frame.landmark = labels[j]
    frame.name = labels[j] + ' · ' + frame.name
  })
  return { name: 'Take ' + id + ' · ' + (start ? 'Second' : 'First') + ' flow', frames }
})

// Use full pose distances, never distances in the projected picture.
export function journey(frames, metric) {
  const distance = (a, b) => Math.sqrt(distance2(a.q, b.q, undefined, metric))
  let length = 0
  for (let i = 1; i < frames.length; i++) length += distance(frames[i - 1], frames[i])
  return { length, gap: distance(frames[0], frames.at(-1)) }
}
