import { canonical, synthetic, families, imported } from './data.js'
import { regions, region, names, contributions, interpolate } from './rig.js'
import { viewer } from './viewer.js'
import { atlas } from './atlas.js'

const $ = (s) => document.querySelector(s)
const icons = {
  upload: 'M12 16V3m-6 6 6-6 6 6M4 15v5h16v-5',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.5',
  play: 'M6 3 20 12 6 21Z',
  pause: 'M8 4v16M16 4v16',
  swap: 'M3 8h18l-4-4m4 12H3l4 4',
  expand: 'M4 4h6M4 4v6M20 20h-6m6 0v-6M4 20 20 4',
  heat: 'M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0M12 2v5m0 10v5M2 12h5m10 0h5',
  rotate: 'M6 7C-3 10 2 17 12 17s15-7 6-10m-9 6 4 4-4 4',
  reset: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  close: 'M4 4l16 16M4 20 20 4',
}
function icon(id) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="' +
    (id === 'play' ? 'currentColor' : 'none') +
    '" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    icons[id] +
    '"/></svg>'
  )
}
document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)))
const dialog = $('dialog')
function modal(title, html) {
  $('dialog h2').textContent = title
  $('article').innerHTML = html
  dialog.showModal()
}
$('#close').onclick = () => dialog.close()
$('#info').onclick = () =>
  modal(
    'Using Yoga Pose',
    `
  <strong>Explore a pose</strong>
  <p>Choose A or B below the map, then pick a dot. The menus under the figure also list every pose. Large dots are authored poses or local imports. Faint dots are simulated variations.</p>
  <strong>Compare two poses</strong>
  <p>Distance combines the smallest relative rotations at 21 joints. Global orientation is ignored. Each region contributes its weight times the sum of squared joint angles. Select the arrow by Pose distance for joint details. Joint heat darkens the joints with greater contributions.</p>
  <strong>Follow a geodesic</strong>
  <p>Play or scrub to interpolate rotations along shortest arcs. The dashed curve projects this path into 2D. The model is centered for display. Feet can slide and limbs can intersect. This is a geometry demonstration, not exercise guidance.</p>
  <strong>Read the map</strong>
  <p>Classical multidimensional scaling (MDS) approximates pose distances. Nearby points in two dimensions may be far apart in the full space. The samples are designed around the named poses, so clusters are expected.</p>
  <strong>Local data</strong>
  <p>Import a JSON file produced by main.py from local MOYO data. It stays in this tab. Reload to clear it.</p>`,
  )
const model = viewer($('#model'))
const variants = synthetic()
let anchors = canonical,
  list,
  visible = true
const pair = [canonical[4], canonical[8]],
  weights = [1, 1, 1, 1]
const colors = ['#c2603b', '#397f75', '#8575ac', '#c89a42']
const selects = [$('#a'), $('#b')]
const time = $('#time'),
  play = $('#play')
const slots = [...document.querySelectorAll('[data-slot]')]
let active = 0,
  energy,
  total,
  animation
const plot = atlas($('#plot'), (pose) => choose(active, pose))
function fill(input) {
  input.style.setProperty('--fill', (100 * (+input.value - input.min)) / (input.max - input.min) + '%')
}
function render() {
  const t = time.value / 1000
  fill(time)
  $('#progress').textContent = Math.round(t * 100) + '%'
  const endpoint = t === 0 ? pair[0] : t === 1 ? pair[1] : null
  $('#title').textContent = endpoint?.name ?? 'Transition'
  $('#family').textContent = endpoint?.family ?? 'Geodesic'
  $('#family').style.color = families[endpoint?.family] ?? ''
  const q = interpolate(pair[0].q, pair[1].q, t)
  model.position(q, energy)
  plot.track(q, t)
}
function stop() {
  cancelAnimationFrame(animation)
  animation = null
  play.innerHTML = icon('play')
  play.setAttribute('aria-label', 'Play transition')
}
time.oninput = () => {
  stop()
  render()
}
play.onclick = () => {
  if (animation) return stop()
  play.innerHTML = icon('pause')
  play.setAttribute('aria-label', 'Pause transition')
  const start = performance.now() - (time.value == 1000 ? 0 : time.value * 4)
  function tick(now) {
    time.value = (now - start) / 4
    render()
    if (time.value == 1000) stop()
    else animation = requestAnimationFrame(tick)
  }
  animation = requestAnimationFrame(tick)
}
$('#plus').onclick = () => model.magnify(1.16)
$('#minus').onclick = () => model.magnify(1 / 1.16)
$('#reset').onclick = model.reset
$('#heat').onclick = (e) => e.currentTarget.setAttribute('aria-pressed', model.toggle())

