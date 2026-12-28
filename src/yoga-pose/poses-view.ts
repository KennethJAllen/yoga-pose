import { CLUSTER_COUNT, createAtlas } from './atlas'
import { clusterDistances } from './cluster'
import { catalog, poseByName, type NamedPose } from './data'
import { TONES, thumbnail } from './figure'
import { align, distance2, type FlowMetric } from './geometry'
import { embedDistances, type Point2D } from './mds'
import { createViewer } from './viewer'

const PRESETS: readonly [string, string][] = [
  ['Upward Staff', 'Downward Dog'],
  ['Handstand', 'Upward Salute'],
  ['Mountain', 'Locust'],
  ['Staff', 'Boat'],
]

const TEMPLATE = `
<div class="yp-duet">
  <div class="yp-card">
    <div class="yp-card-head">
      <span class="yp-label yp-name-a"><b>A</b><span></span></span>
      <span class="yp-label yp-name-b"><b>B</b><span></span></span>
    </div>
    <div class="yp-viewer"></div>
    <div class="yp-card-foot">
      <span>Drag to rotate</span>
      <button type="button" class="yp-link-btn">Reset view</button>
    </div>
  </div>

  <div class="yp-card">
    <div class="yp-card-head"><span class="yp-label">Map of poses</span></div>
    <div class="yp-map">
      <canvas></canvas>
      <div class="yp-tooltip" hidden></div>
    </div>
    <div class="yp-card-foot"><span class="yp-map-hint"></span></div>
  </div>
</div>

<div class="yp-readout">
  <div class="yp-stat" data-metric="position"><span>With gravity</span><strong></strong></div>
  <div class="yp-stat" data-metric="shape"><span>Body shape only</span><strong></strong></div>
  <div class="yp-stat" data-angle><span>Best 3D rotation</span><strong></strong></div>
</div>

<div class="yp-shelf">
  <span class="yp-label">Rotated pairs to try</span>
  <div class="yp-tiles"></div>
</div>
`

interface Space {
  distances: number[][]
  points: Point2D[]
  clusters: number[]
}

function measure(metric: FlowMetric, previous: readonly Point2D[] | null = null): Space {
  const squared = catalog.map((a) =>
    catalog.map((b) => (a === b ? 0 : distance2(a.q, b.q, metric))),
  )
  const distances = squared.map((row) => row.map(Math.sqrt))
  return {
    distances,
    points: embedDistances(squared, previous).points,
    clusters: clusterDistances(distances, CLUSTER_COUNT),
  }
}

export interface PosesView {
  setMetric: (metric: FlowMetric) => void
  dispose: () => void
}

/** Two poses side by side, and where they sit among all the others. */
export function createPosesView(root: HTMLElement): PosesView {
  root.innerHTML = TEMPLATE
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!

  const position = measure('position')
  const spaces: Record<FlowMetric, Space> = { position, shape: measure('shape', position.points) }

  const viewer = createViewer(q('.yp-viewer'), q<HTMLButtonElement>('.yp-link-btn'), { compare: true })
  // The map always compares the last two poses chosen.
  const map = createAtlas(q('.yp-map'), (pose) => {
    if (pose !== pair[1]) show([pair[1], pose])
  })
  let metric: FlowMetric = 'position'
  let pair: [NamedPose, NamedPose] = [poseByName('Upward Staff'), poseByName('Downward Dog')]

  const tiles = PRESETS.map((names) => {
    const poses = names.map(poseByName) as [NamedPose, NamedPose]
    const tile = document.createElement('button')
    tile.type = 'button'
    tile.className = 'yp-tile'
    const stills = document.createElement('i')
    stills.append(
      thumbnail(poses[0].q, TONES.rose, 60, 72),
      thumbnail(poses[1].q, TONES.teal, 60, 72),
    )
    tile.append(stills, names.join(' & '))
    tile.addEventListener('click', () => show(poses))
    return { tile, poses }
  })
  q('.yp-tiles').append(...tiles.map((t) => t.tile))

  function drawMap(animate: boolean) {
    map.setState(catalog, spaces[metric].points, spaces[metric].clusters, animate)
  }

  function show(next: [NamedPose, NamedPose], animate = true) {
    pair = next
    const [a, b] = pair
    const [i, j] = pair.map((pose) => catalog.indexOf(pose))
    const alignment = align(a.q, b.q)

    q('.yp-name-a span').textContent = a.name
    q('.yp-name-b span').textContent = b.name
    q('.yp-map-hint').textContent = `Click a pose to compare it with ${b.name}`
    for (const m of ['position', 'shape'] as const) {
      const stat = q(`[data-metric="${m}"]`)
      stat.querySelector('strong')!.textContent = `${spaces[m].distances[i][j].toFixed(2)} m`
      stat.classList.toggle('is-active', m === metric)
    }
    q('[data-angle] strong').textContent = `${Math.round((alignment.angle * 180) / Math.PI)}°`
    for (const { tile, poses } of tiles) {
      tile.setAttribute('aria-pressed', String(poses[0] === a && poses[1] === b))
    }
    map.setPair(pair)
    viewer.setComparison(a.q, b.q, alignment, metric === 'shape', animate)
  }

  drawMap(false)
  show(pair, false)

  return {
    setMetric(next) {
      metric = next
      drawMap(true)
      show(pair)
    },
    dispose() {
      viewer.dispose()
      map.dispose()
    },
  }
}
