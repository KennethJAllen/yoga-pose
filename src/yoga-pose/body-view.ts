import { Vector3 } from 'three'
import { buildFigure, makeCamera, paintFigure, TONES } from './figure'
import { poseByName } from './data'
import { framedPose } from './rig'
import { angle, segmentErrors } from './geometry'
import { degrees } from './distances'

const start = poseByName('Warrior II').q
const end = poseByName('Reverse Warrior').q
const reference = framedPose(start)

export const warriorSegments = [
  [18, 'Left upper arm'],
  [20, 'Left forearm'],
  [25, 'Left hand'],
  [19, 'Right upper arm'],
  [21, 'Right forearm'],
  [26, 'Right hand'],
  [12, 'Upper spine'],
  [24, 'Head'],
] as const

export function warriorPose(t: number) {
  return start.map((r, i) => r.clone().slerp(end[i], t))
}

export function createBodyView(el: HTMLElement) {
  const canvas = el.querySelector('canvas')!
  const ctx = canvas.getContext('2d')!
  const slider = el.querySelector('input')!
  const select = el.querySelector('select')!
  const modes = el.querySelectorAll<HTMLButtonElement>('[data-mode]')
  const camera = makeCamera(0.32, 0.15)
  let mode = 'figure'
  for (const [to, name] of warriorSegments) select.add(new Option(name, String(to)))
  select.value = '20'
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(devicePixelRatio, 3)
    if (!w || !h) return
    canvas.width = w * dpr
    canvas.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const scale = Math.min(w / 2.15, h / 2.14)
    const x = w / 2,
      y = h / 2 + scale * 0.34
    const q = warriorPose(slider.valueAsNumber / 100)
    const pose = framedPose(q)
    const i = pose.segments.findIndex(({ edge }) => edge.to === Number(select.value))
    const selected = pose.segments[i]
    const initial = reference.segments[i]
    // Both Warriors share a fixed pelvis, so these angles are also pelvis-relative.
    const turn = angle(initial.frame, selected.frame)
    const { position2 } = segmentErrors(
      selected.edge.length,
      selected.start.clone().sub(initial.start),
      selected.end.clone().sub(initial.end),
      turn,
    )
    const gap = Math.round(100 * Math.sqrt(position2 / selected.edge.length)) + ' cm'
    const name = select.selectedOptions[0].text
    el.querySelector('[data-gap]')!.textContent = gap
    el.querySelector('[data-angle]')!.textContent = degrees(turn)
    el.querySelector('[data-part]')!.textContent = name
    const progress = slider.value + '% from Warrior II to Reverse Warrior'
    slider.setAttribute('aria-valuetext', progress)
    canvas.setAttribute(
      'aria-label',
      progress + '. ' + name + ' turns ' + degrees(turn) + ', position gap ' + gap + '. ' + mode + ' view.',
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
    ctx.setLineDash([4, 5])
    line(initial.start, initial.end, '#596573', 2.5)
    ctx.setLineDash([])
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
    el.querySelector<HTMLElement>('[data-axes]')!.hidden = mode !== 'frames'
    for (const b of modes) b.setAttribute('aria-pressed', String(mode === b.dataset.mode))
  }
  for (const b of modes)
    b.onclick = () => {
      mode = b.dataset.mode!
      draw()
    }
  slider.oninput = draw
  select.onchange = draw
  const ro = new ResizeObserver(draw)
  ro.observe(canvas)
  return () => ro.disconnect()
}
