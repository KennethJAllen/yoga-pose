import type { Vector3 } from 'three'
import { BACK, FRONT, choreograph, type Key } from './choreography'
import { distance2, type FlowMetric } from './geometry'
import { recordedFrames } from './recording'
import type { PoseRotations } from './rig'

export interface FlowFrame {
  q: PoseRotations
  /** Seconds from the start of the flow. */
  time: number
  /** Name shown on the path at this moment. */
  landmark?: string
  /** Pelvis position on the mat, where known; the recording stores rotations only. */
  root?: Vector3
}

export interface Flow {
  name: string
  /** Landmark pictured in the flow picker. */
  cover: string
  /** What to notice on the path, with gravity and modulo rotation. */
  caption: Readonly<Record<FlowMetric, string>>
  frames: readonly FlowFrame[]
}

const mountain = { pelvis: [0, 0.925], spine: [0, 0, 0], feet: [FRONT, FRONT], arms: 4 } as const
const reach = { pelvis: [0.015, 0.925], spine: [-2, -10, -20], feet: [FRONT, FRONT], arms: 183 } as const
const fold = { pelvis: [-0.07, 0.9], spine: [118, 166, 176], feet: [FRONT, FRONT], arms: 'planted' } as const
// Flat back, hands on the shins.
const halfLift = { pelvis: [-0.07, 0.915], spine: [78, 88, 72], feet: [FRONT, FRONT], arms: -32 } as const

const back = (pitch: number) =>
  ({ feet: [[BACK, pitch], [BACK, pitch]], straight: [1, 1], arms: 'planted' }) as const
const lunge = {
  pelvis: [-0.17, 0.42],
  spine: [66, 74, 48],
  feet: [FRONT, [BACK, 66]],
  straight: [0, 1],
  arms: 'planted',
} as const
const plank = { pelvis: [-0.154, 0.44], spine: [73, 73, 62], ...back(67) } as const
const lowPlank = { pelvis: [-0.055, 0.235], spine: [87, 87, 68], ...back(86) } as const
const backbend = { pelvis: [0.02, 0.22], spine: [60, 0, -22], ...back(108) } as const
const downDog = { pelvis: [-0.53, 0.74], spine: [124, 131, 142], ...back(14) } as const

// To add a flow, list its key poses here and give it an entry in `flows`. A pose listed twice is held.
const sunSalutation: readonly Key[] = [
  { t: 0, ...mountain },
  { t: 0.5, ...mountain },
  { t: 2.4, name: 'Reach', ...reach },
  { t: 2.9, ...reach },
  { t: 5.0, name: 'Fold', ...fold },
  { t: 5.4, ...fold },
  { t: 6.7, ...lunge },
  { t: 7.9, ...plank },
  { t: 9.3, name: 'Low plank', ...lowPlank },
  { t: 9.6, ...lowPlank },
  { t: 11.3, name: 'Backbend', ...backbend },
  { t: 11.8, ...backbend },
  { t: 13.6, name: 'Down dog', ...downDog },
  { t: 14.8, ...downDog },
  { t: 16.2, ...lunge },
  { t: 17.6, ...fold },
  { t: 18.0, ...fold },
  { t: 20.1, ...reach },
  { t: 20.6, ...reach },
  { t: 22.5, ...mountain },
  { t: 23, ...mountain },
]

const halfSalutation: readonly Key[] = [
  { t: 0, ...mountain },
  { t: 0.5, ...mountain },
  { t: 2.4, name: 'Reach', ...reach },
  { t: 2.9, ...reach },
  { t: 5.0, name: 'Fold', ...fold },
  { t: 5.4, ...fold },
  { t: 6.9, name: 'Half lift', ...halfLift },
  { t: 7.6, ...halfLift },
  { t: 9.1, ...fold },
  { t: 9.5, ...fold },
  { t: 11.6, ...reach },
  { t: 12.1, ...reach },
  { t: 14.0, ...mountain },
  { t: 14.5, ...mountain },
]

const vinyasa: readonly Key[] = [
  { t: 0, name: 'Down dog', ...downDog },
  { t: 0.8, ...downDog },
  { t: 2.6, name: 'Plank', ...plank },
  { t: 3.0, ...plank },
  { t: 4.6, name: 'Low plank', ...lowPlank },
  { t: 4.9, ...lowPlank },
  { t: 6.6, name: 'Backbend', ...backbend },
  { t: 7.1, ...backbend },
  { t: 8.9, ...downDog },
  { t: 9.7, ...downDog },
]

export const flows: readonly Flow[] = [
  {
    name: 'Sun Salutation',
    cover: 'Down dog',
    caption: {
      position:
        'Every moment is a point on the curve. The flow ends where it began, so the curve closes into a loop.',
      shape: 'Low plank folds back near Start: with rotation ignored, it is almost Mountain Pose lying down.',
    },
    frames: choreograph(sunSalutation),
  },
  {
    name: 'Half Salutation',
    cover: 'Half lift',
    caption: {
      position:
        'Down and back up the same way, so the path retraces itself: a line rather than a loop.',
      shape: 'Still out and back, but Half lift now sits about half as far from Start.',
    },
    frames: choreograph(halfSalutation),
  },
  {
    name: 'Vinyasa',
    cover: 'Backbend',
    caption: {
      position:
        'The floor section of a Sun Salutation as a loop of its own, starting and ending in Down dog.',
      shape: 'The loop tightens: Plank, Low plank and Backbend are nearly the same body shape.',
    },
    frames: choreograph(vinyasa),
  },
  {
    name: 'Sun Salutation, recorded',
    cover: 'Reach',
    caption: {
      position:
        'The same sequence performed by a person. Their path is longer than the idealized one and does not quite close.',
      shape: 'Low plank folds back near Start here too, bending the path into a rough figure-eight.',
    },
    frames: recordedFrames(),
  },
]

export function flowByName(name: string): Flow {
  const found = flows.find((f) => f.name === name)
  if (!found) throw new Error(`Unknown flow: ${name}`)
  return found
}

export function journey(
  frames: readonly FlowFrame[],
  metric: FlowMetric,
): { length: number; gap: number } {
  const dist = (a: FlowFrame, b: FlowFrame) => Math.sqrt(distance2(a.q, b.q, metric))
  let length = 0
  for (let i = 1; i < frames.length; i++) length += dist(frames[i - 1], frames[i])
  return { length, gap: dist(frames[0], frames[frames.length - 1]) }
}
