import { Quaternion, Vector3 } from 'three'
import { buildFigure, makeCamera, paintFigure, TONES } from './figure'
import { bodyTree, buildPose, framedPose } from './rig'
import { angle, positionDistance2 } from './geometry'
import { degrees } from './distances'

// With arms along X, a local turn about X keeps the whole centerline fixed.
const start = buildPose({
  arms: [[[1, 0, 0]], [[-1, 0, 0]]],
  legs: [[[0.58, -0.82, 0]], [[-0.58, -0.82, 0]]],
  hands: [{ palm: [0, -1, 0] }, { palm: [0, -1, 0] }],
  elbows: [
    [0, 0, 1],
    [0, 0, 1],
  ],
  feet: [
    [0, 28],
    [0, -28],
  ],
})
export function palmPose(turn: number) {
  const q = start.map((r) => r.clone())
  q[20].multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -turn))
  return q
}

export function createBodyView(el: HTMLElement) {
  const canvas = el.querySelector('canvas')!
  const ctx = canvas.getContext('2d')!
  const slider = el.querySelector('input')!
  const select = el.querySelector('select')!
  const modes = el.querySelectorAll<HTMLButtonElement>('[data-mode]')
  const camera = makeCamera(0.32, 0.15)
  let mode = 'figure'
  for (const { from, to } of bodyTree.edges) {
    select.add(new Option(bodyTree.vertices[from] + ' → ' + bodyTree.vertices[to], String(to)))
  }
  const hand = bodyTree.edges.find((e) => e.from === 20)!
  select.value = String(hand.to)
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(devicePixelRatio, 3)
    if (!w || !h) return
    canvas.width = w * dpr
    canvas.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const scale = Math.min(w / 2.15, h / 1.94)
    const x = w / 2,
      y = h / 2 + scale * 0.025
    const q = palmPose((slider.valueAsNumber * Math.PI) / 180)
    const pose = framedPose(q)
    const selected = pose.segments[select.selectedIndex]
    const turn = degrees(angle(start[20], q[20]))
    const gap = Math.round(Math.sqrt(positionDistance2(start, q)) * 100)
    el.querySelector('output')!.textContent = turn
    el.querySelector('[data-gap]')!.textContent = gap + ' cm'
    canvas.setAttribute(
      'aria-label',
      'Arms wide, left palm turned ' +
        turn +
        '. Centerline displacement ' +
        gap +
        ' cm. ' +
        mode +
        ' view. Selected segment from ' +
        select.selectedOptions[0].text,
    )
    const project = (p: Vector3) => [x + p.dot(camera.right) * scale, y - p.dot(camera.up) * scale] as const
    function dot(p: Vector3, color: string, r: number) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(...project(p), r, 0, Math.PI * 2)
      ctx.fill()
    }
    function line(a: Vector3, b: Vector3, color: string, width: number) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(...project(a))
      ctx.lineTo(...project(b))
      ctx.stroke()
    }
    ctx.globalAlpha = mode === 'figure' ? 1 : 0.13
    paintFigure(ctx, buildFigure(q), { camera, scale, x, y, tones: TONES.rose, gap: 1.5 })
    ctx.globalAlpha = 1
    if (mode !== 'figure') {
      for (const e of pose.segments) line(e.start, e.end, '#923454', 2)
      for (const v of pose.p) dot(v, '#923454', 3)
    }
    const teal = TONES.teal.near
    line(selected.start, selected.end, teal, 4)
    dot(selected.start, teal, 5)
    if (mode === 'frames') {
      const origin = selected.start.clone().lerp(selected.end, 0.5)
      const axes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]
      axes.forEach((axis, i) => {
        const end = axis.applyQuaternion(selected.frame).multiplyScalar(0.17).add(origin)
        const color = ['#923454', '#137383', '#5940a0'][i]
        line(origin, end, color, 2)
        dot(end, color, 3)
        const [a, b] = project(end)
        ctx.fillStyle = color
        ctx.font = '600 14px sans-serif'
        ctx.fillText('xyz'[i], Math.max(3, Math.min(w - 12, a + 4)), Math.max(14, Math.min(h - 3, b - 4)))
      })
    }
    // A ring in the plane normal to the fingers traces the palm normal.
    const center = pose.p[20].clone().lerp(pose.p[hand.to], 0.48)
    const point = (t: number) =>
      new Vector3(0, -Math.cos(t), Math.sin(t)).applyQuaternion(start[20]).multiplyScalar(0.165).add(center)
    ctx.beginPath()
    for (let i = 0; i <= 64; i++) ctx.lineTo(...project(point((Math.PI * i) / 32)))
    ctx.strokeStyle = '#1f7a8c80'
    ctx.lineWidth = 1.25
    ctx.stroke()
    const tip = point((slider.valueAsNumber * Math.PI) / 180)
    line(center, tip, teal, 2.5)
    dot(tip, teal, 4)
    el.querySelector<HTMLElement>('[data-axes]')!.hidden = mode !== 'frames'
    for (const b of modes) b.setAttribute('aria-pressed', String(mode === b.dataset.mode))
  }
  for (const b of modes)
    b.onclick = () => {
      mode = b.dataset.mode!
      draw()
    }
  slider.oninput = draw
  select.onchange = () => {
    mode = 'frames'
    draw()
  }
  const ro = new ResizeObserver(draw)
  ro.observe(canvas)
  return () => ro.disconnect()
}
