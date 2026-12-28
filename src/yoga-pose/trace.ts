import { embedDistances, type Point2D } from './mds'
import { contributions, distance2, region, type FlowMetric } from './geometry'
import { regions } from './rig'
import type { FlowFrame } from './recordings'

function projectFlow(frames: readonly FlowFrame[], metric: FlowMetric): Point2D[] {
  const count = Math.min(metric === 'shape' ? 32 : 40, frames.length)
  const anchors = Array.from(
    { length: count },
    (_, i) => frames[Math.round((i * (frames.length - 1)) / (count - 1))],
  )
  const d2 = anchors.map((a) => anchors.map((b) => distance2(a.q, b.q, metric)))
  const { project } = embedDistances(d2)
  return frames.map((f) => project(anchors.map((a) => distance2(f.q, a.q, metric))))
}

function heatRows(
  frames: readonly FlowFrame[],
  times: readonly number[],
  metric: FlowMetric,
): number[][] {
  const duration = times[times.length - 1]
  const bins = Math.max(1, Math.round(duration / 0.2))
  const dt = duration / bins
  const rows = regions.map(() => new Array<number>(bins).fill(0))
  for (let i = 1; i < times.length; i++) {
    const energy = contributions(frames[i - 1].q, frames[i].q, metric)
    const sums = regions.map(() => 0)
    energy.forEach((value, joint) => (sums[region[joint]] += value))
    const start = times[i - 1]
    const end = times[i]
    for (let j = Math.floor(start / dt); j < bins && j * dt < end; j++) {
      const overlap = Math.min((j + 1) * dt, end) - Math.max(j * dt, start)
      rows.forEach((row, r) => (row[j] += (Math.sqrt(sums[r]) * overlap) / ((end - start) * dt)))
    }
  }
  const speeds = rows.flat().sort((a, b) => a - b)
  const ceiling = speeds[Math.floor(0.98 * speeds.length)] || speeds[speeds.length - 1] || 1
  return rows.map((row) => row.map((speed) => Math.sqrt(Math.min(1, speed / ceiling))))
}

function addEl(
  parent: Element,
  tag: string,
  attributes: Record<string, string | number>,
  label?: string,
): SVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, val] of Object.entries(attributes)) el.setAttribute(k, String(val))
  if (label) el.textContent = label
  parent.append(el)
  return el
}

function labelPath(
  svg: SVGSVGElement,
  points: readonly Point2D[],
  frames: readonly FlowFrame[],
  w: number,
  h: number,
) {
  const boxes: [number, number, number][] = []
  frames.forEach(({ landmark }, i) => {
    const text = landmark || (i === 0 ? 'Start' : '')
    if (!text) return
    const [x, y] = points[i]
    const label = addEl(svg, 'text', { 'data-index': i }, text) as SVGTextElement
    const half = label.getComputedTextLength() / 2 + 4
    for (const [dx, dy] of [
      [0, -18],
      [0, 18],
      [half + 7, 0],
      [-half - 7, 0],
      [half, -16],
      [-half, -16],
      [half, 16],
      [-half, 16],
    ]) {
      const cx = x + dx
      const cy = y + dy
      if (cx < half || cx > w - half || cy < 10 || cy > h - 10) continue
      if (boxes.some(([a, b, r]) => Math.abs(a - cx) < r + half && Math.abs(b - cy) < 21)) continue
      if (points.some(([a, b]) => Math.abs(a - cx) < half && Math.abs(b - cy) < 11)) continue
      boxes.push([cx, cy, half])
      label.setAttribute('x', String(cx))
      label.setAttribute('y', String(cy))
      addEl(svg, 'circle', { cx: x, cy: y, r: 4, class: 'yp-trace-stop' })
      return
    }
    label.remove()
  })
}

/** Read a series at a fractional index. */
function between(values: readonly number[], i: number): number {
  const k = Math.min(Math.floor(i), values.length - 1)
  const next = values[Math.min(k + 1, values.length - 1)]
  return values[k] + (next - values[k]) * (i - k)
}

interface ChartPlot {
  hit: (e: PointerEvent) => number
  update: (i: number) => void
}

