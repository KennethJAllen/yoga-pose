import { sanskrit } from './data'
import { TONES, thumbnail } from './figure'
import { flows, type Flow } from './flows'
import { regions } from './geometry'
import { analyzeFlow, createNarrator, type FlowAnalysis } from './flow-analysis'
import { movementTones, palette } from './flow-colors'
import { degrees } from './distances'
import { createTrace, between } from './trace'
import { createViewer } from './viewer'

const PLAY = 'M7 4L20 12L7 20Z'
const PAUSE = 'M6 5H10V19H6ZM14 5H18V19H14Z'

const TEMPLATE = `
<div class="yp-tiles" role="group" aria-label="Choose a flow"></div>
<p class="yp-caption" aria-live="polite"></p>

<div class="yp-duet">
  <div class="yp-card">
    <div class="yp-card-head yp-cue">
      <span class="yp-label"><span></span><small></small></span>
      <span class="yp-breath"></span>
    </div>
    <div class="yp-viewer"></div>
    <div class="yp-card-foot">
      <span>Drag to rotate</span>
      <button type="button" class="yp-link-btn">Reset view</button>
    </div>
  </div>

  <div class="yp-card">
    <div class="yp-card-head">
      <span class="yp-label">Path of the flow</span>
    </div>
    <div class="yp-path"></div>
    <div class="yp-card-foot"><span>Drag along the curve or select a pose to pause there.</span></div>
  </div>
</div>

<div class="yp-movement">
  <div class="yp-key" role="group" aria-label="Body regions">
    ${regions.map((region) => `<span data-region="${region}" style="--region:${palette[region]}">${region}</span>`).join('')}
  </div>
  <p data-motion></p>
</div>
<div class="yp-card yp-transport">
  <button type="button" class="yp-play">
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path /></svg>
  </button>
  <div class="yp-timeline"></div>
  <span class="yp-quiet yp-clock"></span>
</div>
<div class="yp-readout">
  <div class="yp-stat"><span>From Mountain</span><strong data-gap></strong></div>
  <div class="yp-stat"><span>Traveled</span><strong data-travel></strong></div>
</div>

`

export interface FlowsView {
  /** Flows play, and are measured, only while they are on screen. */
  setActive: (active: boolean) => void
  dispose: () => void
}

/** A figure moving through a flow, beside the curve it traces in pose space. */
export function createFlowsView(root: HTMLElement): FlowsView {
  root.innerHTML = TEMPLATE
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!

  const playButton = q<HTMLButtonElement>('.yp-play')
  const dancer = createViewer(q('.yp-viewer'), q<HTMLButtonElement>('.yp-link-btn'))
  const trace = createTrace(q('.yp-path'), q('.yp-timeline'), seek)

  let flow = flows[0]
  let analysis: FlowAnalysis
  const explain = createNarrator()
  const message = q('[data-motion]')
  const legend = root.querySelectorAll<HTMLElement>('[data-region]')
  let active = false
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
  /** Playback position, in frames. */
  let current = 0
  let clock = 0
  let last: number | null = null
  let raf = 0

  const duration = () => flow.frames[flow.frames.length - 1].time

  const tiles = flows.map((f) => {
    const tile = document.createElement('button')
    tile.type = 'button'
    tile.className = 'yp-tile'
    const still = document.createElement('i')
    still.append(thumbnail(f.frames.find((x) => x.landmark === f.cover)!.q, TONES.rose, 72, 60))
    const original = document.createElement('small')
    original.textContent = f.sanskrit
    tile.append(still, f.name, original)
    tile.addEventListener('click', () => choose(f))
    return tile
  })
  q('.yp-tiles').append(...tiles)
  q('.yp-tiles').hidden = flows.length < 2

  function display(index: number) {
    const { frames } = flow
    // Playback falls between frames, so blend the two neighbours.
    const k = Math.floor(index)
    const [a, b] = [frames[k], frames[Math.min(k + 1, frames.length - 1)]]
    const s = index - k
    const pose = s ? a.q.map((r, j) => r.clone().slerp(b.q[j], s)) : a.q
    const move = analysis.movement[k]
    const colors = movementTones(move, analysis.movement[k + 1] ?? move, s)
    dancer.position(pose, a.root.clone().lerp(b.root, s), colors)
    trace.update(index)
    q('[data-gap]').textContent = degrees(between(analysis.fromStart, index))
    q('[data-travel]').textContent = degrees(between(analysis.traveled, index))
    const time = a.time + (b.time - a.time) * s
    const caption = explain(move, time, playing)
    if (message.textContent !== caption) message.textContent = caption
    for (const item of legend) item.classList.toggle('is-leading', item.dataset.region === move.dominant)
    const cue = flow.cues.filter((c) => c.time <= time + 1e-8).at(-1)!
    q('.yp-cue .yp-label span').textContent = cue.pose
    q('.yp-cue small').textContent = sanskrit(cue.pose)
    q('.yp-breath').textContent = cue.breath
    q('.yp-clock').textContent = `${time.toFixed(1)} / ${duration().toFixed(1)} s`
  }

  function schedule() {
    playButton.setAttribute('aria-label', playing ? 'Pause' : 'Play')
    playButton.querySelector('path')!.setAttribute('d', playing ? PAUSE : PLAY)
    cancelAnimationFrame(raf)
    last = null
    if (playing && active && !document.hidden) raf = requestAnimationFrame(tick)
  }

  function tick(now: number) {
    if (last !== null) {
      clock = (clock + (now - last) / 1000) % duration()
      current = (clock / duration()) * (flow.frames.length - 1)
      display(current)
    }
    last = now
    raf = requestAnimationFrame(tick)
  }

  function seek(index: number) {
    playing = false
    current = index
    clock = flow.frames[index].time
    display(current)
    schedule()
  }

  function choose(next: Flow) {
    if (next === flow) return
    flow = next
    current = clock = 0
    last = null
    load()
  }

  function load() {
    tiles.forEach((tile, i) => tile.setAttribute('aria-pressed', String(flows[i] === flow)))
    analysis = analyzeFlow(flow.frames)
    trace.load(flow.frames, analysis.movement)
    q('.yp-caption').textContent = flow.caption
    display(current)
  }

  load()
  playButton.addEventListener('click', () => {
    playing = !playing
    if (!playing) display(current)
    schedule()
  })
  document.addEventListener('visibilitychange', schedule)

  return {
    setActive(next) {
      active = next
      schedule()
    },
    dispose() {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', schedule)
      dancer.dispose()
      trace.dispose()
    },
  }
}
