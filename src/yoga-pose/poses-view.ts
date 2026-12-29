import { CLUSTER_COUNT, createAtlas } from './atlas'
import { clusterDistances } from './cluster'
import { catalog, poseByName, sanskrit, type NamedPose } from './data'
import { TONES, thumbnail } from './figure'
import { align, distance2, type FlowMetric } from './geometry'
import { embedDistances, type Point2D } from './mds'
import { createViewer } from './viewer'

/** Pairs of nearly one shape, and what changes between them on the mat. */
const PRESETS: readonly { names: [string, string]; note: string }[] = [
  {
    names: ['Staff, Arms Up', 'Downward Dog'],
    note:
      'Both fold at the hips, with straight legs and arms reaching overhead. Seated, the floor holds you and ' +
      'the work is sitting tall. In Downward Dog your hands and feet hold you, and your shoulders carry weight.',
  },
  {
    names: ['Handstand', 'Upward Salute'],
    note:
      'One long line from hands to feet, either way up. In Upward Salute the arms only have to reach; in ' +
      'Handstand they carry the whole body, and balance moves from the feet to the hands.',
  },
  {
    names: ['Mountain', 'Locust'],
    note:
      'Both are long and straight with the arms by the sides. Standing, your bones stack over your feet. ' +
      'Face down, the back of the body has to lift the chest and legs against their own weight.',
  },
  {
    names: ['Staff', 'Boat'],
    note:
      'The same fold at the hips, tipped back. In Staff the legs rest on the floor; in Boat nothing holds ' +
      'them up but you, so a quiet seat becomes hard work for the front of the body.',
  },
]

/** A percent difference in words. */
const inWords = (percent: number) =>
  percent < 10 ? 'Nearly the same' : percent < 30 ? 'Similar' : percent < 50 ? 'Different' : 'Very different'

const TEMPLATE = `
<div class="yp-duet">
  <div class="yp-card">
    <div class="yp-card-head">
      <span class="yp-label yp-name-a"><b>A</b><span></span><small></small></span>
      <span class="yp-label yp-name-b"><b>B</b><span></span><small></small></span>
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
    <div class="yp-card-foot"><span>Closer means more alike. Colors group similar poses.</span><span class="yp-map-hint"></span></div>
  </div>
</div>

<div class="yp-readout">
  <div class="yp-stat" data-metric="position"><span>On the mat</span><strong></strong> <small></small></div>
  <div class="yp-stat" data-metric="shape"><span>Shape only</span><strong></strong> <small></small></div>
  <div class="yp-stat" data-angle><span>Turn needed</span><strong></strong></div>
</div>
<p class="yp-note" aria-live="polite"></p>
<details class="yp-method">
  <summary>How is the percent difference calculated?</summary>
  <ol>
    <li><b>Line up the poses.</b> On the mat, the pelvises are placed together and neither pose is
      turned. For shape only, B is also turned and shifted to fit A as closely as possible.</li>
    <li><b>Measure the gap.</b> Take the distance from each point on body A to the same point on body B,
      and average it over the whole body (as a root mean square).</li>
    <li><b>Divide by the largest gap.</b> <span class="yp-method-scale"></span></li>
  </ol>
  <p class="yp-method-example"></p>
  <p>This compares where the body is, not effort, sensation or breath. A right side and a left side count as
    different shapes.</p>
</details>

<div class="yp-shelf">
  <span class="yp-label">Same shape, different relationship to the floor</span>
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
  // Both metrics share one scale, so their percentages can be compared: 100% is the most
  // different pair in the catalog on the mat. Turning them to line up can only bring poses closer.
  const largest = Math.max(...position.distances.flat())
  const farthest = position.distances.findIndex((row) => row.includes(largest))
  const extremes = [farthest, position.distances[farthest].indexOf(largest)].map((i) => catalog[i].name)
  const cm = (metres: number) => `${(metres * 100).toFixed(1)} cm`
  q('.yp-method-scale').textContent =
    `100% is the most different pair of poses here on the mat, ${extremes.join(' and ')}, ` +
    `${cm(largest)} apart. Both percentages use this scale.`

  let metric: FlowMetric = 'position'
  let pair: [NamedPose, NamedPose] = [poseByName('Staff, Arms Up'), poseByName('Downward Dog')]

  const tiles = PRESETS.map(({ names, note }) => {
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
    return { tile, poses, note }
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

    for (const [slot, { name }] of [['a', a], ['b', b]] as const) {
      q(`.yp-name-${slot} span`).textContent = name
      q(`.yp-name-${slot} small`).textContent = sanskrit(name)
    }
    q('.yp-map-hint').textContent = `Choose a pose to compare it with ${b.name}.`
    const sums = { position: '', shape: '' }
    for (const m of ['position', 'shape'] as const) {
      const gap = spaces[m].distances[i][j]
      const percent = Math.round((100 * gap) / largest)
      sums[m] = `${cm(gap)} ÷ ${cm(largest)} = ${percent}%`
      const stat = q(`[data-metric="${m}"]`)
      stat.querySelector('strong')!.textContent = inWords(percent)
      stat.querySelector('small')!.textContent = `${percent}% apart`
      stat.classList.toggle('is-active', m === metric)
    }
    q('.yp-method-example').textContent =
      `${a.name} and ${b.name}: ${sums.position} on the mat, and ${sums.shape} for shape only.`
    q('[data-angle] strong').textContent = `${Math.round((alignment.angle * 180) / Math.PI)}°`
    let about = ''
    for (const { tile, poses, note } of tiles) {
      const chosen = poses[0] === a && poses[1] === b
      tile.setAttribute('aria-pressed', String(chosen))
      if (chosen) about = note
    }
    q('.yp-note').textContent = about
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
