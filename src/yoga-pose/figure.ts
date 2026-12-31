import { Quaternion, Vector3 } from 'three'
import type { BodyRegion } from './geometry'
import { skeleton, type PoseRotations } from './rig'

/**
 * Flat, two-dimensional yoga figure.
 *
 * The body is a handful of soft shapes, each the union of closely spaced ellipsoids along a
 * bone or the spine. Projected orthographically, an ellipsoid is just an ellipse, so every
 * shape is a clean silhouette from any angle, with no lighting, seams or mesh.
 */

/** One ellipsoid: a centre and three semi-axes. `gap` scales the cut-out around it. */
interface Blob {
  c: Vector3
  axes: readonly [Vector3, Vector3, Vector3]
  gap: number
}

interface Part {
  region: BodyRegion
  /** Unit vector from the midline out to this limb's side of the body. */
  side?: Vector3
  blobs: Blob[]
}

export interface Figure {
  parts: Part[]
}

export interface Tones {
  /** Body and near limbs. */
  near: string
  /** Limbs on the far side of the body. */
  far: string
}

export interface Camera {
  right: Vector3
  up: Vector3
  toward: Vector3
}

export interface Bounds {
  x0: number
  x1: number
  y0: number
  y1: number
}

export const TONES = {
  rose: { near: '#e0417f', far: '#f2a3c0' },
  teal: { near: '#1f7a8c', far: '#8dbfc9' },
  // Lighter inks for overprinting two aligned figures: they multiply to a soft plum.
  roseInk: { near: '#f184ae', far: '#f9c3d8' },
  tealInk: { near: '#74bcc9', far: '#b9dde3' },
} satisfies Record<string, Tones>

