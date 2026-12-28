import type { Vector3 } from 'three'
import { BACK, FRONT, choreograph, type Foot, type Key } from './choreography'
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

// Flat back, hands on the shins.
const halfLift = { pelvis: [-0.07, 0.915], spine: [78, 88, 72], feet: [FRONT, FRONT], arms: -32 } as const
const chair = { pelvis: [-0.175, 0.762], spine: [26, 26, 0], feet: [FRONT, FRONT], arms: 156 } as const

const back = (pitch: number) =>
  ({ feet: [[BACK, pitch], [BACK, pitch]], straight: [1, 1], arms: 'planted' }) as const

/** Legs of a split stance, with the back leg straight. */
const stance = (front: 'left' | 'right', foot: Foot) =>
  front === 'left'
    ? ({ feet: [FRONT, foot], straight: [0, 1] } as const)
    : ({ feet: [foot, FRONT], straight: [1, 0] } as const)
const lunge = (front: 'left' | 'right') =>
  ({ pelvis: [-0.17, 0.42], spine: [66, 74, 48], ...stance(front, [BACK, 66]), arms: 'planted' }) as const
// The back heel is down and turned out, so the pelvis gives way toward that leg.
const warrior = (front: 'left' | 'right') =>
  ({
    pelvis: [-0.42, 0.62],
    spine: [0, 0, -16],
    turn: front === 'left' ? -15 : 15,
    ...stance(front, [BACK, 0, 45]),
    arms: 180,
  }) as const

const plank = { pelvis: [-0.154, 0.44], spine: [73, 73, 62], ...back(67) } as const
const lowPlank = { pelvis: [-0.055, 0.235], spine: [87, 87, 68], ...back(86) } as const
const backbend = { pelvis: [0.02, 0.22], spine: [60, 0, -22], ...back(108) } as const
const downDog = { pelvis: [-0.53, 0.74], spine: [124, 131, 142], ...back(14) } as const

/** A pose, the seconds taken to move into it, and the seconds it is then held. */
type Step = Omit<Key, 't'> & { over: number; hold?: number }

function timed(steps: readonly Step[]): Key[] {
  let t = 0
  return steps.flatMap(({ over, hold = 0, name, ...pose }) => {
    const arrive = (t += over)
    t += hold
    return hold ? [{ ...pose, name, t: arrive }, { ...pose, t }] : [{ ...pose, name, t }]
  })
}

/** Down through Low plank and Backbend to Down dog, from hands and feet. */
const vinyasa: readonly Step[] = [
  { over: 1.2, ...plank },
  { over: 1.4, hold: 0.3, name: 'Low plank', ...lowPlank },
  { over: 1.7, hold: 0.5, name: 'Backbend', ...backbend },
  { over: 1.8, hold: 1.2, name: 'Down dog', ...downDog },
]

// To add a flow, list its steps and give it an entry in `flows`.
const sunSalutationA: readonly Step[] = [
  { over: 0, hold: 0.5, ...mountain },
  { over: 1.9, hold: 0.5, name: 'Reach', ...reach },
  { over: 2.1, hold: 0.4, name: 'Fold', ...fold },
  { over: 1.3, ...lunge('left') },
  ...vinyasa,
  { over: 1.4, ...lunge('left') },
  { over: 1.4, hold: 0.4, name: 'Fold', ...fold },
  { over: 2.1, hold: 0.5, name: 'Reach', ...reach },
  { over: 1.9, hold: 0.5, ...mountain },
]

const warriorSide = (front: 'left' | 'right'): readonly Step[] => [
  { over: 1.4, ...lunge(front) },
  { over: 2.2, hold: 1, name: `Warrior I, ${front}`, ...warrior(front) },
  { over: 2.2, ...lunge(front) },
  ...vinyasa,
]

const sunSalutationB: readonly Step[] = [
  { over: 0, hold: 0.5, ...mountain },
  { over: 1.9, hold: 0.6, name: 'Chair', ...chair },
  { over: 2.1, hold: 0.4, name: 'Fold', ...fold },
  { over: 1.5, hold: 0.4, name: 'Half lift', ...halfLift },
  { over: 1.8, ...lunge('left') },
  ...vinyasa,
  ...warriorSide('right'),
  ...warriorSide('left'),
  { over: 1.4, ...lunge('left') },
  { over: 1.8, hold: 0.4, name: 'Half lift', ...halfLift },
  { over: 1.5, hold: 0.4, name: 'Fold', ...fold },
  { over: 2.1, hold: 0.6, name: 'Chair', ...chair },
  { over: 1.9, hold: 0.5, ...mountain },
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
    frames: choreograph(timed(sunSalutationA)),
  },
  {
    name: 'Sun Salutation B',
    cover: 'Warrior I, right',
    caption: {
      position:
        'Down dog is the hub: the path leaves it for each Warrior in turn. The two look stacked only because the map is flat; they are 0.53 m apart.',
      shape:
        'Chair lands close to Down dog. The two Warriors stay apart: they are mirror images, which no rotation can match.',
    },
    frames: choreograph(timed(sunSalutationB)),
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
