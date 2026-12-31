import { embedDistances, type Point2D } from './mds'
import { articulation2 } from './geometry'
import type { FlowFrame } from './flows'
import type { Movement } from './flow-analysis'
import { markerColor } from './flow-colors'

const projections = new WeakMap<readonly FlowFrame[], Point2D[]>()
function projectFlow(frames: readonly FlowFrame[]): Point2D[] {
  const cached = projections.get(frames)
  if (cached) return cached
  const count = Math.min(36, frames.length)
  const anchors = Array.from(
    { length: count },
    (_, i) => frames[Math.round((i * (frames.length - 1)) / (count - 1))],
  )
  const distances = (f: FlowFrame) => anchors.map((a) => articulation2(f.q, a.q))
  const { project } = embedDistances(anchors.map(distances))
  const points = frames.map((f) => project(distances(f)))
  projections.set(frames, points)
  return points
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

interface Stop {
  text: string
  i: number
  /** Whether the flow is here for the first time, rather than returning. */
  first: boolean
}

function keyPoses(frames: readonly FlowFrame[]): Stop[] {
  const seen = new Set<string>()
  return frames.flatMap(({ landmark: text }, i) => {
    if (!text) return []
    const first = !seen.has(text)
    seen.add(text)
    return [{ text, i, first }]
  })
}

/** Label each key pose once: returning to it is the same point on the path. */
function labelPath(
  svg: SVGSVGElement,
  points: readonly Point2D[],
  frames: readonly FlowFrame[],
  w: number,
  h: number,
) {
  const stops = keyPoses(frames).filter(({ first }) => first)
  const dots = stops.map(({ i }) => points[i])
  for (const [cx, cy] of dots) addEl(svg, 'circle', { cx, cy, r: 4, class: 'yp-trace-stop' })

  const labels = stops.map(({ text, i }, k) => {
    const el = addEl(svg, 'text', { 'data-index': i }, text) as SVGTextElement
    const half = el.getComputedTextLength() / 2 + 4
    const [x, y] = dots[k]
    const spots = [
      [0, -18],
      [0, 18],
      [half + 7, 0],
      [-half - 7, 0],
      [half / 2, -17],
      [-half / 2, -17],
      [half / 2, 17],
      [-half / 2, 17],
      [half, -16],
      [-half, -16],
      [half, 16],
      [-half, 16],
      [-half, 25],
      [half, 25],
      [-half, -25],
      [-half / 2, -32],
      [half / 2, -32],
      [-half / 2, 32],
      [half / 2, 32],
      [half, -25],
    ]
      .map(([dx, dy]): Point2D => [Math.max(half, Math.min(w - half, x + dx)), y + dy])
      .filter(([cx, cy]) => {
        // How far the label's edge is from a dot; it must read as belonging to its own.
        const gap = ([u, v]: Point2D) => Math.hypot(Math.max(0, Math.abs(u - cx) - half), v - cy)
        const inside = cx >= half && cx <= w - half && cy >= 10 && cy <= h - 10
        return inside && dots.every((dot, j) => j === k || gap(dot) > Math.max(9, gap(dots[k]) - 8))
      })
    // Prefer spots clear of the path; on a crowded plot, a label may sit on top of it.
    const clear = ([cx, cy]: Point2D) =>
      points.every(([a, b]) => Math.abs(a - cx) >= half || Math.abs(b - cy) >= 11)
    return { el, half, x, y, spots: [...spots.filter(clear), ...spots.filter((s) => !clear(s))] }
  })

  // Place labels one by one. Whenever one finds no room, start over with it going first.
  type Label = (typeof labels)[number]
  let order = labels
  let best = new Map<Label, Point2D>()
  for (let attempt = 0; attempt < 3 * labels.length && best.size < labels.length; attempt++) {
    const placed = new Map<Label, Point2D>()
    for (const label of order) {
      const spot = label.spots.find(([x, y]) =>
        [...placed].every(
          ([other, [u, v]]) => Math.abs(u - x) >= other.half + label.half || Math.abs(v - y) >= 21,
        ),
      )
      if (spot) placed.set(label, spot)
    }
    if (placed.size > best.size) best = placed
    const missed = order.filter((label) => !placed.has(label))
    order = [...missed, ...order.filter((label) => placed.has(label))]
  }
  for (const label of labels) {
    const spot = best.get(label)
    if (!spot) label.el.remove()
    else {
      // Link displaced labels to the correct stop on crowded paths.
      if (Math.abs(spot[1] - label.y) > 22) {
        const target = Math.max(spot[0] - label.half + 5, Math.min(spot[0] + label.half - 5, label.x))
        const line = addEl(svg, 'line', {
          x1: label.x,
          y1: label.y,
          x2: target,
          y2: spot[1],
          stroke: '#a0a9b4',
          'pointer-events': 'none',
        })
        svg.insertBefore(line, svg.querySelector('.yp-trace-stop'))
      }
      label.el.setAttribute('x', String(spot[0]))
      label.el.setAttribute('y', String(spot[1]))
    }
  }
}

/** Read a series at a fractional index. */
export function between(values: readonly number[], i: number): number {
  const k = Math.min(Math.floor(i), values.length - 1)
  const next = values[Math.min(k + 1, values.length - 1)]
  return values[k] + (next - values[k]) * (i - k)
}

interface ChartPlot {
  hit: (e: PointerEvent) => number
  update: (i: number) => void
}

function drawPath(
  svg: SVGSVGElement,
  coords: readonly Point2D[],
  frames: readonly FlowFrame[],
  movement: readonly Movement[],
): ChartPlot {
  const w = svg.clientWidth
  const h = svg.clientHeight
  const bounds = [0, 1].map((k) => {
    const values = coords.map((p) => p[k])
    const min = Math.min(...values)
    const max = Math.max(...values)
    return { center: (max + min) / 2, span: Math.max(max - min, 0.0001) }
  })
  const [a, b] = bounds
  const scale = Math.min((w - 60) / a.span, (h - 66) / b.span)
  const points: Point2D[] = coords.map(([x, y]) => [
    w / 2 + (x - a.center) * scale,
    h / 2 - (y - b.center) * scale,
  ])
  const axes = [0, 1].map((k) => points.map((p) => p[k]))
  const cumLen = [0]
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i]
    const [u, v] = points[i - 1]
    cumLen.push(cumLen[cumLen.length - 1] + Math.hypot(x - u, y - v))
  }
  svg.replaceChildren()
  const d = 'M' + points.join('L')
  addEl(svg, 'path', { d, class: 'yp-trace-future' })
  // The projected path may cross or retrace itself. Reveal each run in time
  // order using its own screen length, independent of the angular readout.
  const runs: { start: number; end: number; path: SVGElement }[] = []
  for (let start = 0; start < points.length - 1;) {
    const region = movement[start].dominant
    let end = start + 1
    while (end < points.length - 1 && movement[end].dominant === region) end++
    if (region && cumLen[end] > cumLen[start]) {
      const path = addEl(svg, 'path', { d: 'M' + points.slice(start, end + 1).join('L'), class: 'yp-trace-past' })
      path.style.stroke = markerColor(region)
      runs.push({ start, end, path })
    }
    start = end
  }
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
      for (const { start, end, path } of runs) {
        const visible = i > start
        const display = visible ? '' : 'none'
        if (path.style.display !== display) path.style.display = display
        if (!visible) continue
        if (i >= end) {
          if (path.hasAttribute('stroke-dasharray')) path.removeAttribute('stroke-dasharray')
        } else
          path.setAttribute(
            'stroke-dasharray',
            between(cumLen, i) - cumLen[start] + ' ' + (cumLen[end] - cumLen[start] + 1),
          )
      }
      cursor.style.fill = markerColor(movement[Math.floor(i)].dominant)
      const at = axes.map((axis) => between(axis, i))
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

  const stops = keyPoses(frames)
  for (const { i } of stops) {
    addEl(svg, 'circle', { cx: x(times[i]), cy: track, r: 4, class: 'yp-trace-stop' })
  }
  // Labels sit in rows beneath the track. First visits to a pose are placed ahead of returns to
  // it, and on a narrow screen returns go unlabelled.
  const roomy = width > 30 * stops.length
  const rows: [number, number][][] = [[], [], []]
  const returns = roomy ? stops.filter((s) => !s.first) : []
  for (const { text, i } of [...stops.filter((s) => s.first), ...returns]) {
    const label = addEl(svg, 'text', { 'data-index': i }, text) as SVGTextElement
    const half = label.getComputedTextLength() / 2
    const spots = [0, 7, -7, 14, -14].flatMap((nudge) =>
      rows.map((row, k) => ({ row, k, at: x(times[i]) + nudge })),
    )
    const spot = spots
      .map((s) => ({ ...s, at: Math.max(half, Math.min(width - half, s.at)) }))
      .find(({ row, at }) => row.every(([l, r]) => at + half + 6 < l || at - half - 6 > r))
    if (!spot) {
      label.remove()
      continue
    }
    spot.row.push([spot.at - half, spot.at + half])
    label.setAttribute('x', String(spot.at))
    label.setAttribute('y', String(track + 19 + spot.k * line))
  }
  svg.style.height = `${track + 11 + line * rows.filter((row) => row.length).length}px`
  const cursor = addEl(svg, 'circle', { cy: track, r: 7, class: 'yp-trace-cursor' })

  return {
    hit(event) {
      const target = event.target as Element | null
      if (target?.hasAttribute('data-index')) return Number(target.getAttribute('data-index'))
      const at = event.clientX - svg.getBoundingClientRect().left
      return times.reduce((best, t, i) => (Math.abs(x(t) - at) < Math.abs(x(times[best]) - at) ? i : best), 0)
    },
    update(i) {
      const at = x(between(times, i))
      past.setAttribute('d', `M${margin} ${track}H${at}`)
      cursor.setAttribute('cx', String(at))
    },
  }
}