type RGB = readonly [number, number, number]
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as RGB
export function mix(a: string, b: string, t: number): string {
  const [p, q] = [rgb(a), rgb(b)]
  return (
    '#' +
    p
      .map((v, i) =>
        Math.round(v + (q[i] - v) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Smoothly interpolate rows of [t, ...values]. */
function profile(rows: readonly (readonly number[])[], t: number): number[] {
  let i = 1
  while (i < rows.length - 1 && t > rows[i][0]) i++
  const [a, b] = [rows[i - 1], rows[i]]
  const s = smooth(a[0], b[0], t)
  return a.slice(1).map((v, k) => v + (b[k + 1] - v) * s)
}

function ball(c: Vector3, r: number, gap: number): Blob {
  return { c, axes: [new Vector3(r, 0, 0), new Vector3(0, r, 0), new Vector3(0, 0, r)], gap }
}

function bone(
  a: Vector3,
  b: Vector3,
  radii: readonly (readonly number[])[],
  gap: (t: number) => number,
  steps = 22,
): Blob[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    return ball(a.clone().lerp(b, t), profile(radii, t)[0], gap(t))
  })
}

// Radii in metres along each bone: [fraction along the bone, radius].
const THIGH = [
  [0, 0.076],
  [0.35, 0.071],
  [1, 0.045],
]
const SHIN = [
  [0, 0.045],
  [0.28, 0.047],
  [1, 0.026],
]
const UPPER_ARM = [
  [0, 0.044],
  [0.4, 0.039],
  [1, 0.031],
]
const FOREARM = [
  [0, 0.031],
  [0.25, 0.032],
  [1, 0.02],
]
const HAND = [
  [0, 0.02],
  [0.45, 0.025],
  [1, 0.013],
]
const THUMB = [
  [0, 0.014],
  [0.5, 0.011],
  [1, 0.008],
]
// Torso: [fraction pelvis → collar, half-width, half-depth].
const TORSO = [
  [0, 0.128, 0.092],
  [0.18, 0.13, 0.09],
  [0.48, 0.102, 0.074],
  [0.8, 0.136, 0.088],
  [1, 0.118, 0.066],
]

export function buildFigure(q: PoseRotations): Figure {
  const { p, world } = skeleton(q)
  const at = (j: number, x: number, y: number, z: number) =>
    new Vector3(x, y, z).applyQuaternion(world[j]).add(p[j])

  // ---- Torso: ellipsoids swept along a Catmull-Rom curve through the spine ----
  const knots = [at(0, 0, -0.02, 0), p[3], p[6], at(9, 0, 0.045, 0)]
  const frames = [world[0], world[3], world[6], world[9]]
  const torso: Blob[] = []
  const steps = 44
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = Math.min(t * 3, 2.9999)
    const k = Math.floor(u)
    const s = u - k
    const [a, b] = [knots[k], knots[k + 1]]
    const before = knots[k - 1] ?? a.clone().multiplyScalar(2).sub(b)
    const after = knots[k + 2] ?? b.clone().multiplyScalar(2).sub(a)
    const c = new Vector3()
    for (const axis of ['x', 'y', 'z'] as const) {
      const [m, n, o, r] = [before[axis], a[axis], b[axis], after[axis]]
      c[axis] =
        0.5 * (2 * n + (o - m) * s + (2 * m - 5 * n + 4 * o - r) * s * s + (3 * n - m - 3 * o + r) * s ** 3)
    }
    const frame = frames[k].clone().slerp(frames[k + 1], s)
    const [w, d] = profile(TORSO, t)
    torso.push({
      c,
      axes: [
        new Vector3(w, 0, 0).applyQuaternion(frame),
        new Vector3(0, 0.055, 0).applyQuaternion(frame),
        new Vector3(0, 0, d).applyQuaternion(frame),
      ],
      // No cut at the hips or shoulders, where the limbs flow into the body.
      gap: smooth(0.3, 0.5, t) * smooth(0, 0.2, 1 - t),
    })
  }
  // Shoulders slope from the base of the neck to each arm.
  const nape = p[12].clone().lerp(p[9], 0.1)

  // ---- Head and neck ----
  const skull: Blob = {
    c: at(15, 0, 0.062, 0.012),
    axes: [
      new Vector3(0.076, 0, 0).applyQuaternion(world[15]),
      new Vector3(0, 0.102, 0).applyQuaternion(world[15]),
      new Vector3(0, 0, 0.088).applyQuaternion(world[15]),
    ],
    gap: 1,
  }
  const parts: Part[] = [
    { region: 'Torso', blobs: torso },
    {
      region: 'Head',
      blobs: [
        ...bone(
          p[12],
          at(15, 0, 0.03, 0),
          [
            [0, 0.047],
            [1, 0.042],
          ],
          () => 0,
          10,
        ),
        skull,
      ],
    },
  ]

  // Gaps fade out toward a shared joint, so limbs stay attached but read apart where they cross.
  const upperGap = (t: number) => smooth(0.3, 0.6, t) * smooth(0, 0.3, 1 - t)
  const lowerGap = (t: number) => smooth(0.12, 0.42, t)
  const full = () => 1

  for (const k of [0, 1] as const) {
    const s = k ? -1 : 1
    const [hip, knee, ankle, shoulder, elbow, wrist] = [1, 4, 7, 16, 18, 20].map((j) => p[j + k])
    const hipSide = new Vector3(s, 0, 0).applyQuaternion(world[0])
    const armSide = new Vector3(s, 0, 0).applyQuaternion(world[9])
    const heel = at(7 + k, 0, -0.045, -0.026)
    const toe = at(7 + k, 0, -0.06, 0.168)
    parts.push(
      {
        region: 'Arms',
        side: armSide.clone(),
        blobs: bone(
          nape,
          p[16 + k],
          [
            [0, 0.05],
            [1, 0.042],
          ],
          () => 0,
          14,
        ),
      },
      { region: 'Legs', side: hipSide.clone(), blobs: bone(hip, knee, THIGH, upperGap) },
      {
        region: 'Legs',
        side: hipSide.clone(),
        blobs: [
          ...bone(knee, ankle, SHIN, lowerGap),
          ...bone(
            ankle,
            heel,
            [
              [0, 0.027],
              [1, 0.029],
            ],
            full,
            6,
          ),
          ...bone(
            ankle,
            toe,
            [
              [0, 0.027],
              [0.7, 0.019],
              [1, 0.013],
            ],
            full,
            18,
          ),
          ...bone(
            heel,
            toe,
            [
              [0, 0.029],
              [0.7, 0.018],
              [1, 0.013],
            ],
            full,
            18,
          ),
        ],
      },
      { region: 'Arms', side: armSide.clone(), blobs: bone(shoulder, elbow, UPPER_ARM, upperGap) },
      {
        region: 'Arms',
        side: armSide.clone(),
        blobs: [
          ...bone(elbow, wrist, FOREARM, lowerGap),
          ...bone(wrist, at(20 + k, s * 0.135, 0, 0), HAND, full, 12),
          // Small, but enough to tell which way the palm faces.
          ...bone(at(20 + k, s * 0.02, 0, 0.006), at(20 + k, s * 0.066, -0.008, 0.044), THUMB, full, 8),
        ],
      },
    )
  }
  return { parts }
}

/** Rigidly move a figure in place: x → R(x − pivot) + position. */
export function moveFigure(fig: Figure, position: Vector3, rotation?: Quaternion, pivot?: Vector3): Figure {
  for (const { blobs, side } of fig.parts) {
    if (rotation) side?.applyQuaternion(rotation)
    for (const { c, axes } of blobs) {
      if (pivot) c.sub(pivot)
      if (rotation) {
        c.applyQuaternion(rotation)
        for (const a of axes) a.applyQuaternion(rotation)
      }
      c.add(position)
    }
  }
  return fig
}

export function makeCamera(yaw: number, elevation: number): Camera {
  const [cy, sy, ce, se] = [Math.cos(yaw), Math.sin(yaw), Math.cos(elevation), Math.sin(elevation)]
  return {
    right: new Vector3(cy, 0, -sy),
    up: new Vector3(-sy * se, ce, -cy * se),
    toward: new Vector3(sy * ce, se, cy * ce),
  }
}

/** Extent of the figure along two directions (screen right/up by default). */
export function extent(fig: Figure, x: Vector3, y: Vector3): Bounds {
  const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }
  for (const { blobs } of fig.parts) {
    for (const { c, axes } of blobs) {
      const [cx, cy] = [c.dot(x), c.dot(y)]
      const rx = Math.hypot(...axes.map((a) => a.dot(x)))
      const ry = Math.hypot(...axes.map((a) => a.dot(y)))
      b.x0 = Math.min(b.x0, cx - rx)
      b.x1 = Math.max(b.x1, cx + rx)
      b.y0 = Math.min(b.y0, cy - ry)
      b.y1 = Math.max(b.y1, cy + ry)
    }
  }
  return b
}