function drawPath(svg: SVGSVGElement, coords: readonly Point2D[], frames: readonly FlowFrame[]): ChartPlot {
  const w = svg.clientWidth
  const h = svg.clientHeight
  const bounds = [0, 1].map((k) => {
    const values = coords.map((p) => p[k])
    const min = Math.min(...values)
    const max = Math.max(...values)
    return { center: (max + min) / 2, span: Math.max(max - min, 0.0001) }
  })
  const [a, b] = bounds
  const scale = Math.min((w - 104) / a.span, (h - 72) / b.span)
  const points: Point2D[] = coords.map(([x, y]) => [
    w / 2 + (x - a.center) * scale,
    h / 2 - (y - b.center) * scale,
  ])
  const cumLen = [0]
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i]
    const [u, v] = points[i - 1]
    cumLen.push(cumLen[cumLen.length - 1] + Math.hypot(x - u, y - v))
  }
  svg.replaceChildren()
  const d = 'M' + points.join('L')
  addEl(svg, 'path', { d, class: 'yp-trace-future' })
  const trail = addEl(svg, 'path', { d, class: 'yp-trace-past' })
  labelPath(svg, points, frames, w, h)
  const cursor = addEl(svg, 'g', { class: 'yp-trace-cursor' })
  addEl(cursor, 'circle', { r: 13, opacity: 0.16 })
  addEl(cursor, 'circle', { r: 6.5, stroke: '#ffffff', 'stroke-width': 2.5 })

  return {
    hit(event) {
      const target = event.target as Element | null
      if (target?.hasAttribute('data-index')) return Number(target.getAttribute('data-index'))
      const box = svg.getBoundingClientRect()
      const x = event.clientX - box.left
      const y = event.clientY - box.top
      let best = 0
      let min = Infinity
      points.forEach(([u, v], i) => {
        const dist2 = (u - x) ** 2 + (v - y) ** 2
        if (dist2 < min) {
          best = i
          min = dist2
        }
      })
      return best
    },
    update(i) {
      trail.setAttribute('stroke-dasharray', `${between(cumLen, i)} ${cumLen[cumLen.length - 1] + 1}`)
      const at = [0, 1].map((k) => between(points.map((p) => p[k]), i))
      cursor.setAttribute('transform', `translate(${at})`)
    },
  }
}

function drawHeat(svg: SVGSVGElement, rows: readonly (readonly number[])[], times: readonly number[]): ChartPlot {
  const left = 48
  const width = svg.clientWidth - left - 4
  const duration = times[times.length - 1]
  const x = (t: number) => left + (width * t) / duration
  svg.replaceChildren()
  const displayOrder = [3, 0, 2, 1] // Head, Arms, Spine, Legs
  displayOrder.forEach((r, i) => {
    const y = 8 + i * 25
    addEl(svg, 'text', { x: 0, y: y + 11 }, regions[r])
    const cell = width / rows[r].length
    const gap = cell < 4 ? 0 : Math.min(cell / 5, 1.4)
    addEl(svg, 'rect', { x: left, y, width, height: 20, rx: 3, fill: '#eceef1' })
    rows[r].forEach((level, j) => {
      addEl(svg, 'rect', {
        x: left + (gap ? cell * j + gap / 2 : Math.round(cell * j)),
        y,
        width: gap ? cell - gap : Math.round(cell * (j + 1)) - Math.round(cell * j),
        height: 20,
        rx: gap,
        fill: '#e0417f',
        opacity: level,
      })
    })
  })
  const step = [1, 2, 5, 10, 20, 30, 60].find((n) => (n * width) / duration > 48) ?? 60
  for (let t = 0; t <= duration; t += step) {
    addEl(svg, 'line', { x1: x(t), x2: x(t), y1: 112, y2: 117, stroke: '#b8bdc4' })
    addEl(
      svg,
      'text',
      { x: x(t), y: 129, 'text-anchor': x(t) > left + width - 15 ? 'end' : 'middle' },
      `${t}s`,
    )
  }
  const cursor = addEl(svg, 'g', { class: 'yp-trace-cursor' })
  addEl(cursor, 'path', { d: 'M0 4V110', stroke: '#ffffff', 'stroke-width': 4 })
  addEl(cursor, 'path', { d: 'M0 4V110', stroke: 'currentColor', 'stroke-width': 2 })
  addEl(cursor, 'path', { d: 'M-4 0H4L0 6Z' })

  return {
    hit(event) {
      const t = (duration * (event.clientX - svg.getBoundingClientRect().left - left)) / width
      return times.reduce(
        (best, s, i) => (Math.abs(s - t) < Math.abs(times[best] - t) ? i : best),
        0,
      )
    },
    update(i) {
      cursor.setAttribute('transform', `translate(${x(between(times, i))},0)`)
    },
  }
}

