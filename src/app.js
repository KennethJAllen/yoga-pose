import { canonical, synthetic, families, imported, importedSequences, landmarks } from './data.js'
import { regions, names } from './rig.js'
import { region, metrics, contributions, distance2, bodyLength, lengths } from './geometry.js'
import { story } from './story.js'
import './compare.css'
import { viewer } from './viewer.js'
import { flows } from './flows.js'
import { atlas } from './atlas.js'

const $ = (s) => document.querySelector(s)
const icons = {
  upload: 'M12 16V3m-6 6 6-6 6 6M4 15v5h16v-5',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.5',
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
    '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="' +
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
    'The geometry of yoga',
    `
  <strong>One flow, seen three ways</strong>
  <p>Follow a recorded Sun Salutation from the CMU Motion Capture Database, subject 144. Each point on the curve represents the whole body at one instant. The heatmap shows which regions change most as the figure moves. The skeleton simplifies the original motion. Colors measure movement in the model.</p>
  <strong>Compare two poses</strong>
  <p>Pick A or B, then choose a map point. Use the closest matches beneath the figure to change the other pose. Turn the paired view off to study one side in detail.</p>
  <p>Which pose is closest to Mountain? With the original poses and weights, Tree wins on position, Knee Lift on orientation and Staff on bend and twist. Switch the measure to see the ranking change.</p>
  <p>Each score combines differences along the body, weighted by segment length. Change a region’s weight to give it more or less influence. Heat, percentages and the breakdown beside Pose distance show contributions to the squared score.</p>
  <strong>Read the map</strong>
  <p>Any flat map can distort distances. The closest matches use the full score. Large dots are named poses or imports. Faint dots are synthetic variations, added after fitting the map.</p>
  <p>MDS approximates the selected distances. PCA learns directions of variation using position features or rotation matrices for angular measures. K-means groups similar features using enough components for 90% of the variance. Select a group in the legend to see its members. Both maps show just two dimensions.</p>
  <strong>Compare sequences</strong>
  <p>Compare six sampled Sun Salutations from one person or edit an example pose list. Flexible pace aligns similar steps in order and allows holds. Turn it off to pair steps at equal progress. RMS gap summarizes the aligned distances. Play pairs steps through matched samples at an even pace. Select Largest gap or any row to inspect a pair.</p>
  <strong>Local data</strong>
  <p>Import JSON exported by main.py. Use --sequence for sampled recordings. With four or more imported poses or samples, the map also offers an import-only PCA view. Reload to clear local data and edits.</p>`,
  )
const demo = story()
const model = viewer($('#model'))
const variants = synthetic()
const datasets = { all: canonical }
const grouping = $('#grouping')
const metric = $('#metric')
const nearest = $('#nearest')
const pairToggle = $('#pair-toggle')
let anchors,
  samples,
  list,
  visible = true
const poses = [canonical[0], canonical[8]],
  weights = [1, 1, 1, 1]
const colors = ['#c2603b', '#397f75', '#8575ac', '#c89a42']
const selects = [$('#a'), $('#b')]
const slots = [...document.querySelectorAll('#lab [data-slot]')]
const sides = [...document.querySelectorAll('#steps .selects button')]
const groupColors = ['#226e65', '#b64e29', '#7565aa', '#3a6c9e']
let active = 0,
  energy,
  total,
  pair = poses,
  sequenceMode = false,
  paired = true,
  groups
const plot = atlas($('#plot'), (pose) => choose(active, pose))
const sequences = flows(weights, showPair, modal)
function switchMode(mode) {
  sequences.stop()
  const exploring = mode === 'explore'
  for (const id of ['explore', 'poses', 'sequences'])
    $('#' + id).setAttribute('aria-pressed', mode === id)
  $('#lab').hidden = exploring
  $('#story').hidden = !exploring
  demo.setActive(exploring)
  if (exploring) return
  sequenceMode = mode === 'sequences'
  $('.map').hidden = $('#pose-selects').hidden = nearest.hidden = sequenceMode
  $('#flows').hidden = $('#steps').hidden = !sequenceMode
  if (!sequenceMode) populate()
  update(true)
}
for (const id of ['explore', 'poses', 'sequences']) $('#' + id).onclick = () => switchMode(id)
metric.onchange = () => update(true)
pairToggle.onclick = () => {
  paired = !paired
  showPair(pair)
}
function fill(input) {
  input.style.setProperty(
    '--fill',
    (100 * (+input.value - input.min)) / (input.max - input.min) + '%',
  )
}
$('#plus').onclick = () => model.magnify(1.16)
$('#minus').onclick = () => model.magnify(1 / 1.16)
$('#reset').onclick = model.reset
$('#heat').onclick = (e) => e.currentTarget.setAttribute('aria-pressed', model.toggle())

