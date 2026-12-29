import { buildPose, type Hand, type PoseRotations, type PoseSpec, type Vec3Tuple } from './rig'

export type PoseFamily = 'Standing' | 'Balance' | 'Seated' | 'Floor'

export interface NamedPose {
  readonly name: string
  readonly family: PoseFamily
  readonly q: PoseRotations
}

/** Sanskrit names of the poses in the catalog and the flows. Knee Lift has no settled one. */
const SANSKRIT: Readonly<Record<string, string>> = {
  Mountain: 'Tadasana',
  'Upward Salute': 'Urdhva Hastasana',
  Chair: 'Utkatasana',
  'Warrior I': 'Virabhadrasana I',
  'Warrior II': 'Virabhadrasana II',
  'Reverse Warrior': 'Viparita Virabhadrasana',
  Triangle: 'Utthita Trikonasana',
  Star: 'Utthita Tadasana',
  Tree: 'Vrksasana',
  'Warrior III': 'Virabhadrasana III',
  'Half Moon': 'Ardha Chandrasana',
  Boat: 'Navasana',
  Dancer: 'Natarajasana',
  Staff: 'Dandasana',
  'Staff, Arms Up': 'Urdhva Hasta Dandasana',
  'Seated Fold': 'Paschimottanasana',
  'Easy Seat': 'Sukhasana',
  'Seated Salute': 'Urdhva Hasta Sukhasana',
  Thunderbolt: 'Vajrasana',
  'Downward Dog': 'Adho Mukha Svanasana',
  Handstand: 'Adho Mukha Vrksasana',
  Tabletop: 'Bharmanasana',
  Plank: 'Phalakasana',
  Cobra: 'Bhujangasana',
  Locust: 'Salabhasana',
  'Forward Fold': 'Uttanasana',
  'Half Lift': 'Ardha Uttanasana',
  'Low Plank': 'Chaturanga Dandasana',
  'Upward Dog': 'Urdhva Mukha Svanasana',
}

/** Sanskrit name of a pose, on either side, or an empty string. */
export const sanskrit = (name: string): string => SANSKRIT[name.replace(/, (right|left)$/, '')] ?? ''

const both = (...vectors: Vec3Tuple[]): [Vec3Tuple[], Vec3Tuple[]] => [
  vectors,
  vectors.map(([x, y, z]) => [-x, y, z] as Vec3Tuple),
]

const up = both([0.1, 1, 0])
const forward = both([0, 0, 1])

/** Both hands alike, given for the left. */
const mirrored = (palm: Vec3Tuple, fingers?: Vec3Tuple): [Hand, Hand] => {
  const flip = ([x, y, z]: Vec3Tuple): Vec3Tuple => [-x, y, z]
  return [
    { palm, fingers },
    { palm: flip(palm), fingers: fingers && flip(fingers) },
  ]
}
const pair = (left: Vec3Tuple): [Vec3Tuple, Vec3Tuple] => [left, [-left[0], left[1], left[2]]]

const palmsIn = mirrored([-1, 0, 0])
const palmsDown = mirrored([0, -1, 0])
/** Flat on the mat, fingers forward. */
const planted = mirrored([0, -1, 0], [0, 0, 1])
// Arms overhead turn out from the shoulder: the inner elbows face each other and behind the chest.
const overhead = { arms: up, elbows: pair([-0.5, 0, -0.87]), hands: palmsIn }
/** Palms down with the inner elbows turned up, so the shoulders turn out as the forearms turn in. */
const outstretched = { arms: both([1, 0, 0]), elbows: pair([0, 0.87, 0.5]), hands: palmsDown }
const prayer = {
  arms: both([0.076, -0.939, 0.334], [-0.799, 0.541, 0.264]),
  hands: mirrored([-1, 0, 0], [0, 1, 0.1]),
}
/** The raised arm of a pose open to the side: palm forward, shared between shoulder and forearm. */
const raised = { elbow: [0.7, 0, 0.7] as Vec3Tuple, hand: { palm: [0, 0, 1] } as Hand }

/** Every pose must say where its palms face; the rig cannot know. */
type AuthoredPose = PoseSpec & Required<Pick<PoseSpec, 'hands'>>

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
// Arms straight down from the shoulders, inner elbows turned diagonally in and forward.
const support = { arms: both([0, -1, 0]), elbows: pair([-0.5, 0, 0.87]), hands: planted }