const WORLD_UP = new Vector3(0, 1, 0)
export const floorOf = (fig: Figure): number => extent(fig, WORLD_UP, WORLD_UP).y0

/**
 * A flattering default angle: near-profile for poses that fold front to back, near-frontal for
 * poses that open sideways. Slightly off-axis so that both sides of the body stay visible.
 */
export function bestYaw(...poses: PoseRotations[]): number {
  let [side, front] = [0, 0]
  for (const q of poses) {
    const { p } = skeleton(q)
    const spread = (axis: 'x' | 'z') => {
      const values = [0, 4, 5, 7, 8, 15, 18, 19, 20, 21].map((j) => p[j][axis])
      return Math.max(...values) - Math.min(...values)
    }
    side += spread('z')
    front += spread('x')
  }
  return side > front * 0.95 ? -1.16 : -0.42
}

export interface PaintOptions {
  camera: Camera
  scale: number
  x: number
  y: number
  tones: Tones
  regional?: Record<BodyRegion, Tones>
  /** Width of the gap between overlapping limbs, in pixels. */
  gap: number
}

function trace(ctx: CanvasRenderingContext2D, blobs: readonly Blob[], o: PaintOptions, grow: number) {
  const { right, up } = o.camera
  ctx.beginPath()
  for (const { c, axes, gap } of blobs) {
    if (grow && gap < 0.02) continue
    // Silhouette of an ellipsoid: eigen-axes of the projected covariance.
    let [xx, xy, yy] = [0, 0, 0]
    for (const a of axes) {
      const [u, v] = [a.dot(right), -a.dot(up)]
      xx += u * u
      xy += u * v
      yy += v * v
    }
    const mean = (xx + yy) / 2
    const diff = Math.hypot((xx - yy) / 2, xy)
    const angle = 0.5 * Math.atan2(2 * xy, xx - yy)
    const rx = Math.sqrt(mean + diff) * o.scale + grow * gap
    const ry = Math.sqrt(Math.max(0, mean - diff)) * o.scale + grow * gap
    const cx = o.x + c.dot(right) * o.scale
    const cy = o.y - c.dot(up) * o.scale
    ctx.moveTo(cx + rx * Math.cos(angle), cy + rx * Math.sin(angle))
    ctx.ellipse(cx, cy, rx, ry, angle, 0, Math.PI * 2)
  }
  ctx.fill()
}