export interface FlowTrace {
  load: (samples: readonly FlowFrame[], movement: readonly Movement[]) => void
  update: (index: number) => void
  dispose: () => void
}

export function createTrace(
  pathContainer: HTMLElement,
  timelineContainer: HTMLElement,
  onSeek: (index: number) => void,
): FlowTrace {
  let frames: readonly FlowFrame[] = []
  let times: number[] = []
  let coords: Point2D[] = []
  let movement: readonly Movement[] = []
  let current = 0
  const observers: ResizeObserver[] = []

  function chart(
    container: HTMLElement,
    className: string,
    label: string,
    drawFn: (svg: SVGSVGElement) => ChartPlot,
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
      svg.setAttribute(
        'aria-valuetext',
        `${between(times, i).toFixed(1)} seconds. ${movement[Math.floor(i)].explanation}`,
      )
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
      onSeek(plot.hit(e))
    })
    svg.addEventListener('pointermove', (e) => {
      if (plot && svg.hasPointerCapture(e.pointerId)) onSeek(plot.hit(e))
    })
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
    drawPath(svg, coords, frames, movement),
  )
  const timeline = chart(timelineContainer, 'yp-trace-timeline', 'Moment in the flow', (svg) =>
    drawTimeline(svg, frames, times),
  )
  const render = () => {
    path.render()
    timeline.render()
  }
  document.fonts.ready.then(render)

  return {
    load(samples, steps) {
      movement = steps
      frames = samples
      current = 0
      times = frames.map((f) => f.time - frames[0].time)
      coords = projectFlow(frames)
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
