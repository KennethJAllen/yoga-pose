import type { NamedPose } from './data'
import type { Point2D } from './mds'

function convexHull(pts: readonly Point2D[]): Point2D[] {
  if (pts.length < 3) return [...pts]
  const sorted = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: Point2D[] = []
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0)
      lower.pop()
    lower.push(p)
  }
  const upper: Point2D[] = []
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0)
      upper.pop()
    upper.push(p)
  }
  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

function drawClusterBlob(ctx: CanvasRenderingContext2D, pts: readonly Point2D[], color: string) {
  if (!pts.length) return
  ctx.save()
  ctx.fillStyle = color + '18'
  ctx.strokeStyle = color + '44'
  ctx.lineWidth = 1.25
  if (pts.length === 1) {
    ctx.beginPath()
    ctx.arc(pts[0][0], pts[0][1], 18, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
    return
  }
  if (pts.length === 2) {
    const [a, b] = pts
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
    const r = 16
    ctx.beginPath()
    ctx.arc(a[0], a[1], r, angle + Math.PI / 2, angle + (3 * Math.PI) / 2)
    ctx.arc(b[0], b[1], r, angle - Math.PI / 2, angle + Math.PI / 2)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()
    return
  }
  const hull = convexHull(pts)
  const cx = hull.reduce((s, p) => s + p[0], 0) / hull.length
  const cy = hull.reduce((s, p) => s + p[1], 0) / hull.length
  const expanded: Point2D[] = hull.map(([x, y]) => {
    const dx = x - cx,
      dy = y - cy
    const len = Math.hypot(dx, dy) || 1
    return [x + (dx / len) * 16, y + (dy / len) * 16]
  })
  ctx.beginPath()
  const n = expanded.length
  for (let i = 0; i < n; i++) {
    const p0 = expanded[i]
    const p1 = expanded[(i + 1) % n]
    const mx = (p0[0] + p1[0]) / 2
    const my = (p0[1] + p1[1]) / 2
    if (i === 0) {
      const prev = expanded[n - 1]
      ctx.moveTo((prev[0] + p0[0]) / 2, (prev[1] + p0[1]) / 2)
    }
    ctx.quadraticCurveTo(p0[0], p0[1], mx, my)
  }
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

export interface PoseAtlas {
  setState: (
    poses: readonly NamedPose[],
    coords: readonly Point2D[],
    groups: readonly (string | number)[],
    palette: Record<string | number, string>,
    drawHulls: boolean,
    animate?: boolean,
  ) => void
  setPair: (pair: [NamedPose, NamedPose]) => void
  dispose: () => void
}

export function createAtlas(el: HTMLElement, onSelect: (pose: NamedPose) => void): PoseAtlas {
  const canvas = el.querySelector('canvas')!
  const tip = el.querySelector<HTMLElement>('.yp-tooltip')!
  const ctx = canvas.getContext('2d')!
  const slotColors = ['#e0417f', '#1f7a8c'] as const
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

  let poses: readonly NamedPose[] = []
  let current: Point2D[] = []
  let fromCoords: Point2D[] = []
  let targetCoords: Point2D[] = []
  let screenPoints: Point2D[] = []
  let groups: readonly (string | number)[] = []
  let palette: Record<string | number, string> = {}
  let drawHulls = false
  let pair: [NamedPose | null, NamedPose | null] = [null, null]
  let width = 0
  let height = 0
  let hover = -1
  let labels: { x: number; y: number; w: number; i: number }[] = []
  let raf = 0
  let animStart = 0

  function normalize(coords: readonly Point2D[]): Point2D[] {
    const xs = coords.map((p) => p[0])
    const ys = coords.map((p) => p[1])
    const minX = Math.min(...xs),
      maxX = Math.max(...xs)
    const minY = Math.min(...ys),
      maxY = Math.max(...ys)
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const span = Math.max(maxX - minX, maxY - minY, 1e-4)
    return coords.map(([x, y]) => [(x - cx) / span, (y - cy) / span])
  }

  function draw() {
    if (!width || !height || !current.length) return
    ctx.clearRect(0, 0, width, height)

    const padX = 52
    const padY = 38
    const xs = current.map((p) => p[0])
    const ys = current.map((p) => p[1])
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2
    const spanX = Math.max(Math.max(...xs) - Math.min(...xs), 0.25)
    const spanY = Math.max(Math.max(...ys) - Math.min(...ys), 0.25)
    const scale = Math.min((width - padX * 2) / spanX, (height - padY * 2) / spanY)

    screenPoints = current.map(([x, y]) => [
      width / 2 + (x - cx) * scale,
      height / 2 - (y - cy) * scale,
    ])

    if (drawHulls) {
      const byGroup = new Map<string | number, Point2D[]>()
      groups.forEach((g, i) => {
        const list = byGroup.get(g) ?? []
        list.push(screenPoints[i])
        byGroup.set(g, list)
      })
      for (const [g, pts] of byGroup) drawClusterBlob(ctx, pts, palette[g])
    }

    const indices = pair.map((p) => (p ? poses.indexOf(p) : -1))
    if (indices[0] >= 0 && indices[1] >= 0 && indices[0] !== indices[1]) {
      const [x1, y1] = screenPoints[indices[0]]
      const [x2, y2] = screenPoints[indices[1]]
      ctx.save()
      ctx.beginPath()
      ctx.setLineDash([5, 4])
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.strokeStyle = 'rgba(26, 26, 26, 0.35)'
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.restore()
    }

    const disk = ([x, y]: Point2D, r: number, color: string) => {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
    }

    poses.forEach((_, i) => {
      disk(screenPoints[i], 6.5, '#ffffff')
      disk(screenPoints[i], 5, palette[groups[i]])
    })

    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.font = '600 11.5px "Source Sans 3 Variable", system-ui, sans-serif'
    indices.forEach((idx, i) => {
      if (idx < 0) return
      const [x, y] = screenPoints[idx]
      disk([x, y], 13, '#ffffff')
      disk([x, y], 11, slotColors[i])
      ctx.fillStyle = '#ffffff'
      ctx.fillText(indices[0] === indices[1] ? 'AB' : 'AB'[i], x, y + 0.5)
    })

    const boxes: [number, number, number, number][] = screenPoints.map(([x, y]) => [
      x - 8,
      y - 8,
      x + 8,
      y + 8,
    ])
    labels = []
    ctx.textAlign = 'left'
    const order = new Set<number>(indices.filter((i) => i >= 0))
    if (hover >= 0) order.add(hover)
    for (let i = 0; i < poses.length; i++) order.add(i)

    for (const i of order) {
      const [x, y] = screenPoints[i]
      const text = poses[i].name
      const slot = indices.indexOf(i)
      ctx.font = `${slot < 0 ? 500 : 650} ${slot < 0 ? 11.5 : 12.5}px "Source Sans 3 Variable", system-ui, sans-serif`
      const w = ctx.measureText(text).width
      const pad = slot < 0 ? 10 : 15
      for (const [l, t] of [
        [x + pad, y],
        [x - pad - w, y],
        [x - w / 2, y - pad - 5],
        [x - w / 2, y + pad + 5],
      ] as Point2D[]) {
        if (l < 4 || t < 10 || l + w > width - 4 || t > height - 10) continue
        if (boxes.some(([a, b, c, d]) => l < c + 3 && l + w > a - 3 && t < d + 7 && t > b - 7))
          continue
        labels.push({ x: l, y: t, w, i })
        boxes.push([l, t - 7, l + w, t + 7])
        ctx.lineWidth = 3
        ctx.strokeStyle = '#ffffff'
        ctx.strokeText(text, l, t)
        ctx.fillStyle = slot < 0 ? '#3d3d3d' : slotColors[slot]
        ctx.fillText(text, l, t)
        break
      }
    }

    if (hover >= 0 && screenPoints[hover]) {
      const [x, y] = screenPoints[hover]
      ctx.beginPath()
      ctx.arc(x, y, 9.5, 0, Math.PI * 2)
      ctx.lineWidth = 1.6
      ctx.strokeStyle = '#1a1a1a'
      ctx.stroke()
    }
  }

  function hit(e: PointerEvent | MouseEvent): number {
    let best = 16
    let index = -1
    screenPoints.forEach(([x, y], i) => {
      const r = Math.hypot(e.offsetX - x, e.offsetY - y)
      if (r < best) {
        best = r
        index = i
      }
    })
    if (index >= 0) return index
    return (
      labels.find(
        ({ x, y, w }) => e.offsetX >= x && e.offsetX <= x + w && Math.abs(e.offsetY - y) < 9,
      )?.i ?? -1
    )
  }

  const clearHover = () => {
    hover = -1
    tip.hidden = true
    draw()
  }
  const onMove = (e: PointerEvent) => {
    hover = hit(e)
    draw()
    canvas.style.cursor = hover < 0 ? 'default' : 'pointer'
    tip.hidden = hover < 0
    if (hover < 0) return
    tip.textContent = poses[hover].name
    tip.style.left = Math.max(4, Math.min(width - tip.offsetWidth - 4, e.offsetX + 10)) + 'px'
    tip.style.top = Math.max(4, e.offsetY - tip.offsetHeight - 12) + 'px'
  }
  const onClick = (e: MouseEvent) => {
    const i = hit(e)
    if (i >= 0) onSelect(poses[i])
  }

  canvas.addEventListener('pointerleave', clearHover)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('click', onClick)

  const ro = new ResizeObserver(() => {
    width = el.clientWidth
    height = el.clientHeight
    if (!width || !height) return
    canvas.width = width * devicePixelRatio
    canvas.height = height * devicePixelRatio
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
    draw()
  })
  ro.observe(el)
  document.fonts.ready.then(draw)

  return {
    setState(nextPoses, nextCoords, nextGroups, nextPalette, nextHulls, animate = true) {
      poses = nextPoses
      groups = nextGroups
      palette = nextPalette
      drawHulls = nextHulls
      const norm = normalize(nextCoords)
      if (!current.length || current.length !== norm.length || !animate || reducedMotion) {
        cancelAnimationFrame(raf)
        current = norm.map((p) => [p[0], p[1]])
        targetCoords = norm
        draw()
        return
      }
      cancelAnimationFrame(raf)
      fromCoords = current.map((p) => [p[0], p[1]])
      targetCoords = norm
      animStart = performance.now()
      const duration = 520
      function tick(now: number) {
        const p = Math.min(1, (now - animStart) / duration)
        const ease = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2
        current = fromCoords.map((a, i) => [
          a[0] + (targetCoords[i][0] - a[0]) * ease,
          a[1] + (targetCoords[i][1] - a[1]) * ease,
        ])
        draw()
        if (p < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    },
    setPair(nextPair) {
      pair = nextPair
      draw()
    },
    dispose() {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointerleave', clearHover)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('click', onClick)
    },
  }
}
