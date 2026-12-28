import { buildPose, type PoseRotations, type PoseSpec, type Vec3Tuple } from './rig'

export type PoseFamily = 'Standing' | 'Balance' | 'Seated' | 'Floor'

export interface NamedPose {
  readonly name: string
  readonly family: PoseFamily
  readonly q: PoseRotations
}

export const familyColors: Record<PoseFamily, string> = {
  Standing: '#e0417f',
  Balance: '#1f7a8c',
  Seated: '#6c5ce7',
  Floor: '#d97706',
}

const both = (...vectors: Vec3Tuple[]): [Vec3Tuple[], Vec3Tuple[]] => [
  vectors,
  vectors.map(([x, y, z]) => [-x, y, z] as Vec3Tuple),
]

const up = both([0.1, 1, 0])
const wide = both([1, 0, 0])
const forward = both([0, 0, 1])
const prayer = both([0.03, -1, 0.22], [-0.7, 0.75, 0.41])

const stance: PoseSpec = {
  legs: [
    [
      [1, -0.13, 0],
      [0, -1, 0],
    ],
    [[-0.83, -0.56, 0]],
  ],
  feet: [
    [0, 90],
    [0, -10],
  ],
}

const lunge: PoseSpec = {
  legs: [
    [
      [0, -0.17, 1],
      [0, -1, 0],
    ],
    [[0, -0.46, -0.888]],
  ],
  feet: [[], [52]],
}

const staff: PoseSpec = { legs: both([0.015, 0, 1]), feet: [[-82], [-82]] }
const kneel: PoseSpec = { legs: both([0.12, -0.29, 0.96], [0, 0, -1]), ankleFlex: [60, 60] }
const cross: PoseSpec = {
  legs: both([0.8, 0.02, 0.6], [-1, -0.01, 0.22]),
  ankleFlex: [50, 50],
}
const palms: [number[], number[]] = [
  [0, -90],
  [0, 90],
]
const support: PoseSpec = { arms: both([0, -1, 0]), hands: palms }

const poseSpecs: Record<PoseFamily, Record<string, PoseSpec>> = {
  Standing: {
    Mountain: {},
    'Upward Salute': { arms: up, head: [-18] },
    Chair: {
      base: [26],
      arms: both([0.12, 1, 0.45]),
      legs: both([0, -0.68, 0.74], [0, -0.94, -0.34]),
      head: [0],
    },
    'Warrior I': { ...lunge, arms: up, head: [-16] },
    'Warrior II': { ...stance, arms: wide, head: [0, 76] },
    'Reverse Warrior': {
      ...stance,
      torso: [0, 0, 31],
      arms: [[[0.12, 1, 0]], [[-0.68, -0.73, 0]]],
      head: [-40, 54, 34],
    },
    Triangle: {
      legs: [[[0.795, -0.607, 0]], [[-0.57, -0.823, 0]]],
      hands: [[0, 0, 0]],
      feet: [[0, 90], []],
      base: [0, 0, -76],
      arms: [[[0, -1, 0.1]], [[0, 1, 0]]],
      head: [0, -65, -76],
    },
    Star: {
      arms: both([1, 0.32, 0]),
      legs: both([0.58, -0.82, 0]),
      feet: [
        [0, 28],
        [0, -28],
      ],
    },
  },
  Balance: {
    Tree: {
      legs: [
        [
          [0.93, -0.36, 0.12],
          [-0.715, -0.69, -0.04],
        ],
        [[0, -1, 0]],
      ],
      ankleFlex: [45],
      arms: prayer,
    },
    'Warrior III': {
      base: [88],
      arms: forward,
      legs: [[[0, 0, -1]], [[0, -1, 0]]],
      ankleFlex: [0],
      head: [64],
    },
    'Half Moon': {
      base: [0, 0, -87],
      legs: [[[0, -1, 0]], [[-1, 0, 0]]],
      hands: [[0, 0, 0]],
      arms: [[[0, -1, 0.16]], [[0, 1, 0]]],
      feet: [[0, 90]],
      ankleFlex: [null, 0],
      head: [0, -48, -87],
    },
    'Knee Lift': {
      legs: [
        [
          [0, 0, 1],
          [0, -1, 0],
        ],
        [[0, -1, 0]],
      ],
      arms: wide,
    },
    Boat: {
      base: [-37],
      legs: both([0.04, 0.74, 0.67]),
      arms: forward,
      ankleFlex: [58, 58],
      head: [-7],
    },
    Dancer: {
      base: [34],
      legs: [
        [
          [0, -0.5, -0.87],
          [0, 0.91, -0.42],
        ],
        [[0, -1, 0]],
      ],
      arms: [
        [
          [0, -0.74, -0.68],
          [0, -0.48, -0.88],
        ],
        [[0, 0.71, 0.7]],
      ],
      ankleFlex: [48],
      head: [-5],
    },
  },
  Seated: {
    Staff: { ...staff, arms: both([0.06, -0.95, 0.31]) },
    'Upward Staff': { ...staff, arms: up },
    'Seated Fold': {
      ...staff,
      base: [64],
      torso: [78],
      arms: both([0.02, -0.28, 1]),
      head: [91],
    },
    'Easy Seat': { ...cross, arms: both([0.16, -0.96, 0.21], [0.21, -0.51, 0.82]) },
    'Seated Salute': { ...cross, arms: up },
    Thunderbolt: { ...kneel, arms: both([0, -0.94, 0.33], [0, -0.59, 0.8]) },
  },
  Floor: {
    'Downward Dog': {
      base: [136],
      legs: both([0.06, -0.79, -0.61]),
      arms: both([0.03, -0.72, 0.69]),
      feet: [[14], [14]],
      hands: palms,
      head: [148],
    },
    Handstand: {
      base: [180],
      legs: both([0, 1, 0]),
      arms: both([0.06, -1, 0]),
      hands: palms,
      ankleFlex: [40, 40],
      head: [155],
    },
    Tabletop: {
      base: [77],
      legs: both([0, -1, 0], [0, 0, -1]),
      ...support,
      ankleFlex: [60, 60],
    },
    Plank: { base: [71], legs: both([0, -0.28, -0.96]), ...support, feet: [[75], [75]] },
    Cobra: {
      base: [76],
      torso: [22],
      legs: both([0.08, -0.13, -1]),
      arms: both([0.15, -0.8, -0.58], [0.01, -0.88, 0.42]),
      ankleFlex: [60, 60],
      hands: palms,
      head: [-3],
    },
    Locust: {
      base: [66],
      legs: both([0.04, 0.34, -1]),
      arms: both([0.15, -0.14, -1]),
      ankleFlex: [56, 56],
      head: [41],
    },
  },
}

export const catalog: readonly NamedPose[] = (
  Object.entries(poseSpecs) as [PoseFamily, Record<string, PoseSpec>][]
).flatMap(([family, group]) =>
  Object.entries(group).map(([name, spec]) => ({ name, family, q: buildPose(spec) })),
)

export function poseByName(name: string): NamedPose {
  const found = catalog.find((p) => p.name === name)
  if (!found) throw new Error(`Unknown pose: ${name}`)
  return found
}