function update(recompute = false) {
  const measurement = metrics[metric.value]
  $('#unit').textContent = measurement.unit
  $('#metric-help').textContent = measurement.description
  if (sequenceMode) {
    sequences.compare()
    return
  }
  if (recompute) {
    const learned = grouping.value !== 'family'
    const palette = learned ? groupColors : families
    const result = plot.compute(anchors, samples, weights, learned, palette, metric.value)
    groups = result.groups
    const keys = [...new Set(groups.slice(0, anchors.length))]
    if (learned) keys.sort()
    $('#legend').replaceChildren()
    for (const key of keys) {
      const item = document.createElement(learned ? 'button' : 'span')
      const dot = document.createElement('em')
      dot.style.setProperty('--color', palette[key])
      if (learned) {
        const members = anchors.filter((_, i) => groups[i] === key)
        const label = 'Group ' + (key + 1)
        item.append(dot, label + ' (' + members.length + ')')
        item.onclick = () => {
          modal(label, '<p>Select a member to show it in the active slot.</p>')
          members.forEach((p) => {
            const button = document.createElement('button')
            button.textContent = p.name
            button.onclick = () => {
              choose(active, p)
              dialog.close()
            }
            $('article').append(button)
          })
        }
      } else item.append(dot, key)
      $('#legend').append(item)
    }
    $('#method').textContent = learned
      ? 'PCA · K-means on ' + result.dimensions + ' components · First two shown'
      : 'Classical MDS · 2D projection'
  }
  plot.update(poses, visible)
  selects.forEach((s, i) => (s.value = list.indexOf(poses[i])))
  showPair(poses)
}
grouping.onchange = () => switchMode('poses')

