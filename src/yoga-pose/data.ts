import { buildPose, type PoseRotations, type PoseSpec, type Vec3Tuple } from './rig'

export type PoseFamily = 'Standing' | 'Balance' | 'Seated' | 'Floor'

export interface NamedPose {
  readonly name: string
  readonly family: PoseFamily
  readonly q: PoseRotations
}

export const familyColors: Record<PoseFamily, string> = {
  Standing: '#7467cf',
  Balance: '#c47f22',
  Seated: '#4b9a70',
  Floor: '#5482b8',
}

const both = (...vectors: Vec3Tuple[]): [Vec3Tuple[], Vec3Tuple[]] => [
  vectors,
  vectors.map(([x, y, z]) => [-x, y, z] as Vec3Tuple),
]

const up = both([0.1, 1, 0])
const wide = both([1, 0, 0])
const forward = both([0, 0, 1])
const prayer = both([0.03, -1, 0.22], [-0.7, 0.75, 0.41])

// Warrior II base, front leg toward +X. The pelvis faces the long side of the mat but gives
// some way to the front thigh; the spine turns the chest back. Front heel meets back arch,
// and the back toes turn slightly in.
const stance: PoseSpec = {
  base: [0, 20],
  torso: [0, 0],
  legs: [
    [
      [1, -0.13, 0.1],
      [0, -1, 0],
    ],
    [[-0.812, -0.556, -0.09]],
  ],
  feet: [
    [0, 90],
    [0, 10],
  ],
}

// Warrior I base, front leg toward +Z. The back heel is down with the foot and thigh turned
// out 45°, so the pelvis squares to the front only as far as that leg allows. (With the
// back heel lifted and toes forward this would be a crescent lunge.)
const lunge: PoseSpec = {
  base: [0, -15],
  torso: [0, 0],
  legs: [
    [
      [0, -0.17, 1],
      [0, -1, 0],
    ],
    [[-0.04, -0.579, -0.814]],
  ],
  feet: [[], [0, -45]],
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
      // The back hand rests lightly on the back thigh.
      arms: [
        [[0.12, 1, 0]],
        [
          [-0.354, -0.84, -0.411],
          [-0.115, -0.892, 0.436],
        ],
      ],
      head: [-40, 54, 34],
    },
    Triangle: {
      legs: [[[0.774, -0.63, 0.058]], [[-0.569, -0.82, -0.07]]],
      hands: [[0, 0, 0]],
      feet: [
        [0, 90],
        [0, 10],
      ],
      // The top hip rolls slightly toward the floor; the chest stays open to the side.
      base: [20, 0, -65],
      torso: [0, 0, -76],
      arms: [[[0.2, -1, 0.07]], [[0, 1, 0]]],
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
    // Pelvis level and square; the thigh turns out only as far as that allows, and the sole
    // presses into the standing thigh.
    Tree: {
      legs: [
        [
          [0.731, -0.588, 0.346],
          [-0.907, -0.311, -0.283],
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
      // Hips stacked, back leg level, and the trunk dips to bring the fingertips to the floor.
      base: [0, 0, -90],
      torso: [0, 0, -107],
      legs: [[[0, -1, 0]], [[-1, 0, 0]]],
      arms: [[[0, -1, 0]], [[0, 1, 0]]],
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
      // Hips square, chest lifted, and the back hand holds the lifted foot.
      base: [38],
      torso: [28],
      legs: [
        [
          [0, -0.342, -0.94],
          [0, 0.995, 0.1],
        ],
        [[0, -1, 0]],
      ],
      arms: [[[-0.18, -0.07, -0.98]], [[0, 0.71, 0.7]]],
      ankleFlex: [48],
      head: [-5],
    },
  },
  Seated: {
    Staff: { ...staff, arms: both([0.06, -1, 0]), hands: palms },
    'Upward Staff': { ...staff, arms: up },
    'Seated Fold': {
      ...staff,
      base: [64],
      torso: [78],
      arms: both([0.512, -0.393, 0.764], [-0.796, 0.05, 0.603]),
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
      // Pubis, thighs and foot tops stay down; off the floor, this would be Upward Dog.
      base: [75],
      torso: [20],
      legs: both([0.03, -0.08, -1]),
      arms: both([0.129, -0.724, -0.678], [-0.075, -0.471, 0.879]),
      ankleFlex: [70, 70],
      hands: palms,
      head: [-3],
    },
    Locust: {
      // Weight on the pubis and belly; the chest rises by extending the spine.
      base: [84],
      torso: [58],
      legs: both([0.04, 0.25, -1]),
      arms: both([0.15, -0.1, -1]),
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
