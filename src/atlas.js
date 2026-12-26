import { embed } from './mds.js'
import { families } from './data.js'

export function atlas(el, select) {
  const canvas = el.querySelector('canvas'),
    tip = el.querySelector('#tooltip')
  const ctx = canvas.getContext('2d')
  let points = [],
    coords = [],
    projection,
    pair,
    route = [],
    anchors,
    extras,
    show = true
  let width,
    height,
    hover,
    labels = [],
    locatePoint
  const marker = document.createElement('div')
  marker.className = 'cursor'
  el.append(marker)
  const colors = ['#b64e29', '#226e65']
  function compute(poses, samples, weights) {
    projection = embed(poses, weights, poses === anchors ? projection.points : null)
    anchors = poses
    extras = samples
    coords = [...projection.points, ...samples.map((p) => projection.project(p.q))]
  }
  function draw() {
    if (!width || !pair) return
    ctx.clearRect(0, 0, width, height)
    const all = coords.concat(route)
    const bounds = [0, 1].map((i) => {
      const min = Math.min(...all.map((p) => p[i])),
        max = Math.max(...all.map((p) => p[i]))
      return [(max + min) / 2, Math.max(max - min, 0.001)]
    })
    const scale = Math.min((width - 46) / bounds[0][1], (height - 52) / bounds[1][1])
    function locate([x, y]) {
      return [width / 2 + (x - bounds[0][0]) * scale, height / 2 - (y - bounds[1][0]) * scale]
    }
    locatePoint = locate
    points = coords.map(locate)
    function disk([x, y], r, color) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
    }
    const poses = anchors.concat(extras)
    if (show) extras.forEach((p, i) => disk(points[anchors.length + i], 2.5, families[p.family] + '59'))
    ctx.beginPath()
    route.map(locate).forEach(([x, y]) => ctx.lineTo(x, y))
    ctx.setLineDash([4, 4])
    ctx.lineWidth = 1.4
    ctx.strokeStyle = '#484741aa'
    ctx.stroke()
    ctx.setLineDash([])
    anchors.forEach((p, i) => {
      disk(points[i], 6, '#fffefa')
      disk(points[i], 4.7, families[p.family])
    })
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.font = 'bold 12px DM'
    const indices = pair.map((p) => poses.indexOf(p))
    indices.forEach((idx, i) => {
      const [x, y] = points[idx]
      disk([x, y], 14, '#fffefa')
      disk([x, y], 12, colors[i])
      ctx.fillStyle = 'white'
      ctx.fillText(indices[0] === indices[1] ? 'AB' : 'AB'[i], x, y)
    })
    // Label as many landmarks as fit without covering other points.
    const boxes = points.slice(0, anchors.length).map(([x, y]) => [x - 8, y - 8, x + 8, y + 8])
    labels = []
    ctx.textAlign = 'left'
    for (const i of new Set([...indices, ...anchors.keys()])) {
      const [x, y] = points[i],
        text = poses[i].name
      const active = indices.indexOf(i)
      ctx.font = (active < 0 ? '500 11px' : '650 12px') + ' DM'
      const w = ctx.measureText(text).width,
        pad = active < 0 ? 12 : 17
      for (const [l, t] of [
        [x + pad, y],
        [x - pad - w, y],
        [x - w / 2, y - pad - 6],
        [x - w / 2, y + pad + 6],
      ]) {
        if (l < 0 || t < 9 || l + w > width || t > height - 9) continue
        if (boxes.some(([a, b, c, d]) => l < c + 3 && l + w > a - 3 && t < d + 8 && t > b - 8)) continue
        labels.push({ x: l, y: t, w, i })
        boxes.push([l, t - 8, l + w, t + 8])
        ctx.lineWidth = 3
        ctx.strokeStyle = '#fffefa'
        ctx.strokeText(text, l, t)
        ctx.fillStyle = active < 0 ? '#444a46' : colors[active]
        ctx.fillText(text, l, t)
        break
      }
    }
    if (hover >= 0 && points[hover]) {
      const [x, y] = points[hover]
      ctx.beginPath()
      ctx.arc(x, y, 9, 0, 7)
      ctx.lineWidth = 1.4
      ctx.strokeStyle = '#292f2b'
      ctx.stroke()
    }
  }
  function hit(e) {
    let best = 13,
      index = -1
    points.forEach(([x, y], i) => {
      if (!show && i >= anchors.length) return
      const r = Math.hypot(e.offsetX - x, e.offsetY - y) + (i >= anchors.length ? 3 : 0)
      if (r < best) {
        best = r
        index = i
      }
    })
    if (index >= 0) return index
    return (
      labels.find(({ x, y, w }) => e.offsetX >= x && e.offsetX <= x + w && Math.abs(e.offsetY - y) < 8)
        ?.i ?? -1
    )
  }
  function clear() {
    hover = -1
    tip.hidden = true
    draw()
  }
  canvas.onpointerleave = clear
  canvas.onpointermove = (e) => {
    hover = hit(e)
    draw()
    canvas.style.cursor = hover < 0 ? 'default' : 'pointer'
    tip.hidden = hover < 0
    if (hover < 0) return
    tip.textContent = anchors.concat(extras)[hover].name
    tip.style.left = Math.max(0, Math.min(width - tip.offsetWidth, e.offsetX + 8)) + 'px'
    tip.style.top = Math.max(0, e.offsetY - tip.offsetHeight - 14) + 'px'
  }
  canvas.onclick = (e) => {
    const i = hit(e)
    if (i >= 0) select(anchors.concat(extras)[i])
    clear()
  }
  new ResizeObserver(() => {
    width = el.clientWidth
    height = el.clientHeight
    canvas.width = width * devicePixelRatio
    canvas.height = height * devicePixelRatio
    ctx.scale(devicePixelRatio, devicePixelRatio)
    draw()
  }).observe(el)
  document.fonts.ready.then(draw)
  return {
    compute,
    track(q, t) {
      marker.hidden = t === 0 || t === 1
      if (marker.hidden || !locatePoint) return
      const [x, y] = locatePoint(projection.project(q))
      marker.style.left = x + 'px'
      marker.style.top = y + 'px'
    },
    update(selected, path, visible) {
      pair = selected
      route = path.map(projection.project)
      show = visible
      clear()
    },
  }
}
