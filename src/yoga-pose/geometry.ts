import { Quaternion, Vector3 } from 'three'
import { bodyTree, framedPose, names, type PoseRotations, type FramedPose } from './rig'

export type Alignment = 'position' | 'shape'
export interface ComparisonSettings {
  measure: 'position' | 'rotation' | 'combined'
  alignment: Alignment
  scale: number // metres per radian
}

export const defaults: ComparisonSettings = { measure: 'position', alignment: 'position', scale: 0.3 }
export const lengths = names.map((_, j) => bodyTree.edges.reduce((s, e) => (e.from === j ? s + e.length : s), 0))
export const bodyLength = bodyTree.length

// Two-point Gauss-Legendre nodes on [0, 1] integrate squared linear displacement exactly.
const gauss = [0.5 - Math.sqrt(3) / 6, 0.5 + Math.sqrt(3) / 6] as const

interface GaussPoint {
  x: number
  y: number
  z: number
  w: number
}

interface CenteredGauss {
  coords: Float64Array // [x, y, z, w, ...]
  norm2: number
  centroid: Vector3
}

interface CachedSample extends FramedPose {
  joints?: Quaternion[]
  gauss?: GaussPoint[]
  centered?: CenteredGauss
}

const cache = new WeakMap<PoseRotations, CachedSample>()

function sampleOf(q: PoseRotations): CachedSample {
  let sample = cache.get(q)
  if (!sample) {
    sample = framedPose(q)
    cache.set(q, sample)
  }
  return sample
}

function gaussPoints({ segments }: FramedPose): GaussPoint[] {
  const pts: GaussPoint[] = []
  for (const { edge, start, end } of segments) {
    const w = edge.length / (2 * bodyLength)
    for (const t of gauss) {
      const { x, y, z } = start.clone().lerp(end, t)
      pts.push({ x, y, z, w })
    }
  }
  return pts
}

function unitCentered(sample: CachedSample): CenteredGauss {
  const pts = (sample.gauss ??= gaussPoints(sample))
  const n = pts.length
  let cx = 0,
    cy = 0,
    cz = 0
  for (let k = 0; k < n; k++) {
    const p = pts[k]
    cx += p.w * p.x
    cy += p.w * p.y
    cz += p.w * p.z
  }
  const coords = new Float64Array(n * 4)
  let norm2 = 0
  for (let k = 0; k < n; k++) {
    const p = pts[k]
    const dx = p.x - cx,
      dy = p.y - cy,
      dz = p.z - cz
    const o = k * 4
    coords[o] = dx
    coords[o + 1] = dy
    coords[o + 2] = dz
    coords[o + 3] = p.w
    norm2 += p.w * (dx * dx + dy * dy + dz * dz)
  }
  return { coords, norm2, centroid: new Vector3(cx, cy, cz) }
}

type Mat4Arr = [
  [number, number, number, number],
  [number, number, number, number],
  [number, number, number, number],
  [number, number, number, number],
]

// Largest eigenvalue (and optional eigenvector) of a 4x4 real symmetric matrix.
function maxEigen4(m: Mat4Arr, needVector: boolean): { value: number; vector: number[] | null } {
  const a: Mat4Arr = [
    [m[0][0], m[0][1], m[0][2], m[0][3]],
    [m[1][0], m[1][1], m[1][2], m[1][3]],
    [m[2][0], m[2][1], m[2][2], m[2][3]],
    [m[3][0], m[3][1], m[3][2], m[3][3]],
  ]
  const v: Mat4Arr | null = needVector
    ? [
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
        [0, 0, 0, 1],
      ]
    : null
  for (let sweep = 0; sweep < 24; sweep++) {
    let done = true
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const b = a[i][j]
        if (Math.abs(b) < 1e-13) continue
        done = false
        const angle = 0.5 * Math.atan2(2 * b, a[j][j] - a[i][i])
        const c = Math.cos(angle),
          s = Math.sin(angle)
        const x = a[i][i],
          y = a[j][j]
        a[i][i] = c * c * x + s * s * y - 2 * c * s * b
        a[j][j] = s * s * x + c * c * y + 2 * c * s * b
        a[i][j] = a[j][i] = 0
        for (let k = 0; k < 4; k++) {
          if (k !== i && k !== j) {
            const u = a[k][i],
              w = a[k][j]
            a[k][i] = a[i][k] = c * u - s * w
            a[k][j] = a[j][k] = s * u + c * w
          }
          if (v) {
            const u = v[k][i],
              w = v[k][j]
            v[k][i] = c * u - s * w
            v[k][j] = s * u + c * w
          }
        }
      }
    }
    if (done) break
  }
  let best = 0
  for (let i = 1; i < 4; i++) if (a[i][i] > a[best][best]) best = i
  return {
    value: a[best][best],
    vector: v ? [v[0][best], v[1][best], v[2][best], v[3][best]] : null,
  }
}

