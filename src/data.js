import { Quaternion, Vector3 } from 'three'
import { names, pose, variations } from './rig.js'

export const families = {
  Standing: '#bf572e',
  Balance: '#428476',
  Seated: '#7565aa',
  Floor: '#b38328',
  MOYO: '#3a6c9e',
}

const both = (...vectors) => [vectors, vectors.map(([x, y, z]) => [-x, y, z])]
const up = both([0.1, 1, 0]),
  wide = both([1, 0, 0]),
  forward = both([0, 0, 1])
const prayer = both([0.03, -1, 0.22], [-0.7, 0.75, 0.41])
const stance = {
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
const lunge = {
  legs: [
    [
      [0, -0.17, 1],
      [0, -1, 0],
    ],
    [[0, -0.46, -0.888]],
  ],
  feet: [[], [52]],
}
const staff = { legs: both([0.015, 0, 1]), feet: [[-82], [-82]] }
const kneel = { legs: both([0.12, -0.29, 0.96], [0, 0, -1]), feet: [[-100], [-100]] }
const cross = {
  legs: both([0.8, 0.02, 0.6], [-1, -0.01, 0.22]),
  feet: [
    [-38, -60],
    [-38, 60],
  ],
}
const palms = [
  [0, -90],
  [0, 90],
]
const support = { arms: both([0, -1, 0]), hands: palms }
const poses = {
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
      feet: [[72, 25], []],
      arms: prayer,
    },
    'Warrior III': {
      base: [88],
      arms: forward,
      legs: [[[0, 0, -1]], [[0, -1, 0]]],
      feet: [[-90], []],
      head: [64],
    },
    'Half Moon': {
      base: [0, 0, -87],
      legs: [[[0, -1, 0]], [[-1, 0, 0]]],
      hands: [[0, 0, 0]],
      arms: [[[0, -1, 0.16]], [[0, 1, 0]]],
      feet: [
        [0, 90],
        [0, -90],
      ],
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
      feet: [[-12], [-12]],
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
      feet: [[90], []],
      head: [-5],
    },
  },
  Seated: {
    Staff: { ...staff, arms: both([0.06, -0.95, 0.31]) },
    'Seated Fold': { ...staff, base: [64], torso: [78], arms: both([0.02, -0.28, 1]), head: [91] },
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
    Tabletop: { base: [77], legs: both([0, -1, 0], [0, 0, -1]), ...support, feet: [[-100], [-100]] },
    Plank: { base: [71], legs: both([0, -0.28, -0.96]), ...support, feet: [[75], [75]] },
    Cobra: {
      base: [76],
      torso: [22],
      legs: both([0.08, -0.13, -1]),
      arms: both([0.15, -0.8, -0.58], [0.01, -0.88, 0.42]),
      feet: [[-100], [-100]],
      hands: palms,
      head: [-3],
    },
    Locust: {
      base: [66],
      legs: both([0.04, 0.34, -1]),
      arms: both([0.15, -0.14, -1]),
      feet: [[-90], [-90]],
      head: [41],
    },
  },
}

export const canonical = Object.entries(poses).flatMap(([family, group]) =>
  Object.entries(group).map(([name, spec]) => ({ name, family, q: pose(spec) })),
)

export function synthetic(count = 20) {
  return canonical.flatMap(({ name, family, q }, index) =>
    variations(q, count, 419 + index).map((q, i) => ({
      name: name + ' · ' + (i + 1),
      family,
      q,
      index,
    })),
  )
}

export function imported(data) {
  if (
    data?.format !== 'yoga-pose-v1' ||
    !Array.isArray(data.poses) ||
    !data.poses.length ||
    data.poses.length > 48
  )
    throw Error('Choose a yoga-pose-v1 file with 1–48 poses.')
  return data.poses.map(({ name, rotations }, i) => {
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      !Array.isArray(rotations) ||
      rotations.length !== names.length
    )
      throw Error('Expected a name and 22 joint rotations.')
    const q = rotations.map((row) => {
      if (!Array.isArray(row) || row.length !== 3 || !row.every(Number.isFinite))
        throw Error('Invalid axis-angle vector.')
      const v = new Vector3(...row),
        angle = v.length()
      if (!Number.isFinite(angle)) throw Error('Invalid rotation.')
      return new Quaternion().setFromAxisAngle(v.normalize(), angle)
    })
    if (data.up === 'z')
      q[0].premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2))
    return { name: 'MOYO ' + (i + 1) + ' · ' + name.slice(0, 60), family: 'MOYO', q }
  })
}