const poseSpecs: Record<PoseFamily, Record<string, AuthoredPose>> = {
  Standing: {
    // Palms forward, which opens the front of the shoulders.
    Mountain: { elbows: pair([0.5, 0, 0.87]), hands: mirrored([0, 0, 1]) },
    'Upward Salute': { ...overhead, head: [-18] },
    Chair: {
      base: [26],
      arms: both([0.12, 1, 0.45]),
      elbows: pair([-0.5, 0.35, -0.8]),
      hands: palmsIn,
      legs: both([0, -0.68, 0.74], [0, -0.94, -0.34]),
      head: [0],
    },
    'Warrior I': { ...lunge, ...overhead, head: [-16] },
    'Warrior II': { ...stance, ...outstretched, head: [0, 76] },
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
      elbows: [
        [-0.5, 0, -0.87],
        [0, 0, 1],
      ],
      // The front palm turned up before the arm rose, so it now faces back.
      hands: [{ palm: [-1, 0, 0] }, { palm: [0.45, -0.54, -0.71] }],
      head: [17, 62, 65],
    },
    Triangle: {
      legs: [[[0.774, -0.63, 0.058]], [[-0.569, -0.82, -0.07]]],
      feet: [
        [0, 90],
        [0, 10],
      ],
      // The top hip rolls slightly toward the floor; the chest stays open to the side.
      base: [20, 0, -65],
      torso: [0, 0, -76],
      arms: [[[0.3, -1, 0.07]], [[0, 1, 0]]],
      elbows: [[-0.7, 0, 0.7], raised.elbow],
      // The lower hand holds the front of the ankle.
      hands: [{ palm: [0, 0, -1], fingers: [0.6, -0.8, 0] }, raised.hand],
      head: [0, -65, -76],
    },
    Star: {
      ...outstretched,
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
      ...prayer,
    },
    'Warrior III': {
      base: [88],
      arms: forward,
      elbows: pair([-0.5, 0.87, 0]),
      hands: palmsIn,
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
      elbows: [[0, 0, 1], raised.elbow],
      hands: [{ palm: [-1, 0, 0] }, raised.hand],
      feet: [[0, 90]],
      ankleFlex: [null, 0],
      // Gaze at the top hand.
      head: [0, -76, -87],
    },
    'Knee Lift': {
      legs: [
        [
          [0, 0, 1],
          [0, -1, 0],
        ],
        [[0, -1, 0]],
      ],
      ...outstretched,
    },
    Boat: {
      base: [-37],
      legs: both([0.04, 0.74, 0.67]),
      arms: forward,
      hands: palmsIn,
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
      // The back shoulder turns out, so the palm holds the foot from the inside.
      elbows: [
        [0.95, -0.3, 0],
        [0.7, 0.5, -0.5],
      ],
      hands: [{ palm: [0.68, -0.73, -0.08] }, { palm: [0, -0.7, 0.71] }],
      ankleFlex: [48],
      head: [-5],
    },
  },
  Seated: {
    Staff: { ...staff, arms: both([0.06, -1, 0]), elbows: pair([0, 0, 1]), hands: planted },
    'Staff, Arms Up': { ...staff, ...overhead },
    'Seated Fold': {
      ...staff,
      base: [64],
      torso: [78],
      arms: both([0.512, -0.393, 0.764], [-0.796, 0.05, 0.603]),
      // The hands wrap around the soles.
      hands: mirrored([-0.6, 0, -0.8]),
      head: [91],
    },
    // Palms rest on the knees in Easy Seat, and on the thighs in Thunderbolt.
    'Easy Seat': {
      ...cross,
      arms: both([0.573, -0.813, -0.107], [-0.005, -0.523, 0.853]),
      hands: mirrored([0, -1, 0], [0.49, -0.27, 0.82]),
    },
    'Seated Salute': { ...cross, ...overhead },
    Thunderbolt: {
      ...kneel,
      arms: both([-0.025, -0.98, 0.199], [-0.223, -0.709, 0.669]),
      hands: mirrored([0, -1, 0], [-0.1, -0.29, 0.95]),
    },
  },
  Floor: {
    'Downward Dog': {
      base: [136],
      legs: both([0.06, -0.79, -0.61]),
      arms: both([0.03, -0.72, 0.69]),
      feet: [[14], [14]],
      elbows: pair([-0.5, 0.6, 0.62]),
      hands: planted,
      head: [148],
    },
    Handstand: {
      base: [180],
      legs: both([0, 1, 0]),
      arms: both([0.06, -1, 0]),
      elbows: pair([-0.5, 0, 0.87]),
      hands: planted,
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
      hands: planted,
      head: [-3],
    },
    Locust: {
      // Weight on the pubis and belly; the chest rises by extending the spine.
      base: [84],
      torso: [58],
      legs: both([0.04, 0.25, -1]),
      arms: both([0.15, -0.1, -1]),
      // Palms to the floor: the arms of Mountain, lying down.
      elbows: pair([0.5, -0.87, 0]),
      hands: palmsDown,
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
