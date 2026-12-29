import type { Vector3 } from 'three'
import { BACK, FRONT, choreograph, type Foot, type Key } from './choreography'
import type { FlowMetric } from './geometry'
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

/** What a teacher would call out, from the moment the body starts to move. */
export interface Cue {
  time: number
  /** The pose being entered, or the step being taken. */
  pose: string
  breath: string
}

export interface Flow {
  name: string
  sanskrit: string
  /** Landmark pictured in the flow picker. */
  cover: string
  /** What to notice on the path, on the mat and by shape only. */
  caption: Readonly<Record<FlowMetric, string>>
  frames: readonly FlowFrame[]
  cues: readonly Cue[]
}

const mountain = { pelvis: [0, 0.925], spine: [0, 0, 0], feet: [FRONT, FRONT], arms: 4, palms: 'forward' } as const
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
const upwardDog = { pelvis: [0.02, 0.22], spine: [60, 0, -22], ...back(108) } as const
const downDog = { pelvis: [-0.53, 0.74], spine: [124, 131, 142], ...back(14) } as const

/** A pose, the seconds taken to move into it, and the seconds it is then held. */
type Step = Omit<Key, 't'> & {
  over: number
  hold?: number
  breath: 'Inhale' | 'Exhale'
  /** What to call a step on the way to a pose, which is not labelled on the path. */
  via?: string
  /** What to call out while the pose is held, if it is more than a pause. */
  stay?: string
}

function timed(steps: readonly Step[]): Key[] {
  let t = 0
  return steps.flatMap(({ over, hold = 0, name, breath: _, via: __, stay: ___, ...pose }) => {
    const arrive = (t += over)
    t += hold
    return hold ? [{ ...pose, name, t: arrive }, { ...pose, t }] : [{ ...pose, name, t }]
  })
}

function called(steps: readonly Step[]): Cue[] {
  let t = 0
  return steps.flatMap(({ over, hold = 0, name, via, breath, stay }) => {
    const pose = name ?? via ?? ''
    const start = t
    const arrive = start + over
    t = arrive + hold
    return stay ? [{ time: start, pose, breath }, { time: arrive, pose, breath: stay }] : [{ time: start, pose, breath }]
  })
}

const flowOf = (steps: readonly Step[]) => ({ frames: choreograph(timed(steps)), cues: called(steps) })

const opening: Step = { over: 0, hold: 0.5, name: 'Mountain', breath: 'Exhale', ...mountain }
const closing: Step = { over: 1.9, hold: 0.5, name: 'Mountain', breath: 'Exhale', ...mountain }

/** Forward Fold, Half Lift, and a step back to the hands. */
const stepBack: readonly Step[] = [
  { over: 2.1, hold: 0.4, name: 'Forward Fold', breath: 'Exhale', ...fold },
  { over: 1.5, hold: 0.4, name: 'Half Lift', breath: 'Inhale', ...halfLift },
  { over: 1.8, via: 'Step back', breath: 'Exhale', ...lunge('left') },
]
const stepForward: readonly Step[] = [
  { over: 1.4, via: 'Step forward', breath: 'Inhale', ...lunge('left') },
  { over: 1.8, hold: 0.4, name: 'Half Lift', breath: 'Inhale', ...halfLift },
  { over: 1.5, hold: 0.4, name: 'Forward Fold', breath: 'Exhale', ...fold },
]

/** Down through Low Plank and Upward Dog to Downward Dog, from hands and feet. */
const vinyasa: readonly Step[] = [
  { over: 1.2, via: 'Plank', breath: 'Exhale', ...plank },
  { over: 1.4, hold: 0.3, name: 'Low Plank', breath: 'Exhale', ...lowPlank },
  { over: 1.7, hold: 0.5, name: 'Upward Dog', breath: 'Inhale', ...upwardDog },
  { over: 1.8, hold: 0.6, name: 'Downward Dog', breath: 'Exhale', ...downDog },
]
/** The last Downward Dog is the one to rest in: five breaths in practice, a few seconds here. */
const vinyasaAndStay: readonly Step[] = vinyasa.map((step) =>
  step.name === 'Downward Dog' ? { ...step, hold: 3, stay: 'Stay for five breaths' } : step,
)

// To add a flow, list its steps and give it an entry in `flows`.
const sunSalutationA: readonly Step[] = [
  opening,
  { over: 1.9, hold: 0.5, name: 'Upward Salute', breath: 'Inhale', ...reach },
  ...stepBack,
  ...vinyasaAndStay,
  ...stepForward,
  { over: 2.1, hold: 0.5, name: 'Upward Salute', breath: 'Inhale', ...reach },
  closing,
]

const warriorSide = (front: 'left' | 'right'): readonly Step[] => [
  { over: 1.4, via: 'Step forward', breath: 'Inhale', ...lunge(front) },
  { over: 2.2, hold: 1, name: `Warrior I, ${front}`, breath: 'Inhale', ...warrior(front) },
  { over: 2.2, via: 'Hands to the mat', breath: 'Exhale', ...lunge(front) },
]

const sunSalutationB: readonly Step[] = [
  opening,
  { over: 1.9, hold: 0.6, name: 'Chair', breath: 'Inhale', ...chair },
  ...stepBack,
  ...vinyasa,
  ...warriorSide('right'),
  ...vinyasa,
  ...warriorSide('left'),
  ...vinyasaAndStay,
  ...stepForward,
  { over: 2.1, hold: 0.6, name: 'Chair', breath: 'Inhale', ...chair },
  closing,
]

export const flows: readonly Flow[] = [
  {
    name: 'Sun Salutation A',
    sanskrit: 'Surya Namaskar A',
    cover: 'Downward Dog',
    caption: {
      position:
        'Every point on the line is a moment in the flow. You finish where you began, in Mountain, so the line closes into a loop.',
      shape:
        'Low Plank now lands near Mountain: one long line from head to heels. The shape is close; the work is not, because here your arms hold you off the floor.',
    },
    ...flowOf(sunSalutationA),
  },
  {
    name: 'Sun Salutation B',
    sanskrit: 'Surya Namaskar B',
    cover: 'Warrior I, right',
    caption: {
      position: 'Downward Dog is the hub: the flow sets out from it to each Warrior and comes back.',
      shape:
        'Chair now lands close to Downward Dog: both fold at the hips and reach the arms overhead. Right and left Warrior I are the same pose to a teacher, but this map counts each side separately.',
    },
    ...flowOf(sunSalutationB),
  },
]
