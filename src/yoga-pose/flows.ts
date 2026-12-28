import type { Vector3 } from 'three'
import { BACK, FRONT, choreograph, type Key } from './choreography'
import { distance2, type FlowMetric } from './geometry'
import type { PoseRotations } from './rig'

export interface FlowFrame {
  q: PoseRotations
  /** Seconds from the start of the flow. */
  time: number
  /** Name shown on the path at this moment. */
  landmark?: string
  /** Pelvis position on the mat. */
  root: Vector3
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

// To add a flow, list its key poses and give it an entry in `flows`. A pose listed twice is held.
const sunSalutationA: readonly Key[] = [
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
  { t: 17.6, name: 'Fold', ...fold },
  { t: 18.0, ...fold },
  { t: 20.1, name: 'Reach', ...reach },
  { t: 20.6, ...reach },
  { t: 22.5, ...mountain },
  { t: 23, ...mountain },
]

export const flows: readonly Flow[] = [
  {
    name: 'Sun Salutation A',
    cover: 'Down dog',
    caption: {
      position:
        'Every moment is a point on the curve. The flow ends where it began, so the curve closes into a loop.',
      shape: 'Low plank folds back near Start: with rotation ignored, it is almost Mountain Pose lying down.',
    },
    frames: choreograph(sunSalutationA),
  },
]

/** Distance travelled through pose space, however fast the flow is performed. */
export function pathLength(frames: readonly FlowFrame[], metric: FlowMetric): number {
  let length = 0
  for (let i = 1; i < frames.length; i++) {
    length += Math.sqrt(distance2(frames[i - 1].q, frames[i].q, metric))
  }
  return length
}
