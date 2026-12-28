import { embedDistances, type Point2D } from './mds'
import { distance2, type FlowMetric } from './geometry'
import type { FlowFrame } from './flows'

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
  const named = new Set<string>()
  frames.forEach(({ landmark }, i) => {
    const text = landmark || (i === 0 ? 'Start' : '')
    // A pose the flow returns to is one point on the path, so label it once.
    if (!text || named.has(text)) return
    named.add(text)
    const [x, y] = points[i]
    const label = addEl(svg, 'text', { 'data-index': i }, text) as SVGTextElement
    const half = label.getComputedTextLength() / 2 + 4
    const spots = [
      [0, -18],
      [0, 18],
      [half + 7, 0],
      [-half - 7, 0],
      [half, -16],
      [-half, -16],
      [half, 16],
      [-half, 16],
    ]
      .map(([dx, dy]) => [x + dx, y + dy] as const)
      .filter(
        ([cx, cy]) =>
          cx >= half &&
          cx <= w - half &&
          cy >= 10 &&
          cy <= h - 10 &&
          !boxes.some(([a, b, r]) => Math.abs(a - cx) < r + half && Math.abs(b - cy) < 21),
      )
    // Prefer a spot clear of the path; on a crowded plot, a label may sit on top of it.
    const spot =
      spots.find(([cx, cy]) =>
        points.every(([a, b]) => Math.abs(a - cx) >= half || Math.abs(b - cy) >= 11),
      ) ?? spots[0]
    if (spot) {
      const [cx, cy] = spot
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

/** A slim track through time, with the same key poses marked as on the path. */
function drawTimeline(svg: SVGSVGElement, frames: readonly FlowFrame[], times: readonly number[]): ChartPlot {
  const [margin, track, line] = [9, 12, 17]
  const width = svg.clientWidth
  const x = (t: number) => margin + ((width - 2 * margin) * t) / times[times.length - 1]
  svg.replaceChildren()
  addEl(svg, 'path', { d: `M${margin} ${track}H${width - margin}`, class: 'yp-trace-future' })
  const past = addEl(svg, 'path', { class: 'yp-trace-past' })

  // Labels sit in one row beneath the track, spilling into a second where they would collide.
  const rowEnds = new Array<number>(Math.floor((svg.clientHeight - track - 8) / line)).fill(-Infinity)
  frames.forEach(({ landmark }, i) => {
    const text = landmark || (i === 0 ? 'Start' : '')
    if (!text) return
    const at = x(times[i])
    addEl(svg, 'circle', { cx: at, cy: track, r: 4, class: 'yp-trace-stop' })
    const label = addEl(svg, 'text', { 'data-index': i }, text) as SVGTextElement
    const half = label.getComputedTextLength() / 2
    const ideal = Math.max(half, Math.min(width - half, at))
    // The nearest free spot in each row; a small nudge along is better than losing it.
    const centers = rowEnds.map((end) => Math.max(ideal, end + 6 + half))
    let row = centers.indexOf(ideal)
    if (row < 0) row = centers.findIndex((c) => c < ideal + 14 && c + half <= width)
    if (row < 0) {
      label.remove()
      return
    }
    const center = centers[row]
    rowEnds[row] = center + half
    label.setAttribute('x', String(center))
    label.setAttribute('y', String(track + 19 + row * line))
  })
  const cursor = addEl(svg, 'circle', { cy: track, r: 7, class: 'yp-trace-cursor' })

  return {
    hit(event) {
      const target = event.target as Element | null
      if (target?.hasAttribute('data-index')) return Number(target.getAttribute('data-index'))
      const at = event.clientX - svg.getBoundingClientRect().left
      return times.reduce(
        (best, t, i) => (Math.abs(x(t) - at) < Math.abs(x(times[best]) - at) ? i : best),
        0,
      )
    },
    update(i) {
      const at = x(between(times, i))
      past.setAttribute('d', `M${margin} ${track}H${at}`)
      cursor.setAttribute('cx', String(at))
    },
  }
}

export interface FlowTrace {
  load: (samples: readonly FlowFrame[], metric: FlowMetric) => void
  update: (index: number) => void
  dispose: () => void
}

export function createTrace(
  pathContainer: HTMLElement,
  timelineContainer: HTMLElement,
  onSeek: (index: number) => void,
  onPreview: (index: number | null) => void,
): FlowTrace {
  let frames: readonly FlowFrame[] = []
  let times: number[] = []
  let coords: Point2D[] = []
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
  const timeline = chart(
    timelineContainer,
    'yp-trace-timeline',
    'Moment in the flow',
    (svg) => drawTimeline(svg, frames, times),
    onPreview,
  )
  const render = () => {
    path.render()
    timeline.render()
  }
  document.fonts.ready.then(render)

  return {
    load(samples, metric) {
      frames = samples
      current = 0
      times = frames.map((f) => f.time - frames[0].time)
      coords = projectFlow(frames, metric)
      render()
    },
    update(index) {
      current = index
      path.update(index)
      timeline.update(index)
    },
    dispose() {
      observers.forEach((ro) => ro.disconnect())
      pathContainer.replaceChildren()
      timelineContainer.replaceChildren()
    },
  }
}
