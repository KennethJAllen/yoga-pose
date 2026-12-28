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
const kneel = { legs: both([0.12, -0.29, 0.96], [0, 0, -1]), ankleFlex: [60, 60] }
const cross = {
  legs: both([0.8, 0.02, 0.6], [-1, -0.01, 0.22]),
  ankleFlex: [50, 50],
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
    Tabletop: { base: [77], legs: both([0, -1, 0], [0, 0, -1]), ...support, ankleFlex: [60, 60] },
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
  return data.poses.map(({ name, rotations }, i) => ({
    name: clipName(name, i),
    family: 'MOYO',
    q: decode(rotations, data.up),
  }))
}

function clipName(name, i) {
  if (typeof name !== 'string' || !name.trim()) throw Error('Missing clip name.')
  return 'MOYO ' + (i + 1) + ' · ' + name.slice(0, 60)
}

function decode(rotations, up) {
  if (!Array.isArray(rotations) || rotations.length !== names.length || !['y', 'z'].includes(up))
    throw Error('Expected 22 joint rotations and a vertical axis.')
  const q = rotations.map((row) => {
    if (!Array.isArray(row) || row.length !== 3 || !row.every(Number.isFinite))
      throw Error('Invalid axis-angle vector.')
    const v = new Vector3(...row),
      angle = v.length()
    if (!Number.isFinite(angle)) throw Error('Invalid rotation.')
    return new Quaternion().setFromAxisAngle(v.normalize(), angle)
  })
  if (up === 'z')
    q[0].premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2))
  return q
}

export function importedSequences(data) {
  if (
    data?.format !== 'yoga-sequence-v1' ||
    !Array.isArray(data.sequences) ||
    !data.sequences.length ||
    data.sequences.length > 12
  )
    throw Error('Expected 1–12 sequences.')
  return data.sequences.map(({ name, indices, rotations }, i) => {
    if (
      !Array.isArray(rotations) ||
      rotations.length < 2 ||
      rotations.length > 180 ||
      !Array.isArray(indices) ||
      indices.length !== rotations.length ||
      indices.some((x, j) => !Number.isSafeInteger(x) || x < 0 || (j && x <= indices[j - 1]))
    )
      throw Error('Invalid sequence frames.')
    return {
      name: clipName(name, i),
      frames: rotations.map((frame, j) => ({
        name: 'Frame ' + indices[j],
        family: 'MOYO',
        q: decode(frame, data.up),
      })),
    }
  })
}

// Use a similar number of landmarks from each clip, so long recordings
// don't dominate the covariance. Keep the atlas independent of the DTW path.
export function landmarks(clips) {
  const limit = Math.floor(48 / clips.length)
  return clips.flatMap(({ frames }, i) => {
    const count = Math.min(limit, frames.length)
    return Array.from({ length: count }, (_, j) => {
      const frame = frames[Math.round((j * (frames.length - 1)) / (count - 1))]
      return { ...frame, name: 'Clip ' + (i + 1) + ' · ' + frame.name }
    })
  })
}
