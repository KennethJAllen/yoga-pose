import { TONES, thumbnail } from './figure'
import { flows, journey, type Flow } from './flows'
import type { FlowMetric } from './geometry'
import { createTrace } from './trace'
import { createViewer } from './viewer'

const PLAY = 'M7 4L20 12L7 20Z'
const PAUSE = 'M6 5H10V19H6ZM14 5H18V19H14Z'

const TEMPLATE = `
<div class="yp-tiles" role="group" aria-label="Choose a flow"></div>
<p class="yp-caption" aria-live="polite"></p>

<div class="yp-duet">
  <div class="yp-card">
    <div class="yp-card-head"><span class="yp-label">On the mat</span></div>
    <div class="yp-viewer"></div>
    <div class="yp-card-foot">
      <span>Drag to rotate</span>
      <button type="button" class="yp-link-btn">Reset view</button>
    </div>
  </div>

  <div class="yp-card">
    <div class="yp-card-head">
      <span class="yp-label">Path through pose space</span>
      <span class="yp-quiet yp-journey"></span>
    </div>
    <div class="yp-path"></div>
    <div class="yp-card-foot"><span>Drag along the path, or click a pose</span></div>
  </div>
</div>

<div class="yp-card yp-timeline">
  <div class="yp-card-head">
    <button type="button" class="yp-play">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path /></svg>
    </button>
    <span class="yp-label">Movement by body region</span>
    <span class="yp-quiet yp-clock"></span>
  </div>
  <div class="yp-heat"></div>
</div>
`

export interface FlowsView {
  setMetric: (metric: FlowMetric) => void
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
  const trace = createTrace(q('.yp-path'), q('.yp-heat'), seek, (index) => {
    preview = index
    display(index ?? current)
  })

  let flow = flows[0]
  let metric: FlowMetric = 'position'
  let active = false
  let stale = true
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
  /** Playback position, in frames; hovering the timeline previews another. */
  let current = 0
  let preview: number | null = null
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
    tile.append(still, f.name)
    tile.addEventListener('click', () => choose(f))
    return tile
  })
  q('.yp-tiles').append(...tiles)

  function display(index: number) {
    const { frames } = flow
    // Playback falls between frames, so blend the two neighbours.
    const k = Math.floor(index)
    const [a, b] = [frames[k], frames[Math.min(k + 1, frames.length - 1)]]
    const s = index - k
    const pose = s ? a.q.map((r, j) => r.clone().slerp(b.q[j], s)) : a.q
    dancer.position(pose, a.root && b.root && a.root.clone().lerp(b.root, s))
    trace.update(index)
    const time = a.time + (b.time - a.time) * s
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
    if (preview === null && last !== null) {
      clock = (clock + (now - last) / 1000) % duration()
      current = (clock / duration()) * (flow.frames.length - 1)
      display(current)
    }
    last = now
    raf = requestAnimationFrame(tick)
  }

  function seek(index: number) {
    playing = false
    preview = null
    current = index
    clock = flow.frames[index].time
    display(current)
    schedule()
  }

  function choose(next: Flow) {
    if (next === flow) return
    flow = next
    current = clock = 0
    preview = null
    load()
  }

  function load() {
    stale = !active
    if (stale) return
    tiles.forEach((tile, i) => tile.setAttribute('aria-pressed', String(flows[i] === flow)))
    trace.load(flow.frames, metric)
    const { length, gap } = journey(flow.frames, metric)
    // Choreographed flows return exactly; only a recording has a gap worth reporting.
    const miss = gap < 0.001 ? '' : `, ${(gap * 100).toFixed(1)} cm gap`
    q('.yp-journey').textContent = `${length.toFixed(2)} m${miss}`
    q('.yp-caption').textContent = flow.caption[metric]
    display(current)
  }

  playButton.addEventListener('click', () => {
    playing = !playing
    schedule()
  })
  document.addEventListener('visibilitychange', schedule)

  return {
    setMetric(next) {
      metric = next
      load()
    },
    setActive(next) {
      active = next
      preview = null
      if (active && stale) load()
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
