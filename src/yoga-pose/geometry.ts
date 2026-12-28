import { Quaternion, Vector3 } from 'three'
import {
  offsets,
  parents,
  jointRegion,
  skeleton,
  type PoseRotations,
  type SkeletonState,
} from './rig'

export type FlowMetric = 'position' | 'shape'

// Pelvis supports the two hip connectors and first spine segment, grouped with Spine.
export const region: readonly number[] = jointRegion.map((r, j) => (j === 0 ? 2 : r))

const branches: Vector3[][] = parents.map(() => [])
parents.forEach((parent, j) => {
  if (parent >= 0) branches[parent].push(offsets[j])
})
// Extend the five leaf frames to the display tips (metres).
branches[10].push(new Vector3(0, 0, 0.054))
branches[11].push(new Vector3(0, 0, 0.054))
branches[15].push(new Vector3(0, 0.179, 0))
branches[20].push(new Vector3(0.155, 0, 0))
branches[21].push(new Vector3(-0.155, 0, 0))

export const lengths: readonly number[] = branches.map((edges) =>
  edges.reduce((s, v) => s + v.length(), 0),
)
export const bodyLength: number = lengths.reduce((s, l) => s + l, 0)

// Two-point Gauss-Legendre nodes on [0, 1] integrate squared linear displacement exactly.
const gauss = [0.5 - Math.sqrt(3) / 6, 0.5 + Math.sqrt(3) / 6] as const

interface GaussPoint {
  x: number
  y: number
  z: number
  w: number
  joint: number
}

interface CenteredGauss {
  coords: Float64Array // [x, y, z, w, ...]
  norm2: number
  centroid: Vector3
}

interface CachedSample extends SkeletonState {
  position?: number[][]
  gauss?: GaussPoint[]
  centered?: CenteredGauss
}

const cache = new WeakMap<PoseRotations, CachedSample>()

function sampleOf(q: PoseRotations): CachedSample {
  let sample = cache.get(q)
  if (!sample) {
    const sk = skeleton(q)
    for (const r of sk.world) r.normalize()
    sample = sk
    cache.set(q, sample)
  }
  return sample
}

function positionFeatures({ p, world }: SkeletonState): number[][] {
  return branches.map((edges, j) => {
    const coords: number[] = []
    for (const edge of edges) {
      const delta = edge.clone().applyQuaternion(world[j])
      const scale = Math.sqrt(edge.length() / (2 * bodyLength))
      for (const t of gauss) {
        coords.push(
          (p[j].x + t * delta.x) * scale,
          (p[j].y + t * delta.y) * scale,
          (p[j].z + t * delta.z) * scale,
        )
      }
    }
    return coords
  })
}

function gaussPoints({ p, world }: SkeletonState): GaussPoint[] {
  const pts: GaussPoint[] = []
  branches.forEach((edges, j) => {
    for (const edge of edges) {
      const delta = edge.clone().applyQuaternion(world[j])
      const w = edge.length() / (2 * bodyLength)
      for (const t of gauss) {
        pts.push({
          x: p[j].x + t * delta.x,
          y: p[j].y + t * delta.y,
          z: p[j].z + t * delta.z,
          w,
          joint: j,
        })
      }
    }
  })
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
  contributions: number[]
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

  const out = new Array<number>(parents.length).fill(0)
  const tmp = new Vector3()
  const cA = ua.centroid
  const cB = ub.centroid
  let d2 = 0
  for (let k = 0; k < pa.length; k++) {
    tmp.set(pb[k].x - cB.x, pb[k].y - cB.y, pb[k].z - cB.z).applyQuaternion(rotation)
    const rx = tmp.x - (pa[k].x - cA.x)
    const ry = tmp.y - (pa[k].y - cA.y)
    const rz = tmp.z - (pa[k].z - cA.z)
    const val = pa[k].w * (rx * rx + ry * ry + rz * rz)
    out[pa[k].joint] += val
    d2 += val
  }

  return {
    distance2: d2,
    rotation,
    angle: 2 * Math.acos(Math.min(1, Math.abs(rotation.w))),
    centroidA: cA.clone(),
    centroidB: cB.clone(),
    contributions: out,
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
  const xa = (sa.position ??= positionFeatures(sa))
  const xb = (sb.position ??= positionFeatures(sb))
  let sum = 0
  for (let j = 0; j < xa.length; j++) {
    for (let k = 0; k < xa[j].length; k++) {
      const diff = xa[j][k] - xb[j][k]
      sum += diff * diff
    }
  }
  return sum
}

export function distance2(a: PoseRotations, b: PoseRotations, metric: FlowMetric): number {
  return metric === 'shape' ? quotientDistance2(a, b) : positionDistance2(a, b)
}

export function contributions(a: PoseRotations, b: PoseRotations, metric: FlowMetric): number[] {
  if (metric === 'shape') return align(a, b).contributions
  const sa = sampleOf(a)
  const sb = sampleOf(b)
  const xa = (sa.position ??= positionFeatures(sa))
  const xb = (sb.position ??= positionFeatures(sb))
  return xa.map((row, j) => {
    let val = 0
    for (let k = 0; k < row.length; k++) {
      const diff = row[k] - xb[j][k]
      val += diff * diff
    }
    return val
  })
}