function update(recompute = false) {
  if (recompute) plot.compute(anchors, variants, weights)
  const [a, b] = pair.map((p) => p.q)
  plot.update(
    pair,
    Array.from({ length: 41 }, (_, i) => interpolate(a, b, i / 40)),
    visible,
  )
  energy = contributions(a, b, weights)
  total = energy.reduce((s, x) => s + x, 0)
  $('#distance').textContent = Math.sqrt(total).toFixed(2)
  $('#bars').replaceChildren()
  $('#shares').replaceChildren()
  regions.forEach((name, i) => {
    const part = energy.reduce((s, x, j) => s + (region[j] === i ? x : 0), 0)
    const percent = total > 1e-12 ? (part / total) * 100 : 0
    if (percent)
      $('#bars').insertAdjacentHTML(
        'beforeend',
        '<div style="background:' + colors[i] + ';flex:' + percent + '"></div>',
      )
    $('#shares').insertAdjacentHTML(
      'beforeend',
      `<div class="share"><em style="--color:${colors[i]}"></em>${name}<span>${percent.toFixed(1)}%</span></div>`,
    )
  })
  selects.forEach((s, i) => (s.value = list.indexOf(pair[i])))
  slots.forEach((s, i) => s.setAttribute('aria-pressed', active === i))
  render()
}
function choose(slot, pose) {
  stop()
  active = slot
  pair[slot] = pose
  time.value = slot * 1000
  update()
}
slots.forEach((b, i) => (b.onclick = () => choose(i, pair[i])))
selects.forEach((s, i) => (s.onchange = () => choose(i, list[s.value])))
$('#swap').onclick = () => {
  stop()
  pair.reverse()
  active = 1 - active
  time.value = 1000 - time.value
  update()
}
$('#dots').onclick = (e) => {
  visible = !visible
  e.currentTarget.setAttribute('aria-pressed', visible)
  update()
}
$('#detail').onclick = () => {
  const rows = names
    .slice(1)
    .map((name, j) => {
      const i = j + 1,
        deg = (pair[0].q[i].angleTo(pair[1].q[i]) * 180) / Math.PI
      const pct = total > 1e-12 ? (100 * energy[i]) / total : 0
      return {
        score: energy[i],
        html: `<tr><td>${name}</td><td>${deg.toFixed(1)}°</td><td>${pct.toFixed(1)}%</td></tr>`,
      }
    })
    .sort((a, b) => b.score - a.score)
  modal(
    'Joint contributions',
    `<p>Share of the weighted squared distance between A and B.</p><table><tr><th>Joint</th><th>Angle</th><th>Share</th></tr>${rows.map((r) => r.html).join('')}</table>`,
  )
}
const sliders = regions.map((name, i) => {
  const label = document.createElement('label')
  label.innerHTML = `<span class="row">${name}<output></output></span><input aria-label="${name} weight" type="range" min="0.1" max="3" step="0.1" value="1" style="--color:${colors[i]}">`
  const input = label.querySelector('input')
  function sync() {
    weights[i] = Number(input.value)
    label.querySelector('output').textContent = weights[i].toFixed(1) + '×'
    fill(input)
  }
  input.oninput = () => {
    sync()
    update(true)
  }
  $('#weights').append(label)
  sync()
  return () => {
    input.value = 1
    sync()
  }
})
$('#restore').onclick = () => {
  sliders.forEach((reset) => reset())
  update(true)
}

function populate() {
  list = anchors.concat(variants)
  for (const select of selects) {
    select.replaceChildren()
    const groups = new Map()
    list.forEach((p, i) => {
      const key = p.index == null ? p.family : canonical[p.index].name + ' variations'
      if (!groups.has(key)) {
        const group = document.createElement('optgroup')
        group.label = key
        groups.set(key, group)
        select.append(group)
      }
      groups.get(key).append(new Option(p.name, i))
    })
  }
  $('#count').textContent = anchors.length + ' poses · ' + variants.length + ' synthetic variations'
  $('#legend').innerHTML = [...new Set(anchors.map((p) => p.family))]
    .map((f) => `<span><em style="--color:${families[f]}"></em>${f}</span>`)
    .join('')
  update(true)
}
$('#import').onclick = () => $('#file').click()
$('#file').onchange = async (e) => {
  const file = e.target.files[0]
  if (!file) return
  try {
    if (file.size > 1e6) throw Error()
    const poses = imported(JSON.parse(await file.text()))
    stop()
    anchors = canonical.concat(poses)
    pair[0] = poses[0]
    pair[1] = poses[1] ?? canonical[0]
    active = 0
    time.value = 0
    populate()
  } catch {
    modal(
      'Could not open file',
      '<p>Choose a JSON file under 1 MB with 1–48 poses exported by main.py. See the README for instructions.</p>',
    )
  } finally {
    e.target.value = ''
  }
}
populate()