function rankMatches(pose) {
  const closest = anchors
    .filter((p) => p !== pose)
    .map((p) => ({ pose: p, distance: Math.sqrt(distance2(pose.q, p.q, weights, metric.value)) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3)
  const caption = document.createElement('p')
  caption.textContent = 'Closest to ' + 'AB'[active] + ' · Choose a match for ' + 'BA'[active]
  nearest.replaceChildren(caption)
  for (const item of closest) {
    const button = document.createElement('button')
    const name = document.createElement('span')
    name.textContent = item.pose.name
    button.title = item.pose.name
    button.setAttribute('aria-pressed', poses[1 - active] === item.pose)
    button.append(name, item.distance.toFixed(2) + ' ' + metrics[metric.value].unit)
    button.onclick = () => {
      poses[1 - active] = item.pose
      update()
    }
    nearest.append(button)
  }
}

function showPair(selected) {
  pair = selected
  const pose = pair[active]
  pairToggle.setAttribute('aria-pressed', paired)
  $('#model').classList.toggle('paired', paired)
  $('#title').classList.toggle('paired', paired)
  if (paired) {
    const labels = pair.map(({ name }) => {
      const label = document.createElement('span')
      label.textContent = label.title = name
      return label
    })
    $('#title').replaceChildren(...labels)
  } else $('#title').textContent = pose.name
  let caption = pose.family,
    color = families[pose.family]
  if (sequenceMode) {
    caption =
      'Sequence ' +
      'AB'[active] +
      ' · ' +
      (pose.family === 'MOYO' ? 'Imported sample' : pose.family)
    color = active ? '#226e65' : '#b64e29'
    sides.forEach((side, i) => {
      side.querySelector('span').textContent = pair[i].name
      side.setAttribute('aria-pressed', i === active)
    })
    $('#method').textContent =
      $('#timing').getAttribute('aria-pressed') === 'true'
        ? 'Dynamic time warping · Ordered samples'
        : 'Equal progress · Ordered samples'
  } else if (grouping.value !== 'family') {
    const group = groups[list.indexOf(pose)]
    caption = 'Group ' + (group + 1) + ' · ' + pose.family
    color = groupColors[group]
  }
  if (!sequenceMode) rankMatches(pose)
  $('#family').textContent = paired ? (sequenceMode ? 'Aligned pair' : 'Compare A and B') : caption
  $('#family').style.color = paired ? 'var(--muted)' : color
  const [a, b] = pair.map((p) => p.q)
  energy = contributions(a, b, weights, metric.value)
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
  slots.forEach((s) => s.setAttribute('aria-pressed', active === Number(s.dataset.slot)))
  model.position(paired ? a : pose.q, energy, paired ? b : undefined)
}
sides.forEach(
  (side, i) =>
    (side.onclick = () => {
      active = i
      showPair(pair)
    }),
)
function choose(slot, pose) {
  active = slot
  poses[slot] = pose
  update()
}
slots.forEach((button) => {
  const i = Number(button.dataset.slot)
  button.onclick = () => choose(i, poses[i])
})
selects.forEach((s, i) => (s.onchange = () => choose(i, list[s.value])))
$('#swap').onclick = () => {
  poses.reverse()
  active = 1 - active
  update()
}
$('#dots').onclick = (e) => {
  visible = !visible
  e.currentTarget.setAttribute('aria-pressed', visible)
  update()
}
$('#detail').onclick = () => {
  const { unit, label } = metrics[metric.value]
  const rows = names
    .map((name, i) => {
      const value = Math.sqrt((energy[i] * bodyLength) / (weights[region[i]] * lengths[i]))
      const pct = total > 1e-12 ? (100 * energy[i]) / total : 0
      return {
        score: energy[i],
        html: `<tr><td>${name}</td><td>${value.toFixed(3)}</td><td>${pct.toFixed(1)}%</td></tr>`,
      }
    })
    .sort((a, b) => b.score - a.score)
  modal(
    label + ' by segment',
    `<p>Gaps are measured along the segments leaving each joint. Share shows how much each contributes to the squared distance after weighting by length and region.</p><table><tr><th>Segment</th><th>Gap (${unit})</th><th>Share</th></tr>${rows.map((r) => r.html).join('')}</table>`,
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

function registerDataset(key, items) {
  datasets[key] = items
  const option = grouping.querySelector(`[value="${key}"]`)
  option.hidden = option.disabled = items.length < 4
  if (option.disabled && grouping.value === key) grouping.value = 'cluster'
}

function populate() {
  const next = datasets[grouping.value] ?? datasets.all
  if (anchors === next) return
  anchors = next
  samples = anchors === datasets.all ? variants : []
  $('#dots').hidden = !samples.length
  list = anchors.concat(samples)
  if (!poses.every((p) => list.includes(p))) {
    poses[0] = anchors[0]
    poses[1] = anchors[1]
    active = 0
  }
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
  $('#count').textContent = samples.length
    ? anchors.length + ' poses · ' + samples.length + ' synthetic variations'
    : anchors.length + ' imported samples · No authored poses'
}
$('#import').onclick = () => $('#file').click()
$('#file').onchange = async (e) => {
  const file = e.target.files[0]
  if (!file) return
  try {
    if (file.size > 8e6) throw Error()
    const data = JSON.parse(await file.text())
    if (data?.format === 'yoga-sequence-v1') {
      const clips = importedSequences(data)
      sequences.load(clips)
      registerDataset('frames', landmarks(clips))
      active = 0
      switchMode('sequences')
    } else {
      const stills = imported(data)
      registerDataset('stills', stills)
      datasets.all = canonical.concat(stills)
      if (grouping.value === 'frames') grouping.value = 'cluster'
      poses[0] = stills[0]
      poses[1] = stills[1] ?? canonical[0]
      active = 0
      switchMode('poses')
    }
  } catch {
    modal(
      'Could not open file',
      '<p>Choose a JSON file up to 8 MB with 1–48 poses or 1–12 sequences exported by main.py. See the README for instructions.</p>',
    )
  } finally {
    e.target.value = ''
  }
}
switchMode('explore')
