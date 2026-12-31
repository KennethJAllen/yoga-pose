import { Quaternion, Vector3 } from 'three'
import { framedPose, type PoseRotations } from './rig'
import type { AlignmentResult } from './geometry'
import {
  TONES,
  bestYaw,
  buildFigure,
  extent,
  floorOf,
  makeCamera,
  mix,
  moveFigure,
  paintFigure,
  paintShadow,
  type Bounds,
  type Camera,
  type Figure,
  type Tones,
  type PaintOptions,
} from './figure'

const ELEVATION = 0.16
const FLOW_YAW = -1.2
const FLOOR = '#f1f1f2'
const SHADOW = '#e0e1e4'
/** Yoga mat in metres; `middle` is its centre in flow coordinates. */
const MAT = { width: 0.72, length: 1.9, middle: -0.37 }

export interface PoseViewer {
  /** Show one pose with its pelvis at `root`, on a mat that stays still. */
  position: (q: PoseRotations, root: Vector3, regional?: PaintOptions['regional']) => void
  highlight: (segmentTip: number | null) => void
  setComparison: (
    qA: PoseRotations,
    qB: PoseRotations,
    alignment: AlignmentResult,
    aligned: boolean,
    animate?: boolean,
  ) => void
  dispose: () => void
}

interface Comparison {
  qA: PoseRotations
  qB: PoseRotations
  rotation: Quaternion
  centroidA: Vector3
  centroidB: Vector3
  yaw: number
  blend: number
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const slerpPose = (a: PoseRotations, b: PoseRotations, t: number): PoseRotations =>
  a.map((q, i) => q.clone().slerp(b[i], t))

function between(a: Comparison, b: Comparison, t: number): Comparison {
  if (t >= 1) return b
  return {
    qA: a.qA === b.qA ? a.qA : slerpPose(a.qA, b.qA, t),
    qB: a.qB === b.qB ? a.qB : slerpPose(a.qB, b.qB, t),
    rotation: a.rotation.clone().slerp(b.rotation, t),
    centroidA: a.centroidA.clone().lerp(b.centroidA, t),
    centroidB: a.centroidB.clone().lerp(b.centroidB, t),
    yaw: lerp(a.yaw, b.yaw, t),
    blend: lerp(a.blend, b.blend, t),
  }
}

const discRadius = (b: Bounds) => Math.max(0.5, (b.x1 - b.x0) / 2 + 0.1)

/** `resetButton` restores the default view, and is shown only once the view has been changed. */
export function createViewer(
  container: HTMLElement,
  resetButton: HTMLButtonElement,
  { compare = false } = {},
): PoseViewer {
  const canvas = document.createElement('canvas')
  canvas.tabIndex = 0
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'Yoga figure. Drag or use arrow keys to rotate, plus and minus to zoom.')
  container.prepend(canvas)
  const ctx = canvas.getContext('2d')!
  // Each figure is painted on its own layer, then overprinted onto the stage.
  const layer = document.createElement('canvas')
  const ink = layer.getContext('2d')!

  let width = 0
  let height = 0
  let turn = 0
  let elevation = ELEVATION
  let zoom = 1
  let single: { q: PoseRotations; root: Vector3; regional?: PaintOptions['regional'] } | null = null
  let from: Comparison | null = null
  let to: Comparison | null = null
  let highlight: number | null = null
  let shown: Comparison | null = null
  let raf = 0
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

  interface Frame {
    camera: Camera
    scale: number
    x: number
    y: number
  }

