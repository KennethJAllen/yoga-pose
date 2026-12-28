import { embed } from './mds.js'
import { contributions, region } from './geometry.js'
import { regions } from './rig.js'
import './trace.css'

const weights = [1, 1, 1, 1]

// Fit a single reference plane for this recording, then project every frame
// onto it. Connecting only consecutive observations leaves the endpoints open.
function projectFlow(frames, metric) {
  const count = Math.min(48, frames.length)
  const anchors = Array.from(
    { length: count },
    (_, i) => frames[Math.round((i * (frames.length - 1)) / (count - 1))],
  )
  const { project } = embed(anchors, weights, null, true, metric)
  return frames.map(({ q }) => project(q).slice(0, 2))
}

// Average each region's speed over equal time bins. Split steps crossing a
// boundary proportionally so the integral of speed survives irregular timing.
function heatRows(frames, times, metric) {
  const duration = times.at(-1)
  const bins = Math.max(1, Math.round(duration / 0.2))
  const dt = duration / bins
  const rows = regions.map(() => Array(bins).fill(0))
  for (let i = 1; i < times.length; i++) {
    const energy = contributions(frames[i - 1].q, frames[i].q, weights, metric)
    const sums = regions.map(() => 0)
    energy.forEach((value, joint) => (sums[region[joint]] += value))
    const start = times[i - 1]
    const end = times[i]
    for (let j = Math.floor(start / dt); j < bins && j * dt < end; j++) {
      const overlap = Math.min((j + 1) * dt, end) - Math.max(j * dt, start)
      rows.forEach((row, r) => (row[j] += (Math.sqrt(sums[r]) * overlap) / ((end - start) * dt)))
    }
  }
  // Limit the effect of occasional tracking spikes. Use one shared scale
  // across all regions so the same shade represents the same speed.
  const speeds = rows.flat().sort((a, b) => a - b)
  const ceiling = speeds[Math.floor(0.98 * speeds.length)] || speeds.at(-1) || 1
  return rows.map((row) => row.map((speed) => Math.sqrt(Math.min(1, speed / ceiling))))
}

function add(parent, tag, attributes, label) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v)
  if (label) el.textContent = label
  parent.append(el)
  return el
}

function labelPath(svg, points, frames, w, h) {
  const boxes = []
  frames.forEach(({ landmark }, i) => {
    const text = landmark || (i === 0 ? 'Start' : '')
    if (!text) return
    const [x, y] = points[i]
    const label = add(svg, 'text', { 'data-index': i }, text)
    const half = label.getComputedTextLength() / 2 + 4
    // Prefer open space directly next to the point, then try diagonals.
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
      const cx = x + dx,
        cy = y + dy
      if (cx < half || cx > w - half || cy < 10 || cy > h - 10) continue
      if (boxes.some(([a, b, r]) => Math.abs(a - cx) < r + half && Math.abs(b - cy) < 21)) continue
      if (points.some(([a, b]) => Math.abs(a - cx) < half && Math.abs(b - cy) < 11)) continue
      boxes.push([cx, cy, half])
      label.setAttribute('x', cx)
      label.setAttribute('y', cy)
      add(svg, 'circle', { cx: x, cy: y, r: 4, class: 'trace-stop' })
      return
    }
    label.remove()
  })
}

function drawPath(svg, coords, frames) {
  const w = svg.clientWidth,
    h = svg.clientHeight
  const bounds = [0, 1].map((k) => {
    const values = coords.map((p) => p[k])
    const min = Math.min(...values),
      max = Math.max(...values)
    return { center: (max + min) / 2, span: Math.max(max - min, 0.0001) }
  })
  const [a, b] = bounds
  const scale = Math.min((w - 52) / a.span, (h - 60) / b.span)
  const points = coords.map(([x, y]) => [
    w / 2 + (x - a.center) * scale,
    h / 2 - (y - b.center) * scale,
  ])
  const lengths = [0]
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i],
      [u, v] = points[i - 1]
    lengths.push(lengths.at(-1) + Math.hypot(x - u, y - v))
  }
  svg.replaceChildren()
  const d = 'M' + points.join('L')
  add(svg, 'path', { d, class: 'trace-future' })
  const trail = add(svg, 'path', { d, class: 'trace-past' })
  labelPath(svg, points, frames, w, h)
  const cursor = add(svg, 'g', { class: 'trace-cursor' })
  add(cursor, 'circle', { r: 14, opacity: 0.18 })
  add(cursor, 'circle', { r: 7, stroke: '#fffefa', 'stroke-width': 2.5 })
  return {
    hit(event) {
      if (event.target.hasAttribute('data-index')) return +event.target.getAttribute('data-index')
      const box = svg.getBoundingClientRect()
      const x = event.clientX - box.left,
        y = event.clientY - box.top
      let best = 0,
        min = Infinity
      points.forEach(([u, v], i) => {
        const d = (u - x) ** 2 + (v - y) ** 2
        if (d < min) {
          best = i
          min = d
        }
      })
      return best
    },
    update(i) {
      trail.setAttribute('stroke-dasharray', lengths[i] + ' ' + (lengths.at(-1) + 1))
      cursor.setAttribute('transform', 'translate(' + points[i] + ')')
    },
  }
}

