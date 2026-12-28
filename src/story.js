import { viewer } from './viewer.js'
import { region, metrics } from './geometry.js'
import { recordings, journey } from './recordings.js'
import { trace } from './trace.js'
import './story.css'

const $ = (id) => document.getElementById(id)
const lenses = {
  position: 'The map compares where body parts are relative to the hips.',
  orientation: 'The map compares which way each body part points and twists.',
  bend: 'The map compares bends and twists relative to adjacent segments.',
}

function bendExperiment() {
  const pieces = $('pieces')
  function divide() {
    const n = Number(pieces.value)
    const angle = 90 / n
    const length = 1 / n
    $('piece-count').textContent = n
    pieces.style.setProperty('--fill', ((n - 1) / 23) * 100 + '%')
    $('per-piece').textContent = Number(angle.toFixed(2)) + '°'
    $('per-meter').textContent = Math.round(angle / length) + '°/m'
    $('joints').replaceChildren(
      ...Array.from({ length: n + 1 }, (_, i) => {
        const theta = ((i / n) * Math.PI) / 2
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
        dot.setAttribute('cx', 128 - 112 * Math.cos(theta))
        dot.setAttribute('cy', 128 - 112 * Math.sin(theta))
        dot.setAttribute('r', n > 15 ? 2.4 : 4)
        return dot
      }),
    )
  }
  pieces.oninput = divide
  divide()
}

export function story() {
  bendExperiment()
  const model = viewer($('dancer'), { motion: true })
  const take = $('take'),
    measure = $('measure'),
    timeline = $('timeline'),
    play = $('play')
  let frames,
    duration,
    current = 0,
    clock = 0,
    preview = null,
    last,
    raf,
    active = false
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
  const plot = trace($('path'), $('spectrum'), seek, (i) => {
    preview = i
    display(i ?? current)
  })
  function display(index) {
    const { time, q } = frames[index]
    const intensity = plot.intensity(index)
    model.position(
      q,
      region.map((r) => intensity[r] ** 2),
    )
    plot.update(index)
    timeline.value = index
    timeline.style.setProperty('--fill', (time / duration) * 100 + '%')
    timeline.setAttribute('aria-valuetext', time.toFixed(1) + ' seconds')
    $('elapsed').textContent = time.toFixed(1) + 's'
  }
  function seek(index) {
    playing = false
    preview = null
    current = index
    clock = frames[index].time
    display(current)
    schedule()
  }
  function tick(now) {
    if (preview === null) {
      if (last != null)
        clock = (clock + ((now - last) * Number($('speed').value)) / 1000) % duration
      const next = Math.round((clock / duration) * (frames.length - 1))
      if (current !== next) {
        current = next
        display(current)
      }
    }
    last = now
    raf = requestAnimationFrame(tick)
  }
  function schedule() {
    play.setAttribute('aria-label', playing ? 'Pause' : 'Play')
    play.title = playing ? 'Pause' : 'Play'
    play
      .querySelector('path')
      .setAttribute('d', playing ? 'M6 5H10V19H6ZM14 5H18V19H14Z' : 'M7 4L20 12L7 20Z')
    cancelAnimationFrame(raf)
    last = null
    if (playing && active && !document.hidden) raf = requestAnimationFrame(tick)
  }
  function load() {
    const metric = measure.value
    const { unit } = metrics[metric]
    plot.load(frames, metric)
    $('lens').textContent = lenses[metric]
    const { length, gap } = journey(frames, metric)
    $('length').textContent = length.toFixed(2) + ' ' + unit
    $('gap').textContent =
      metric === 'position' ? (100 * gap).toFixed(1) + ' cm' : gap.toFixed(3) + ' ' + unit
    $('finding').textContent =
      'The path through pose space is about ' +
      Math.round(length / gap) +
      ' times as long as the direct gap between the first and last poses. Try doubling the speed. The path stays the same.'
    display(current)
  }
  recordings.forEach((clip, i) => take.add(new Option(clip.name, i)))
  take.onchange = () => {
    frames = recordings[take.value].frames
    current = clock = 0
    preview = null
    duration = frames.at(-1).time
    $('duration').textContent = duration.toFixed(1) + 's'
    timeline.max = frames.length - 1
    load()
  }
  measure.onchange = load
  timeline.oninput = () => seek(Number(timeline.value))
  play.onclick = () => {
    playing = !playing
    schedule()
  }
  $('movement-heat').onclick = (e) => e.currentTarget.setAttribute('aria-pressed', model.toggle())
  $('camera-reset').onclick = model.reset
  document.addEventListener('visibilitychange', schedule)
  take.value = '0'
  take.onchange()
  return {
    setActive(value) {
      active = value
      preview = null
      if (active) display(current)
      schedule()
    },
  }
}