  function floorDisc(frame: Frame, fig: Figure, alpha: number) {
    const tilt = frame.camera.toward.y
    if (alpha <= 0.01 || tilt <= 0) return
    const { right, up } = frame.camera
    const flat = new Vector3().crossVectors(right, new Vector3(0, 1, 0))
    const b = extent(fig, right, flat)
    const r = discRadius(b) * frame.scale
    // Painted behind the figures, so the floor never shows through them.
    ctx.globalCompositeOperation = 'destination-over'
    ctx.globalAlpha = alpha
    ctx.fillStyle = SHADOW
    paintShadow(ctx, fig, frame)
    const depth = ((b.y0 + b.y1) / 2) * flat.dot(up)
    ctx.fillStyle = FLOOR
    ctx.beginPath()
    ctx.ellipse(
      frame.x + ((b.x0 + b.x1) / 2) * frame.scale,
      frame.y - depth * frame.scale,
      r,
      r * tilt,
      0,
      0,
      Math.PI * 2,
    )
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  function mat(frame: Frame, fig: Figure) {
    if (frame.camera.toward.y <= 0) return
    const { right, up } = frame.camera
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = SHADOW
    paintShadow(ctx, fig, frame)
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, z]) => {
      const c = new Vector3((x * MAT.width) / 2, 0, (z * MAT.length) / 2)
      return [frame.x + c.dot(right) * frame.scale, frame.y - c.dot(up) * frame.scale] as const
    })
    ctx.fillStyle = ctx.strokeStyle = FLOOR
    ctx.lineJoin = 'round'
    ctx.lineWidth = 6
    ctx.beginPath()
    for (const [x, y] of corners) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.globalCompositeOperation = 'source-over'
  }

  function print(frame: Frame, fig: Figure, tones: Tones, gap = 1, regional?: PaintOptions['regional']) {
    ink.clearRect(0, 0, width, height)
    paintFigure(ink, fig, {
      ...frame,
      tones,
      regional,
      gap: Math.max(1.2, 0.0125 * frame.scale) * gap,
    })
    ctx.globalCompositeOperation = 'multiply'
    ctx.drawImage(layer, 0, 0, width, height)
    ctx.globalCompositeOperation = 'source-over'
  }

  function drawSingle() {
    if (!single) return
    const camera = makeCamera(FLOW_YAW + turn, elevation)
    const fig = buildFigure(single.q)
    const { root } = single
    moveFigure(fig, new Vector3(root.x, root.y, root.z - MAT.middle))
    // One fixed scale for the whole flow, so the dancer never appears to grow or shrink.
    const scale = Math.min(height / 2.45, width / 2.5) * zoom
    const frame = { camera, scale, x: width / 2, y: height / 2 + scale * 0.98 }
    print(frame, fig, TONES.rose, 1, single.regional)
    mat(frame, fig)
  }

  function drawCompare() {
    if (!shown) return
    const { qA, qB, rotation, centroidA, centroidB, yaw, blend: t } = shown
    const camera = makeCamera(yaw + turn, elevation)
    const { right, up } = camera
    const flat = new Vector3().crossVectors(right, new Vector3(0, 1, 0))
    const figA = buildFigure(qA)
    const figB = buildFigure(qB)
    const [a, b] = [extent(figA, right, flat), extent(figB, right, flat)]
    const [wA, wB] = [a.x1 - a.x0, b.x1 - b.x0]
    const total = wA + wB + 0.2

    // Side by side along the screen; aligned, both share the middle.
    const place = (fig: Figure, box: Bounds, x: number) =>
      right
        .clone()
        .multiplyScalar(x - (box.x0 + box.x1) / 2)
        .addScaledVector(flat, -(box.y0 + box.y1) / 2)
        .setY(-floorOf(fig))
    const posA = place(figA, a, ((wA - total) / 2) * (1 - t))
    const apart = place(figB, b, (total - wB) / 2).add(centroidB)
    const together = posA.clone().add(centroidA)
    moveFigure(figA, posA)
    const turnB = new Quaternion().slerp(rotation, t)
    const posB = apart.lerp(together, t)
    moveFigure(figB, posB, turnB, centroidB)

    const [ea, eb] = [extent(figA, right, up), extent(figB, right, up)]
    const x0 = Math.min(ea.x0, eb.x0)
    const x1 = Math.max(ea.x1, eb.x1)
    const y0 = Math.min(ea.y0, eb.y0, -Math.max(discRadius(a), discRadius(b)) * camera.toward.y)
    const y1 = Math.max(ea.y1, eb.y1)
    const scale = Math.min(width / Math.max(1.5, x1 - x0 + 0.2), height / Math.max(1.5, y1 - y0 + 0.24)) * zoom
    const frame = {
      camera,
      scale,
      x: width / 2 - ((x0 + x1) / 2) * scale,
      y: height / 2 + ((y0 + y1) / 2) * scale,
    }
    const tint = (a: Tones, b: Tones): Tones => ({ near: mix(a.near, b.near, t), far: mix(a.far, b.far, t) })
    print(frame, figA, tint(TONES.rose, TONES.roseInk), 1 - t)
    print(frame, figB, tint(TONES.teal, TONES.tealInk), 1 - t)
    if (highlight !== null) {
      const ring = (point: Vector3, color: string) => {
        ctx.beginPath()
        ctx.arc(frame.x + scale * point.dot(right), frame.y - scale * point.dot(up), 11, 0, 2 * Math.PI)
        ctx.lineWidth = 5
        ctx.strokeStyle = '#fff'
        ctx.stroke()
        ctx.lineWidth = 2.5
        ctx.strokeStyle = color
        ctx.stroke()
      }
      const midpoint = (q: PoseRotations) => {
        const { start, end } = framedPose(q).segments.find(({ edge }) => edge.to === highlight)!
        return start.clone().lerp(end, 0.5)
      }
      ring(midpoint(qA).add(posA), '#a62055')
      ring(midpoint(qB).sub(centroidB).applyQuaternion(turnB).add(posB), '#156276')
    }
    floorDisc(frame, figA, 1)
    floorDisc(frame, figB, 1 - t)
  }

  function draw() {
    if (!width || !height) return
    ctx.clearRect(0, 0, width, height)
    if (compare) drawCompare()
    else drawSingle()
  }

  const ro = new ResizeObserver(() => {
    width = container.clientWidth
    height = container.clientHeight
    if (!width || !height) return
    const dpr = Math.min(devicePixelRatio, 3)
    for (const [c, g] of [
      [canvas, ctx],
      [layer, ink],
    ] as const) {
      c.width = Math.round(width * dpr)
      c.height = Math.round(height * dpr)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    draw()
  })
  ro.observe(container)

  function rotate(dx: number, dy: number) {
    turn -= dx
    elevation = Math.max(0, Math.min(1.4, elevation + dy))
    resetButton.hidden = false
    draw()
  }
  function magnify(factor: number) {
    zoom = Math.max(0.6, Math.min(2.8, zoom * factor))
    resetButton.hidden = false
    draw()
  }
  function reset() {
    turn = 0
    elevation = ELEVATION
    zoom = 1
    // Hiding the focused button would drop keyboard users back at the top of the page.
    if (document.activeElement === resetButton) canvas.focus({ preventScroll: true })
    resetButton.hidden = true
    draw()
  }
  resetButton.hidden = true
  resetButton.addEventListener('click', reset)

  let last: { x: number; y: number } | null = null
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId)
    last = { x: e.clientX, y: e.clientY }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!last || !canvas.hasPointerCapture(e.pointerId)) return
    rotate((e.clientX - last.x) * 0.01, (e.clientY - last.y) * 0.009)
    last = { x: e.clientX, y: e.clientY }
  })
  canvas.addEventListener('keydown', (e) => {
    const controls: Record<string, [number, number]> = {
      ArrowLeft: [-0.15, 0],
      ArrowRight: [0.15, 0],
      ArrowUp: [0, 0.1],
      ArrowDown: [0, -0.1],
    }
    if (controls[e.key]) {
      e.preventDefault()
      rotate(...controls[e.key])
    }
    if (e.key === '+' || e.key === '=') magnify(1.15)
    if (e.key === '-') magnify(1 / 1.15)
  })

  return {
    highlight(index) {
      highlight = index
      draw()
    },
    position(q, root, regional) {
      single = { q, root, regional }
      draw()
    },
    setComparison(qA, qB, alignment, aligned, animate = true) {
      const next: Comparison = {
        qA,
        qB,
        rotation: alignment.rotation.clone(),
        centroidA: alignment.centroidA.clone(),
        centroidB: alignment.centroidB.clone(),
        yaw: bestYaw(qA, qB),
        blend: aligned ? 1 : 0,
      }
      cancelAnimationFrame(raf)
      if (!animate || reducedMotion || !shown) {
        shown = to = next
        draw()
        return
      }
      from = shown
      to = next
      const start = performance.now()
      const duration = from.blend === next.blend ? 480 : 900
      const tick = (now: number) => {
        const s = Math.max(0, Math.min(1, (now - start) / duration))
        shown = between(from!, to!, s < 0.5 ? 4 * s ** 3 : 1 - (2 - 2 * s) ** 3 / 2)
        draw()
        if (s < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    },
    dispose() {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.remove()
    },
  }
}
