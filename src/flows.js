import { canonical } from './data.js'
import { compareSequences } from './sequence.js'
import { metrics } from './geometry.js'
import { recordings } from './recordings.js'

// Bound the cost of realigning after each weight adjustment. Snap nearby
// sample slots to named landmarks to keep the labels in the comparison.
const salutations = recordings.map(({ name, frames }) => {
  const stride = (frames.length - 1) / (Math.min(90, frames.length) - 1)
  const samples = Array.from(
    { length: Math.min(90, frames.length) },
    (_, k) => frames[Math.round(k * stride)],
  )
  frames.forEach((f, i) => {
    if (f.landmark) samples[Math.round(i / stride)] = f
  })
  return { name, frames: samples }
})

function example(name, names) {
  return { name, frames: names.map((name) => canonical.find((p) => p.name === name)) }
}

const examples = [
  example('Standing loop', ['Mountain', 'Upward Salute', 'Chair', 'Upward Salute', 'Mountain']),
  example('Balance loop', [
    'Mountain',
    'Upward Salute',
    'Knee Lift',
    'Tree',
    'Upward Salute',
    'Mountain',
  ]),
  example('Longer chair hold', [
    'Mountain',
    'Upward Salute',
    'Chair',
    'Chair',
    'Chair',
    'Upward Salute',
    'Mountain',
  ]),
  example('Warrior loop', [
    'Warrior II',
    'Reverse Warrior',
    'Warrior II',
    'Triangle',
    'Warrior II',
  ]),
]

const $ = (s) => document.querySelector(s)

export function flows(weights, showPair, modal) {
  const selectors = [...document.querySelectorAll('#flows .clip select')]
  const editors = [...document.querySelectorAll('#flows .clip button')]
  const matches = $('#matches')
  const custom = [null, null]
  let clips = [],
    flexible = true,
    current = 0,
    result,
    a,
    b

  const scrub = $('#pair-step')
  const replay = $('#replay')
  let timer
  function stop() {
    clearInterval(timer)
    timer = null
    replay.textContent = 'Play pairs'
  }
  replay.onclick = () => {
    if (timer) return stop()
    if (current === result.path.length - 1) step(0)
    replay.textContent = 'Pause'
    // Play alignment rows in order. Repeated indices visibly hold a pose.
    const delay = Math.max(90, Math.min(800, 15000 / result.path.length))
    timer = setInterval(() => step(current + 1, true), delay)
  }
  scrub.oninput = () => step(Number(scrub.value))
  document.addEventListener('visibilitychange', stop)

  function step(index, advancing = false) {
    if (!advancing || index === result.path.length - 1) stop()
    scrub.value = index
    scrub.style.setProperty('--fill', (100 * index) / (result.path.length - 1) + '%')

    matches.children[current]?.removeAttribute('aria-current')
    current = index
    const row = matches.children[index]
    row.setAttribute('aria-current', 'step')
    const top = row.offsetTop,
      bottom = top + row.offsetHeight
    if (top < matches.scrollTop) matches.scrollTop = top
    if (bottom > matches.scrollTop + matches.clientHeight)
      matches.scrollTop = bottom - matches.clientHeight
    $('#prev').disabled = index === 0
    $('#next').disabled = index === result.path.length - 1
    $('#progress').textContent = 'Pair ' + (index + 1) + ' of ' + result.path.length
    const { i, j } = result.path[index]
    showPair([a[i], b[j]])
  }
  $('#prev').onclick = () => step(current - 1)
  $('#next').onclick = () => step(current + 1)
  $('#peak').onclick = () => step(result.peak)
  $('#timing').onclick = (e) => {
    flexible = !flexible
    e.currentTarget.setAttribute('aria-pressed', flexible)
    compare()
  }

  function compare(reset = false) {
    const previous = reset ? null : result?.path[current]
    ;[a, b] = selectors.map((s, i) => {
      const item = s.value === 'custom' ? custom[i] : clips[s.value]
      editors[i].hidden = !!item.recording
      return item.frames
    })
    const metric = $('#metric').value
    const { unit } = metrics[metric]
    result = compareSequences(a, b, weights, flexible, metric)
    const { rms, path, peak } = result
    scrub.max = path.length - 1
    const maximum = path[peak].distance
    $('#gap-unit').textContent = 'Gap (' + unit + ')'
    $('#rms').textContent = rms.toFixed(2) + ' ' + unit
    $('#peak strong').textContent = maximum.toFixed(2) + ' ' + unit
    $('#alignment').textContent = flexible
      ? 'Dynamic time warping can match one step to several. Select a row to inspect it.'
      : 'Pairs use the nearest step at equal progress through each sequence.'
    matches.replaceChildren()
    path.forEach(({ i, j, distance }, k) => {
      const row = document.createElement('button')
      row.className = 'match'
      for (const value of [a[i].name, b[j].name, distance.toFixed(2)]) {
        const label = document.createElement('span')
        label.textContent = value
        row.append(label)
      }
      row.style.setProperty('--amount', (maximum > 1e-6 ? (100 * distance) / maximum : 0) + '%')
      row.onclick = () => step(k)
      matches.append(row)
    })
    // Keep the nearest pair in view when reweighting changes the path.
    const deviation = (p) => Math.abs(p.i - previous.i) + Math.abs(p.j - previous.j)
    step(
      previous
        ? path.reduce((best, p, k) => (deviation(p) < deviation(path[best]) ? k : best), 0)
        : peak,
    )
  }

  function edit(i) {
    stop()
    const frames = [...(i ? b : a)]
    modal(
      'Edit sequence ' + 'AB'[i],
      '<p>Choose an ordered list of poses. Repeat a pose to represent a hold. Changes stay in this tab.</p><div id="draft"></div><div class="row"><button id="append">+ Add pose</button><button id="save">Use sequence</button></div>',
    )
    function render() {
      $('#draft').replaceChildren()
      frames.forEach((frame, k) => {
        const row = document.createElement('div')
        row.className = 'clip'
        const pick = document.createElement('select')
        pick.setAttribute('aria-label', 'Pose ' + (k + 1))
        canonical.forEach((p, j) => pick.add(new Option(p.name, j, false, p === frame)))
        pick.onchange = () => (frames[k] = canonical[pick.value])
        const remove = document.createElement('button')
        remove.textContent = 'Remove'
        remove.disabled = frames.length <= 2
        remove.onclick = () => {
          frames.splice(k, 1)
          render()
        }
        row.append(String(k + 1), pick, remove)
        $('#draft').append(row)
      })
      $('#append').disabled = frames.length >= 180
    }
    $('#append').onclick = () => {
      frames.push(frames.at(-1))
      render()
      $('#draft').lastElementChild.querySelector('select').focus()
    }
    $('#save').onclick = () => {
      const name = 'Custom ' + 'AB'[i]
      if (!custom[i]) selectors[i].add(new Option(name, 'custom'))
      custom[i] = { name, frames }
      selectors[i].value = 'custom'
      $('dialog').close()
      compare(true)
    }
    render()
  }

  selectors.forEach((s, i) => {
    s.onchange = () => compare(true)
    editors[i].onclick = () => edit(i)
  })
  function load(imports) {
    clips = [...[...imports, ...salutations].map((c) => ({ ...c, recording: true })), ...examples]
    selectors.forEach((s, i) => {
      s.replaceChildren()
      clips.forEach(({ name, frames }, j) => s.add(new Option(name + ' · ' + frames.length, j)))
      if (custom[i]) s.add(new Option(custom[i].name, 'custom'))
      s.value = i
    })
    result = null
  }
  load([])
  return { compare, load, stop }
}
