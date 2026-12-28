import './yoga-pose.css'
import { catalog, familyColors, poseByName, type NamedPose } from './data'
import { align, distance2, quotientDistance2, region, type FlowMetric } from './geometry'
import { embedDistances } from './mds'
import { clusterDistances } from './cluster'
import { recordings, journey } from './recordings'
import { idealFlow } from './ideal'
import { createViewer } from './viewer'
import { TONES, thumbnail, type Tones } from './figure'
import { createAtlas } from './atlas'
import { createTrace } from './trace'

const CLUSTER_COLORS = Object.values(familyColors)

const PRESETS: readonly [string, string][] = [
  ['Upward Staff', 'Downward Dog'],
  ['Handstand', 'Upward Salute'],
  ['Mountain', 'Locust'],
  ['Staff', 'Boat'],
]

const TEMPLATE = `
<div class="yp-tabs" role="tablist" aria-label="Explorer views">
  <button type="button" class="yp-tab" data-tab="poses" aria-selected="true">Pose Space</button>
  <button type="button" class="yp-tab" data-tab="flow" aria-selected="false">Sun Salutation Flow</button>
</div>

<div class="yp-panel" data-panel="poses">
  <div class="yp-mode-bar">
    <div class="yp-segmented" role="group" aria-label="How poses are compared">
      <button type="button" data-geom="world" aria-pressed="true">With gravity</button>
      <button type="button" data-geom="quotient" aria-pressed="false">Ignore whole-body rotation</button>
    </div>
    <p class="yp-mode-desc"></p>
  </div>

  <div class="yp-duet">
    <div class="yp-card">
      <div class="yp-pair-bar">
        <button type="button" class="yp-slot yp-slot-a" aria-pressed="false"><b>A</b><span></span></button>
        <button type="button" class="yp-slot yp-slot-b" aria-pressed="true"><b>B</b><span></span></button>
      </div>
      <div class="yp-viewer"></div>
      <div class="yp-card-foot">
        <span>Drag to rotate</span>
        <button type="button" class="yp-link-btn yp-pose-reset">Reset view</button>
      </div>
    </div>

    <div class="yp-card">
      <div class="yp-card-head">
        <span class="yp-label">Map of poses</span>
        <label class="yp-check"><input type="checkbox" class="yp-cluster-toggle" checked /> Cluster by similarity</label>
      </div>
      <div class="yp-map">
        <canvas></canvas>
        <div class="yp-tooltip" hidden></div>
      </div>
      <div class="yp-card-foot">
        <span class="yp-map-hint"></span>
        <div class="yp-legend"></div>
      </div>
    </div>
  </div>

  <div class="yp-readout">
    <div class="yp-stat" data-stat="world">
      <span>With gravity</span>
      <strong class="yp-val-world"></strong>
    </div>
    <div class="yp-stat" data-stat="quotient">
      <span>Body shape only</span>
      <strong class="yp-val-quot"></strong>
    </div>
    <div class="yp-stat">
      <span>Best 3D rotation</span>
      <strong class="yp-val-angle"></strong>
    </div>
    <p class="yp-pair-note"></p>
  </div>

  <div class="yp-shelves">
    <div>
      <span class="yp-label yp-nearest-lead"></span>
      <div class="yp-nearest"></div>
    </div>
    <div>
      <span class="yp-label">Rotated pairs to try</span>
      <div class="yp-presets"></div>
    </div>
  </div>
</div>

<div class="yp-panel" data-panel="flow" hidden>
  <div class="yp-mode-bar">
    <div class="yp-segmented" role="group" aria-label="Flow geometry">
      <button type="button" data-flow-geom="position" aria-pressed="true">With gravity</button>
      <button type="button" data-flow-geom="shape" aria-pressed="false">Ignore whole-body rotation</button>
    </div>
    <label class="yp-select-wrap">
      Sequence
      <select class="yp-take" aria-label="Sun Salutation sequence"></select>
    </label>
  </div>
  <p class="yp-flow-desc"></p>

  <div class="yp-duet">
    <div class="yp-card">
      <div class="yp-card-head">
        <span class="yp-label">On the mat</span>
        <label class="yp-check"><input type="checkbox" class="yp-heat-toggle" /> Highlight movement</label>
      </div>
      <div class="yp-dancer"></div>
      <div class="yp-card-foot">
        <span>Drag to rotate</span>
        <button type="button" class="yp-link-btn yp-flow-reset">Reset view</button>
      </div>
    </div>

    <div class="yp-card">
      <div class="yp-card-head">
        <span class="yp-label">Path through pose space</span>
        <span class="yp-flow-metrics"></span>
      </div>
      <div class="yp-path"></div>
      <div class="yp-card-foot"><span>Drag along the curve or click a landmark to scrub</span></div>
    </div>
  </div>

  <div class="yp-transport">
    <button type="button" class="yp-play" aria-label="Play">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4L20 12L7 20Z"/></svg>
    </button>
    <output class="yp-elapsed">0.0s</output>
    <input type="range" class="yp-timeline" aria-label="Moment in the flow" min="0" value="0" />
    <span class="yp-duration"></span>
    <select class="yp-speed" aria-label="Playback speed">
      <option value="0.5">0.5×</option>
      <option value="1" selected>1×</option>
      <option value="1.5">1.5×</option>
      <option value="2">2×</option>
    </select>
  </div>

  <div class="yp-card yp-heat-card">
    <div class="yp-card-head">
      <span class="yp-label">Movement speed by body region</span>
      <span class="yp-scale">Slower <i></i> Faster</span>
    </div>
    <div class="yp-spectrum"></div>
  </div>
</div>
`