function buildDavenport(ca: Float64Array, cb: Float64Array): Mat4Arr {
  let sxx = 0,
    sxy = 0,
    sxz = 0,
    syx = 0,
    syy = 0,
    syz = 0,
    szx = 0,
    szy = 0,
    szz = 0
  for (let o = 0; o < ca.length; o += 4) {
    const w = ca[o + 3]
    const dx = ca[o],
      dy = ca[o + 1],
      dz = ca[o + 2]
    const ex = w * cb[o],
      ey = w * cb[o + 1],
      ez = w * cb[o + 2]
    sxx += ex * dx
    sxy += ex * dy
    sxz += ex * dz
    syx += ey * dx
    syy += ey * dy
    syz += ey * dz
    szx += ez * dx
    szy += ez * dy
    szz += ez * dz
  }
  return [
    [sxx + syy + szz, syz - szy, szx - sxz, sxy - syx],
    [syz - szy, sxx - syy - szz, sxy + syx, szx + sxz],
    [szx - sxz, sxy + syx, -sxx + syy - szz, syz + szy],
    [sxy - syx, szx + sxz, syz + szy, -sxx - syy + szz],
  ]
}

export interface AlignmentResult {
  distance2: number
  rotation: Quaternion
  angle: number
  centroidA: Vector3
  centroidB: Vector3
}

/**
 * Exact optimal Procrustes/Kabsch alignment of pose b onto pose a in SE(3)
 * using Horn's quaternion formulation on the two-point Gauss nodes of T.
 */
export function align(a: PoseRotations, b: PoseRotations): AlignmentResult {
  const sa = sampleOf(a)
  const sb = sampleOf(b)
  const ua = (sa.centered ??= unitCentered(sa))
  const ub = (sb.centered ??= unitCentered(sb))
  const pa = sa.gauss!
  const pb = sb.gauss!

  const N = buildDavenport(ua.coords, ub.coords)
  const vec = maxEigen4(N, true).vector!
  const rotation = new Quaternion(vec[1], vec[2], vec[3], vec[0]).normalize()
  if (rotation.w < 0) rotation.set(-rotation.x, -rotation.y, -rotation.z, -rotation.w)

  const tmp = new Vector3()
  const cA = ua.centroid
  const cB = ub.centroid
  let d2 = 0
  for (let k = 0; k < pa.length; k++) {
    tmp.set(pb[k].x - cB.x, pb[k].y - cB.y, pb[k].z - cB.z).applyQuaternion(rotation)
    const rx = tmp.x - (pa[k].x - cA.x)
    const ry = tmp.y - (pa[k].y - cA.y)
    const rz = tmp.z - (pa[k].z - cA.z)
    d2 += pa[k].w * (rx * rx + ry * ry + rz * rz)
  }

  return {
    distance2: d2,
    rotation,
    angle: 2 * Math.acos(Math.min(1, Math.abs(rotation.w))),
    centroidA: cA.clone(),
    centroidB: cB.clone(),
  }
}

export function quotientDistance2(a: PoseRotations, b: PoseRotations): number {
  const sa = sampleOf(a)
  const sb = sampleOf(b)
  const ua = (sa.centered ??= unitCentered(sa))
  const ub = (sb.centered ??= unitCentered(sb))
  const N = buildDavenport(ua.coords, ub.coords)
  return Math.max(0, ua.norm2 + ub.norm2 - 2 * maxEigen4(N, false).value)
}

export function positionDistance2(a: PoseRotations, b: PoseRotations): number {
  const sa = sampleOf(a)
  const sb = sampleOf(b)
  const xa = (sa.gauss ??= gaussPoints(sa))
  const xb = (sb.gauss ??= gaussPoints(sb))
  let sum = 0
  for (let i = 0; i < xa.length; i++) {
    const u = xa[i],
      v = xb[i]
    sum += u.w * ((u.x - v.x) ** 2 + (u.y - v.y) ** 2 + (u.z - v.z) ** 2)
  }
  return sum
}

// Compare net chest and head turns independently of how the rig splits the spine.
export const regions = ['Arms', 'Legs', 'Torso', 'Head'] as const
export type BodyRegion = (typeof regions)[number]