export interface FlowTrace {
  load: (samples: readonly FlowFrame[], metric: FlowMetric) => void
  update: (index: number) => void
  intensity: (index: number) => number[]
  dispose: () => void
}

export function createTrace(
  pathContainer: HTMLElement,
  heatContainer: HTMLElement,
  onSeek: (index: number) => void,
  onPreview: (index: number | null) => void,
): FlowTrace {
  let frames: readonly FlowFrame[] = []
  let times: number[] = []
  let coords: Point2D[] = []
  let rows: number[][] = []
  let current = 0
  const observers: ResizeObserver[] = []

  function chart(
    container: HTMLElement,
    className: string,
    label: string,
    drawFn: (svg: SVGSVGElement) => ChartPlot,
    preview?: (index: number | null) => void,
  ) {
    const svg = addEl(container, 'svg', {
      class: className,
      role: 'slider',
      'aria-label': label,
      tabindex: 0,
      'aria-valuemin': 0,
    }) as SVGSVGElement
    let plot: ChartPlot | null = null
    const update = (i: number) => {
      if (!plot) return
      plot.update(i)
      svg.setAttribute('aria-valuenow', String(Math.round(i)))
      svg.setAttribute('aria-valuetext', `${between(times, i).toFixed(1)} seconds`)
    }
    const render = () => {
      if (!frames.length || !svg.clientWidth || !svg.clientHeight) {
        plot = null
        return
      }
      plot = drawFn(svg)
      svg.setAttribute('aria-valuemax', String(frames.length - 1))
      update(current)
    }
    const ro = new ResizeObserver(render)
    ro.observe(svg)
    observers.push(ro)

    svg.addEventListener('pointerdown', (e) => {
      if (!plot || e.button !== 0) return
      svg.setPointerCapture(e.pointerId)
      preview?.(null)
      onSeek(plot.hit(e))
    })
    svg.addEventListener('pointermove', (e) => {
      if (!plot) return
      if (svg.hasPointerCapture(e.pointerId)) onSeek(plot.hit(e))
      else if (e.pointerType === 'mouse') preview?.(plot.hit(e))
    })
    svg.addEventListener('pointerleave', () => preview?.(null))
    svg.addEventListener('keydown', (e) => {
      if (!plot) return
      const max = times.length - 1
      const map: Record<string, number> = {
        ArrowLeft: Math.round(current) - 1,
        ArrowDown: Math.round(current) - 1,
        ArrowRight: Math.round(current) + 1,
        ArrowUp: Math.round(current) + 1,
        Home: 0,
        End: max,
      }
      if (map[e.key] == null) return
      e.preventDefault()
      onSeek(Math.max(0, Math.min(map[e.key], max)))
    })
    return { render, update }
  }

  const path = chart(pathContainer, 'yp-trace-path', 'Follow the pose path', (svg) =>
    drawPath(svg, coords, frames),
  )
  const heat = chart(
    heatContainer,
    'yp-trace-heat',
    'Explore movement over time',
    (svg) => drawHeat(svg, rows, times),
    onPreview,
  )
  document.fonts.ready.then(path.render)

  return {
    load(samples, metric) {
      frames = samples
      current = 0
      times = frames.map((f) => f.time - frames[0].time)
      coords = projectFlow(frames, metric)
      rows = heatRows(frames, times, metric)
      path.render()
      heat.render()
    },
    update(index) {
      current = index
      path.update(index)
      heat.update(index)
    },
    intensity(index) {
      const count = rows[0].length
      // Blend between bin centres so the highlight never flickers.
      const at = (between(times, index) / times[times.length - 1]) * count - 0.5
      return rows.map((row) => between(row, Math.max(0, Math.min(count - 1, at))))
    },
    dispose() {
      observers.forEach((ro) => ro.disconnect())
      pathContainer.replaceChildren()
      heatContainer.replaceChildren()
    },
  }
}
