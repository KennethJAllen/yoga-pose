import { Quaternion, Vector3 } from 'three'
import { viewer } from '../../src/viewer.js'
import { parents } from '../../src/rig.js'
import { circles, lift, shrink } from './math.js'

const $ = (id) => document.getElementById(id)
const buttons = [...document.querySelectorAll('nav button')]
const form = $('shrink'),
  time = $('time'),
  take = $('take')
const model = viewer($('model'))
const viewAngle = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -0.73)
const extra = $('extra')
const zeros = parents.map(() => 0)
const options = [null, circles(1, 0), circles(2, 0), circles(1, 1)]
const explanations = [
  'Every joint returns without a flip. Try shrinking the whole flow, keeping its first and last poses fixed.',
  'The arm comes back to its starting pose, but the shoulder keeps one flip. Try two circles with the same arm.',
  'The first circle flips the shoulder. The second undoes that flip. Watch the loop shrink by turning out of its original plane.',
  'Each shoulder flips once. The two flips belong to different joints, so neither one cancels.',
]
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
let selected,
  playing = !reduced,
  phase = 0,
  animation,
  last,
  recording
function deformed(r, j) {
  return shrink(
    r,
    options[selected].frames[0][j],
    Number(form.value) / 100,
    selected === 2 && j === 16,
  )
}
function draw() {
  const motion = options[selected].frames
  const pos = phase * (motion.length - 1),
    k = Math.floor(pos)
  const frame = motion[k].map((r, j) =>
    deformed(r.clone().slerp(motion[Math.min(k + 1, motion.length - 1)][j], pos - k), j),
  )
  frame[0].premultiply(viewAngle)
  model.position(frame, zeros)
  $('dot').setAttribute('cx', 6 + 348 * phase)
  $('dot').setAttribute('cy', 60 - 53 * frame[16].dot(motion[0][16]))
  time.value = Math.round(phase * 1000)
  $('play').textContent = playing ? 'Pause' : 'Play'
}
function deform() {
  const s = Number(form.value) / 100,
    { frames, odd } = options[selected]
  const curve = frames
    .map(
      (row, i) =>
        (i ? 'L' : 'M') +
        (6 + (348 * i) / (frames.length - 1)).toFixed(2) +
        ' ' +
        (60 - 53 * deformed(row[16], 16).dot(frames[0][16])).toFixed(2),
    )
    .join('')
  $('curve').setAttribute('d', curve)
  if (s === 0) $('original').setAttribute('d', curve)
  $('percent').textContent = odd.length ? 'Blocked' : form.value + '%'
  $('animate').textContent = odd.length
    ? selected === 0
      ? 'Remove circle'
      : 'Try two on one arm'
    : s === 1
      ? 'Restore motion'
      : 'Shrink to stillness'
  draw()
}
function choose(i) {
  playing = !reduced
  selected = i
  const odd = options[i].odd.length
  document.body.classList.toggle('odd', !!odd)
  take.hidden = i !== 0
  $('variation').hidden = i !== 0
  $('joint').textContent = i === 3 ? 'Both shoulders' : 'Left shoulder'
  buttons.forEach((b, j) => b.setAttribute('aria-pressed', j === i))
  $('kind').textContent =
    i === 0
      ? extra.checked
        ? 'Idealized circle + recorded flow'
        : 'Recorded flow · Simplified rig'
      : 'Idealized shoulder rotation'
  $('result').textContent = odd ? 'The loop cannot shrink' : 'The loop can shrink'
  $('why').textContent =
    i === 0 && extra.checked
      ? 'One added circle changes the answer. The Sun Salutation brings the shoulder back with the extra flip still there.'
      : explanations[i]
  $('flips').textContent = odd + ' of 21 joints flipped'
  form.disabled = !!odd
  form.value = 0
  animation = null
  phase = 0
  last = performance.now()
  deform()
}
buttons.forEach((b, i) => (b.onclick = () => choose(i)))
$('play').onclick = () => {
  playing = !playing
  draw()
}
time.oninput = () => {
  playing = false
  phase = Number(time.value) / 1000
  draw()
}
form.oninput = () => {
  animation = null
  deform()
}
$('animate').onclick = () => {
  if (options[selected].odd.length) {
    if (selected === 0) {
      extra.checked = false
      updateFlow()
    } else choose(2)
    return
  }
  if (+form.value === 100 || reduced) {
    form.value = +form.value === 100 ? 0 : 100
    animation = null
    deform()
    return
  }
  animation = { start: performance.now(), from: Number(form.value) }
}
function tick(now) {
  const dt = Math.max(0, Math.min(100, now - last))
  last = now
  if (playing) phase = (phase + dt / (selected === 0 ? (extra.checked ? 12500 : 10500) : 5000)) % 1
  if (animation) {
    form.value = Math.min(100, animation.from + (now - animation.start) / 46)
    if (+form.value === 100) animation = null
    deform()
  } else if (playing) draw()
  requestAnimationFrame(tick)
}
function updateFlow() {
  options[0] = extra.checked ? circles(1, 0, recording) : recording
  choose(0)
}
extra.onchange = updateFlow
buttons.forEach((b) => (b.disabled = true))
$('play').disabled = form.disabled = $('animate').disabled = time.disabled = true
async function load() {
  const url = import.meta.env.DEV ? '../../local-data/loops.json' : './loops.json'
  const data = await fetch(url).then((r) => r.json())
  const read = () => {
    const samples = data[take.value].packed.map((row) =>
      parents.map((_, j) => new Quaternion().fromArray(row, j * 4).normalize()),
    )
    recording = lift(samples)
  }
  data.forEach((d, i) => take.add(new Option(d.name, i)))
  take.value = data.length - 1
  read()
  options[0] = recording
  extra.checked = false
  take.onchange = () => {
    read()
    updateFlow()
  }
}
load()
  .catch(() => {
    buttons[0].textContent = 'Recording unavailable'
  })
  .finally(() => {
    buttons.forEach((b, i) => (b.disabled = !options[i]))
    $('play').disabled = $('animate').disabled = time.disabled = false
    choose(options[0] ? 0 : 1)
    requestAnimationFrame(tick)
  })