export function mount(root: HTMLElement): () => void {
  root.classList.add('yp-root')
  root.innerHTML = TEMPLATE

  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel)!

  // Precompute exact world and quotient (mod SO(3)) distance matrices once.
  const n = catalog.length
  const worldD2 = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) =>
      i === j ? 0 : distance2(catalog[i].q, catalog[j].q, 'position'),
    ),
  )
  const quotD2 = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : quotientDistance2(catalog[i].q, catalog[j].q))),
  )
  const worldD = worldD2.map((r) => r.map(Math.sqrt))
  const quotD = quotD2.map((r) => r.map(Math.sqrt))

  const worldEmbed = embedDistances(worldD2)
  const quotEmbed = embedDistances(quotD2, worldEmbed.points)
  const worldClusters = clusterDistances(worldD, 4)
  const quotClusters = clusterDistances(quotD, 4)

  const caption = (text: string, tag: 'span' | 'small' = 'span') => {
    const el = document.createElement(tag)
    el.textContent = text
    return el
  }
  const still = (...figures: [NamedPose, Tones][]) => {
    const el = document.createElement('i')
    el.append(...figures.map(([pose, tones]) => thumbnail(pose.q, tones, 60, 72)))
    return el
  }

  // ---------- Pose Space ----------
  const poseViewer = createViewer(q<HTMLElement>('.yp-viewer'), { compare: true })
  let quotient = false
  let useClusters = true
  let activeSlot: 0 | 1 = 1
  const pair: [NamedPose, NamedPose] = [poseByName('Upward Staff'), poseByName('Downward Dog')]

  const poseMap = createAtlas(q<HTMLElement>('.yp-map'), (pose) => {
    pair[activeSlot] = pose
    renderComparison()
  })

  function renderMap(animate = true) {
    const coords = quotient ? quotEmbed.points : worldEmbed.points
    const clusters = quotient ? quotClusters : worldClusters
    const groups = useClusters ? clusters : catalog.map((p) => p.family)
    const palette: Record<string | number, string> = useClusters
      ? Object.fromEntries(CLUSTER_COLORS.map((c, i) => [i, c]))
      : familyColors

    poseMap.setState(catalog, coords, groups, palette, useClusters, animate)
    poseMap.setPair(pair)

    const legend = q<HTMLElement>('.yp-legend')
    legend.replaceChildren()
    const keys: (string | number)[] = useClusters
      ? [0, 1, 2, 3]
      : ['Standing', 'Balance', 'Seated', 'Floor']
    for (const key of keys) {
      const count = groups.filter((g) => g === key).length
      if (!count) continue
      const span = document.createElement('span')
      const dot = document.createElement('em')
      dot.style.background = palette[key]
      span.title = `${count} poses`
      span.append(dot, useClusters ? `Group ${Number(key) + 1}` : String(key))
      legend.append(span)
    }

    q('.yp-mode-desc').textContent = quotient
      ? 'Allows rotating the entire body freely in 3D (modulo SO(3)). Rotated twins collapse together and clusters reflect pure body shape.'
      : 'Compares poses as performed on the mat with gravity pointing down. Standing, seated, and inverted poses stay separated.'
  }

  function renderComparison(animateViewer = true) {
    const [a, b] = pair
    const iA = catalog.indexOf(a)
    const iB = catalog.indexOf(b)
    const alignment = align(a.q, b.q)
    const dWorld = worldD[iA][iB]
    const dQuot = Math.sqrt(alignment.distance2)
    const deg = Math.round((alignment.angle * 180) / Math.PI)

    q('.yp-slot-a span').textContent = a.name
    q('.yp-slot-b span').textContent = b.name
    q('.yp-slot-a').setAttribute('aria-pressed', String(activeSlot === 0))
    q('.yp-slot-b').setAttribute('aria-pressed', String(activeSlot === 1))
    q('.yp-map-hint').textContent = `Click a pose to set ${'AB'[activeSlot]}`

    q('.yp-val-world').textContent = `${dWorld.toFixed(2)} m`
    q('.yp-val-quot').textContent = `${dQuot.toFixed(2)} m`
    q('.yp-val-angle').textContent = `${deg}°`
    q('[data-stat="world"]').classList.toggle('is-active', !quotient)
    q('[data-stat="quotient"]').classList.toggle('is-active', quotient)

    const drop = dWorld > 1e-4 ? Math.round(((dWorld - dQuot) / dWorld) * 100) : 0
    q('.yp-pair-note').textContent = quotient
      ? `Rotating ${b.name} by ${deg}° shrinks the gap by ${drop}% (${dWorld.toFixed(2)} m → ${dQuot.toFixed(2)} m).`
      : `On the mat, ${a.name} and ${b.name} are ${dWorld.toFixed(2)} m apart. Switch to "Ignore whole-body rotation" to align them.`

    const row = quotient ? quotD[iA] : worldD[iA]
    const nearest = catalog
      .map((p, j) => ({ pose: p, d: row[j] }))
      .filter((x) => x.pose !== a)
      .sort((x, y) => x.d - y.d)
      .slice(0, 3)

    const strip = q<HTMLElement>('.yp-nearest')
    strip.replaceChildren()
    q('.yp-nearest-lead').textContent = `Closest to ${a.name}`
    for (const item of nearest) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'yp-tile'
      btn.setAttribute('aria-pressed', String(item.pose === b))
      btn.append(still([item.pose, TONES.teal]), caption(item.pose.name), caption(`${item.d.toFixed(2)} m`, 'small'))
      btn.onclick = () => {
        pair[1] = item.pose
        activeSlot = 1
        renderComparison()
      }
      strip.append(btn)
    }

    for (const btn of root.querySelectorAll<HTMLButtonElement>('.yp-presets button')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.a === a.name && btn.dataset.b === b.name))
    }

    poseMap.setPair(pair)
    poseViewer.setComparison(a.q, b.q, alignment, quotient, animateViewer)
  }

  // Wire Pose Space controls
  q('[data-geom="world"]').addEventListener('click', () => {
    if (!quotient) return
    quotient = false
    q('[data-geom="world"]').setAttribute('aria-pressed', 'true')
    q('[data-geom="quotient"]').setAttribute('aria-pressed', 'false')
    renderMap(true)
    renderComparison(true)
  })
  q('[data-geom="quotient"]').addEventListener('click', () => {
    if (quotient) return
    quotient = true
    q('[data-geom="world"]').setAttribute('aria-pressed', 'false')
    q('[data-geom="quotient"]').setAttribute('aria-pressed', 'true')
    renderMap(true)
    renderComparison(true)
  })
  const clusterToggle = q<HTMLInputElement>('.yp-cluster-toggle')
  clusterToggle.addEventListener('change', () => {
    useClusters = clusterToggle.checked
    renderMap(false)
  })
  q('.yp-slot-a').addEventListener('click', () => {
    activeSlot = 0
    renderComparison(false)
  })
  q('.yp-slot-b').addEventListener('click', () => {
    activeSlot = 1
    renderComparison(false)
  })
  q('.yp-pose-reset').addEventListener('click', poseViewer.reset)

  const presetWrap = q<HTMLElement>('.yp-presets')
  for (const [nameA, nameB] of PRESETS) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'yp-tile'
    btn.dataset.a = nameA
    btn.dataset.b = nameB
    btn.append(
      still([poseByName(nameA), TONES.rose], [poseByName(nameB), TONES.teal]),
      caption(`${nameA} & ${nameB}`),
    )
    btn.onclick = () => {
      pair[0] = poseByName(nameA)
      pair[1] = poseByName(nameB)
      activeSlot = 1
      renderComparison()
    }
    presetWrap.append(btn)
  }

  // ---------- Flow ----------
  const dancer = createViewer(q<HTMLElement>('.yp-dancer'))
  const takeSelect = q<HTMLSelectElement>('.yp-take')
  const timeline = q<HTMLInputElement>('.yp-timeline')
  const speedSelect = q<HTMLSelectElement>('.yp-speed')
  const playBtn = q<HTMLButtonElement>('.yp-play')
  const elapsedEl = q<HTMLOutputElement>('.yp-elapsed')
  const durationEl = q<HTMLElement>('.yp-duration')
  const heatToggle = q<HTMLInputElement>('.yp-heat-toggle')

  let flowMetric: FlowMetric = 'position'
  const flows = [idealFlow, ...recordings]
  let frames = flows[0].frames
  let duration = frames[frames.length - 1].time
  let current = 0
  let clock = 0
  let preview: number | null = null
  let lastNow: number | null = null
  let flowRaf = 0
  let flowActive = false
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches

  const flowPlot = createTrace(
    q<HTMLElement>('.yp-path'),
    q<HTMLElement>('.yp-spectrum'),
    seekFlow,
    (idx) => {
      preview = idx
      displayFlow(idx ?? current)
    },
  )

  function displayFlow(index: number) {
    // Playback falls between frames, so blend the two neighbours.
    const k = Math.floor(index)
    const [a, b] = [frames[k], frames[Math.min(k + 1, frames.length - 1)]]
    const s = index - k
    const time = a.time + (b.time - a.time) * s
    const rot = s ? a.q.map((r, j) => r.clone().slerp(b.q[j], s)) : a.q
    const intensity = flowPlot.intensity(index)
    dancer.position(
      rot,
      region.map((r) => intensity[r] ** 2),
      a.root && b.root && a.root.clone().lerp(b.root, s),
    )
    flowPlot.update(index)
    timeline.value = String(Math.round(index))
    elapsedEl.textContent = `${time.toFixed(1)}s`
  }

  function scheduleFlow() {
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play')
    playBtn.title = playing ? 'Pause' : 'Play'
    playBtn
      .querySelector('path')!
      .setAttribute('d', playing ? 'M6 5H10V19H6ZM14 5H18V19H14Z' : 'M7 4L20 12L7 20Z')
    cancelAnimationFrame(flowRaf)
    lastNow = null
    if (playing && flowActive && !document.hidden) flowRaf = requestAnimationFrame(tickFlow)
  }

  function tickFlow(now: number) {
    if (preview === null) {
      if (lastNow != null) {
        clock = (clock + ((now - lastNow) * Number(speedSelect.value)) / 1000) % duration
      }
      const next = (clock / duration) * (frames.length - 1)
      if (current !== next) {
        current = next
        displayFlow(current)
      }
    }
    lastNow = now
    flowRaf = requestAnimationFrame(tickFlow)
  }

  function seekFlow(index: number) {
    playing = false
    preview = null
    current = index
    clock = frames[index].time
    displayFlow(current)
    scheduleFlow()
  }

  function loadFlow() {
    flowPlot.load(frames, flowMetric)
    const { length, gap } = journey(frames, flowMetric)
    q('.yp-flow-metrics').textContent = `Path ${length.toFixed(2)} m · End gap ${(gap * 100).toFixed(1)} cm`
    q('.yp-flow-desc').textContent =
      flowMetric === 'shape'
        ? 'Whole-body tilting is removed (modulo SO(3)). Watch Low plank fold back near Start: it is almost Mountain Pose, lying down.'
        : 'Every frame of the Sun Salutation becomes a point on a curve. Doubling playback speed moves faster along the exact same path.'
    displayFlow(current)
  }

  flows.forEach((flow, i) =>
    takeSelect.add(new Option(i ? `Recorded · ${flow.name}` : flow.name, String(i))),
  )
  takeSelect.addEventListener('change', () => {
    frames = flows[Number(takeSelect.value)].frames
    current = 0
    clock = 0
    preview = null
    duration = frames[frames.length - 1].time
    durationEl.textContent = `${duration.toFixed(1)}s`
    timeline.max = String(frames.length - 1)
    loadFlow()
  })

  q('[data-flow-geom="position"]').addEventListener('click', () => {
    if (flowMetric === 'position') return
    flowMetric = 'position'
    q('[data-flow-geom="position"]').setAttribute('aria-pressed', 'true')
    q('[data-flow-geom="shape"]').setAttribute('aria-pressed', 'false')
    loadFlow()
  })
  q('[data-flow-geom="shape"]').addEventListener('click', () => {
    if (flowMetric === 'shape') return
    flowMetric = 'shape'
    q('[data-flow-geom="position"]').setAttribute('aria-pressed', 'false')
    q('[data-flow-geom="shape"]').setAttribute('aria-pressed', 'true')
    loadFlow()
  })

  timeline.addEventListener('input', () => seekFlow(Number(timeline.value)))
  playBtn.addEventListener('click', () => {
    playing = !playing
    scheduleFlow()
  })
  heatToggle.addEventListener('change', () => {
    dancer.toggleHeat()
  })
  q('.yp-flow-reset').addEventListener('click', dancer.reset)
  const onVis = () => scheduleFlow()
  document.addEventListener('visibilitychange', onVis)

  // ---------- Tab switching ----------
  function setTab(tab: 'poses' | 'flow') {
    const isFlow = tab === 'flow'
    q('[data-tab="poses"]').setAttribute('aria-selected', String(!isFlow))
    q('[data-tab="flow"]').setAttribute('aria-selected', String(isFlow))
    q<HTMLElement>('[data-panel="poses"]').hidden = isFlow
    q<HTMLElement>('[data-panel="flow"]').hidden = !isFlow
    flowActive = isFlow
    preview = null
    if (isFlow) displayFlow(current)
    scheduleFlow()
  }

  q('[data-tab="poses"]').addEventListener('click', () => setTab('poses'))
  q('[data-tab="flow"]').addEventListener('click', () => setTab('flow'))

  // Initialize both views cleanly.
  renderMap(false)
  renderComparison(false)
  durationEl.textContent = `${duration.toFixed(1)}s`
  timeline.max = String(frames.length - 1)
  loadFlow()
  setTab('poses')

  return () => {
    cancelAnimationFrame(flowRaf)
    document.removeEventListener('visibilitychange', onVis)
    poseViewer.dispose()
    poseMap.dispose()
    dancer.dispose()
    flowPlot.dispose()
    root.replaceChildren()
  }
}