/** Paint back to front onto a transparent layer; gaps are cut out so any background shows. */
export function paintFigure(ctx: CanvasRenderingContext2D, fig: Figure, o: PaintOptions) {
  const { toward } = o.camera
  const ordered = fig.parts
    .map((part) => ({
      part,
      depth: part.blobs.reduce((sum, { c }) => sum + c.dot(toward), 0) / part.blobs.length,
    }))
    .sort((a, b) => a.depth - b.depth)
  for (const { part } of ordered) {
    // Limbs on the far side fade as the figure turns to profile; face-on, everything matches.
    const far = part.side ? smooth(0.35, 0.85, -part.side.dot(toward)) : 0
    const tones = o.regional?.[part.region] ?? o.tones
    const color = mix(tones.near, tones.far, far)
    if (o.gap > 0.05) {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = '#000'
      trace(ctx, part.blobs, o, o.gap)
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = color
    trace(ctx, part.blobs, o, 0)
  }
}

/** The figure's flat footprint on the floor, as a quiet contact shadow. */
export function paintShadow(ctx: CanvasRenderingContext2D, fig: Figure, o: Omit<PaintOptions, 'tones' | 'gap'>) {
  const { right, up } = o.camera
  if (up.x * up.x + up.z * up.z < 1e-6) return
  const tilt = o.camera.toward.y
  if (tilt <= 0) return
  ctx.beginPath()
  for (const { blobs } of fig.parts) {
    for (const { c, axes } of blobs) {
      const r = Math.hypot(...axes.map((a) => a.dot(right))) * o.scale
      const cx = o.x + c.dot(right) * o.scale
      const cy = o.y - (c.x * up.x + c.z * up.z) * o.scale
      ctx.moveTo(cx + r, cy)
      ctx.ellipse(cx, cy, r, r * tilt, 0, 0, Math.PI * 2)
    }
  }
  ctx.fill()
}

/** Small still of a pose for buttons and tooltips. */
export function thumbnail(q: PoseRotations, tones: Tones, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  const dpr = Math.max(2, devicePixelRatio)
  canvas.width = width * dpr
  canvas.height = height * dpr
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  const fig = buildFigure(q)
  const camera = makeCamera(bestYaw(q), 0.1)
  const b = extent(fig, camera.right, camera.up)
  const scale = Math.min((width - 4) / Math.max(b.x1 - b.x0, 0.9), (height - 4) / Math.max(b.y1 - b.y0, 1.15))
  paintFigure(ctx, fig, {
    camera,
    scale,
    x: width / 2 - ((b.x0 + b.x1) / 2) * scale,
    y: height - 2 + b.y0 * scale,
    tones,
    gap: 1,
  })
  return canvas
}