export const relationships = [
  { parent: 0, index: 9, name: 'Torso', region: 'Torso', group: 'torso' },
  { parent: 9, index: 15, name: 'Head', region: 'Head', group: 'head' },
  ...bilateral(0, 0, 1, 'hip', 'Legs'),
  ...bilateral(1, 2, 4, 'knee', 'Legs'),
  ...bilateral(4, 5, 7, 'ankle', 'Legs'),
  ...bilateral(9, 9, 16, 'shoulder', 'Arms'),
  ...bilateral(16, 17, 18, 'elbow', 'Arms'),
  ...bilateral(18, 19, 20, 'hand', 'Arms'),
] as const

function bilateral(leftParent: number, rightParent: number, left: number, name: string, region: BodyRegion) {
  const group = name + 's'
  return [
    { parent: leftParent, index: left, name: 'Left ' + name, region, group },
    { parent: rightParent, index: left + 1, name: 'Right ' + name, region, group },
  ]
}

function localFrames(p: CachedSample) {
  return (p.joints ??= relationships.map(({ parent, index: j }) =>
    p.world[parent].clone().invert().multiply(p.world[j]).normalize(),
  ))
}

// Principal angle from the shorter quaternion chord. Stable near zero and at π.
export function angle(a: Quaternion, b: Quaternion): number {
  const sign = a.dot(b) < 0 ? -1 : 1
  const chord2 =
    (a.w - sign * b.w) ** 2 + (a.x - sign * b.x) ** 2 + (a.y - sign * b.y) ** 2 + (a.z - sign * b.z) ** 2
  return 4 * Math.asin(Math.sqrt(chord2) / 2)
}

/** Optional output contains each joint's contribution to the squared RMS step. */
export function articulation2(a: PoseRotations, b: PoseRotations, contributions?: number[]) {
  const x = localFrames(sampleOf(a)),
    y = localFrames(sampleOf(b))
  let sum = 0
  for (let i = 0; i < x.length; i++) {
    const square = angle(x[i], y[i]) ** 2
    if (contributions) contributions[i] = square / x.length
    sum += square
  }
  return sum / x.length
}

export function metric2(position2: number, rotation2: number, settings: ComparisonSettings) {
  switch (settings.measure) {
    case 'position':
      return position2
    case 'rotation':
      return rotation2
    case 'combined':
      return position2 / settings.scale ** 2 + rotation2
  }
}

export function distance2(a: PoseRotations, b: PoseRotations, settings: ComparisonSettings): number {
  const x =
    settings.measure === 'rotation'
      ? 0
      : settings.alignment === 'shape'
        ? quotientDistance2(a, b)
        : positionDistance2(a, b)
  return metric2(x, settings.measure === 'position' ? 0 : articulation2(a, b), settings)
}

/** Exact integrals of squared position and frame errors on one rigid segment.
 * d and e are the endpoint displacement vectors after any whole-body alignment. */
export function segmentErrors(length: number, d: Vector3, e: Vector3, turn: number) {
  return {
    position2: (length * (d.lengthSq() + d.dot(e) + e.lengthSq())) / 3,
    orientation2: length * turn ** 2,
  }
}

export function comparePoses(a: PoseRotations, b: PoseRotations, settings = defaults) {
  const alignment = align(a, b)
  const aligned = settings.alignment === 'shape'
  const position2 = aligned ? alignment.distance2 : positionDistance2(a, b)
  const rotation2 = articulation2(a, b)
  const pa = sampleOf(a),
    pb = sampleOf(b)
  const x = localFrames(pa),
    y = localFrames(pb)
  const joints = relationships.map(({ index, name }, i) => ({ index, name, angle: angle(x[i], y[i]) }))
  const edges = pa.segments.map(({ edge, frame, start, end }, i) => {
    const other = pb.segments[i]
    const delta = (u: Vector3, v: Vector3) => {
      const z = v.clone()
      if (aligned) z.sub(alignment.centroidB).applyQuaternion(alignment.rotation).add(alignment.centroidA)
      return z.sub(u)
    }
    const d = delta(start, other.start),
      e = delta(end, other.end)
    const r = aligned ? other.frame.clone().premultiply(alignment.rotation) : other.frame
    const turn = angle(frame, r)
    const integral = segmentErrors(edge.length, d, e, turn)
    return {
      edge,
      turn,
      orientation2: integral.orientation2 / bodyLength,
      position2: integral.position2 / bodyLength,
    }
  })
  return {
    alignment,
    joints,
    edges,
    position: Math.sqrt(position2),
    articulation: Math.sqrt(rotation2),
    orientation: Math.sqrt(edges.reduce((s, e) => s + e.orientation2, 0)),
    combined: Math.hypot(Math.sqrt(position2) / settings.scale, Math.sqrt(rotation2)),
  }
}