function drawHeat(svg, rows, times) {
  const left = 48,
    width = svg.clientWidth - left - 4
  const duration = times.at(-1)
  const x = (t) => left + (width * t) / duration
  svg.replaceChildren()
  const displayOrder = [3, 0, 2, 1] // Head, arms, spine, legs
  displayOrder.forEach((r, i) => {
    const y = 9 + i * 27
    add(svg, 'text', { x: 0, y: y + 11 }, regions[r])
    const cell = width / rows[r].length
    // At phone widths each bin may occupy just two pixels. Adjacent cells
    // should touch there to avoid moiré from sub-pixel gaps.
    const gap = cell < 4 ? 0 : Math.min(cell / 5, 1.4)
    add(svg, 'rect', { x: left, y, width, height: 22, rx: 3, fill: '#edf0e9' })
    rows[r].forEach((level, j) => {
      add(svg, 'rect', {
        x: left + (gap ? cell * j + gap / 2 : Math.round(cell * j)),
        y,
        width: gap ? cell - gap : Math.round(cell * (j + 1)) - Math.round(cell * j),
        height: 22,
        rx: gap,
        fill: '#07594f',
        opacity: level,
      })
    })
  })
  const step = [1, 2, 5, 10, 20, 30, 60].find((n) => (n * width) / duration > 48) || 60
  for (let t = 0; t <= duration; t += step) {
    add(svg, 'line', { x1: x(t), x2: x(t), y1: 119, y2: 124, stroke: '#aebdb6' })
    add(
      svg,
      'text',
      { x: x(t), y: 137, 'text-anchor': x(t) > left + width - 15 ? 'end' : 'middle' },
      t + 's',
    )
  }
  const cursor = add(svg, 'g', { class: 'trace-cursor' })
  add(cursor, 'path', { d: 'M0 5V117', stroke: '#fffefa', 'stroke-width': 4 })
  add(cursor, 'path', { d: 'M0 5V117', stroke: 'currentColor', 'stroke-width': 2 })
  add(cursor, 'path', { d: 'M-4 0H4L0 7Z' })
  return {
    hit(event) {
      const t = (duration * (event.clientX - svg.getBoundingClientRect().left - left)) / width
      return times.reduce(
        (best, s, i) => (Math.abs(s - t) < Math.abs(times[best] - t) ? i : best),
        0,
      )
    },
    update(i) {
      cursor.setAttribute('transform', 'translate(' + x(times[i]) + ',0)')
    },
  }
}

export function trace(pathContainer, heatContainer, onSeek, onPreview) {
  let frames,
    times,
    coords,
    rows,
    current = 0
  function chart(container, className, label, draw, preview) {
    const svg = add(container, 'svg', {
      class: className,
      role: 'slider',
      'aria-label': label,
      tabindex: 0,
      'aria-valuemin': 0,
    })
    let plot
    function update(i) {
      if (!plot) return
      plot.update(i)
      svg.setAttribute('aria-valuenow', i)
      svg.setAttribute('aria-valuetext', times[i].toFixed(1) + ' seconds')
    }
    function render() {
      if (!frames || !svg.clientWidth || !svg.clientHeight) {
        plot = null
        return
      }
      plot = draw(svg)
      svg.setAttribute('aria-valuemax', frames.length - 1)
      update(current)
    }
    new ResizeObserver(render).observe(svg)
    svg.onpointerdown = (e) => {
      if (!plot || e.button !== 0) return
      svg.setPointerCapture(e.pointerId)
      preview?.(null)
      onSeek(plot.hit(e))
    }
    svg.onpointermove = (e) => {
      if (!plot) return
      if (svg.hasPointerCapture(e.pointerId)) onSeek(plot.hit(e))
      else if (e.pointerType === 'mouse') preview?.(plot.hit(e))
    }
    svg.onpointerleave = () => preview?.(null)
    svg.onkeydown = (e) => {
      if (!plot) return
      const max = times.length - 1
      const index = {
        ArrowLeft: current - 1,
        ArrowDown: current - 1,
        ArrowRight: current + 1,
        ArrowUp: current + 1,
        Home: 0,
        End: max,
      }[e.key]
      if (index == null) return
      e.preventDefault()
      onSeek(Math.max(0, Math.min(index, max)))
    }
    return { render, update }
  }
  const path = chart(pathContainer, 'trace-path', 'Follow the pose path', (svg) =>
    drawPath(svg, coords, frames),
  )
  const heat = chart(
    heatContainer,
    'trace-heat',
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
    // Return the color fractions for the bin under the cursor in rig order.
    intensity(index) {
      const count = rows[0].length
      const bin = Math.min(count - 1, Math.floor((times[index] / times.at(-1)) * count))
      return rows.map((row) => row[bin])
    },
  }
}
