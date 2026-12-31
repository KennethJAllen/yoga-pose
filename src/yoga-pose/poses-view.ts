import { CLUSTER_COUNT, createAtlas } from './atlas'
import { clusterDistances } from './cluster'
import { catalog, poseByName, sanskrit, type NamedPose } from './data'
import { TONES, thumbnail } from './figure'
import { comparePoses, defaults, type Alignment, type ComparisonSettings } from './geometry'
import { distanceTable, degrees, formatDistance } from './distances'
import { embedDistances, type Point2D } from './mds'
import { createViewer } from './viewer'

const examples = [
  [
    'Staff, Arms Up',
    'Downward Dog',
    'The same fold at the hips and reach through the arms. In Staff the seat supports you. In Downward Dog your hands and feet share that job.',
  ],
  [
    'Upward Salute',
    'Handstand',
    'Turn the figures until they overlap. Notice how the hands change from reaching overhead to pressing against the floor.',
  ],
  [
    'Upward Salute',
    'Warrior III',
    'One hip bends while the other leg stays in line with the torso. A single joint change can move an entire leg across the map.',
  ],
  [
    'Star',
    'Warrior II',
    'Look at the front knee and the turn of the head. Most of the upper body stays in much the same place.',
  ],
]

export type Pair = [NamedPose, NamedPose]
export const initialPair: Pair = [poseByName(examples[0][0]), poseByName(examples[0][1])]

function pickers(el: HTMLElement, choose: (pair: Pair) => void) {
  const selects = Array.from(el.querySelectorAll<HTMLSelectElement>('[data-slot]'))
  selects.forEach((select) => {
    for (const p of catalog) select.add(new Option(p.name))
    select.onchange = () => {
      const next = selects.map((s) => poseByName(s.value)) as Pair
      choose(next)
    }
  })
  return (pair: Pair) => {
    selects.forEach((select, i) => {
      select.value = pair[i].name
      const label = select.parentElement!.querySelector('small')
      if (label) label.textContent = sanskrit(pair[i].name)
    })
  }
}

const pairInputs = ['A', 'B']
  .map(
    (slot) =>
      `<label class="yp-label yp-name-${slot.toLowerCase()}"><b>${slot}</b><select data-slot aria-label="Pose ${slot}"></select><small></small></label>`,
  )
  .join('')

export function createPosesView(
  el: HTMLElement,
  choose: (pair: Pair) => void,
  change: (alignment: Alignment) => void,
) {
  el.innerHTML = `
    <div class="yp-pickers">${pairInputs}</div>
    <div class="yp-viewer"></div>
    <div class="yp-card-foot"><span>Drag to rotate</span><button type="button" class="yp-link-btn">Reset view</button></div>
    <div class="yp-controls"><div class="yp-segmented" role="group" aria-label="Position alignment">
      <button type="button" data-align="position">On the mat</button><button type="button" data-align="shape">Aligned</button>
    </div><span class="yp-quiet" data-turn></span></div>
    <div class="yp-readout" aria-live="polite">
      <div class="yp-stat"><span>Position gap</span><strong data-pos></strong></div>
      <div class="yp-stat"><span>Joint rotation</span><strong data-joint></strong></div>
    </div>
    <p class="yp-quiet">Align the figures and watch the gap shrink. The joint angles stay the same because the bends and twists within each body haven’t changed.</p>
    <p class="yp-note"></p>
    <label class="yp-quiet">Highlight a joint <select data-highlight></select></label>
    <div class="yp-tiles" role="group" aria-label="Example pairs"></div>`
  const setPickers = pickers(el, choose)
  const viewer = createViewer(el.querySelector('.yp-viewer')!, el.querySelector('.yp-link-btn')!, {
    compare: true,
  })
  const buttons = el.querySelectorAll<HTMLButtonElement>('[data-align]')
  for (const b of buttons) b.onclick = () => change(b.dataset.align === 'shape' ? 'shape' : 'position')
  const tiles = examples.map(([a, b, note]) => {
    const first = poseByName(a),
      second = poseByName(b)
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'yp-tile'
    const stills = document.createElement('i')
    stills.append(thumbnail(first.q, TONES.rose, 60, 65), thumbnail(second.q, TONES.teal, 60, 65))
    button.append(stills, a + ' & ' + b)
    button.onclick = () => choose([first, second])
    el.querySelector('.yp-tiles')!.append(button)
    return { button, first, second, note }
  })
  const highlight = el.querySelector<HTMLSelectElement>('[data-highlight]')!
  highlight.onchange = () => viewer.highlight(highlight.value ? Number(highlight.value) : null)
  let previous: Pair | undefined
  let previousAlignment: Alignment | undefined
  return {
    update(pair: Pair, alignment: Alignment) {
      if (previous === pair && previousAlignment === alignment) return
      const [a, b] = pair
      setPickers(pair)
      const r = comparePoses(a.q, b.q, { ...defaults, alignment })
      const aligned = alignment === 'shape'
      for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.align === alignment))
      el.querySelector('[data-pos]')!.textContent = (100 * r.position).toFixed(1) + ' cm'
      el.querySelector('[data-joint]')!.textContent = degrees(r.articulation)
      el.querySelector('[data-turn]')!.textContent = 'Whole-body turn to align · ' + degrees(r.alignment.angle)
      const joints = r.joints.sort((a, b) => b.angle - a.angle)
      let note =
        a === b
          ? 'Both figures show the same pose.'
          : 'The largest joint difference is at the ' +
            joints[0].name.toLowerCase() +
            ' (' +
            degrees(joints[0].angle) +
            ').'
      for (const tile of tiles) {
        const active = (a === tile.first && b === tile.second) || (a === tile.second && b === tile.first)
        tile.button.setAttribute('aria-pressed', String(active))
        if (active) note = tile.note
      }
      el.querySelector('.yp-note')!.textContent = note
      el.querySelector('canvas')!.setAttribute(
        'aria-label',
        a.name +
          ' and ' +
          b.name +
          (aligned ? ', aligned.' : ', side by side.') +
          ' Use the arrow keys to rotate, plus and minus to zoom.',
      )
      if (previous !== pair) {
        highlight.replaceChildren(
          new Option('None', ''),
          ...joints.map((j) => new Option(j.name + ' · ' + degrees(j.angle), String(j.index))),
        )
        viewer.highlight(null)
      }
      viewer.setComparison(a.q, b.q, r.alignment, aligned, !!previous)
      previous = pair
      previousAlignment = alignment
    },
    dispose: viewer.dispose,
  }
}

export function createMapView(el: HTMLElement, choose: (pair: Pair) => void) {
  el.innerHTML = `
    <div class="yp-controls" data-map-controls>
      <div class="yp-segmented" role="group" aria-label="Map distance">
        <button type="button" data-measure="rotation">Joint rotation</button>
        <button type="button" data-measure="position">Body shape</button>
      </div>
      <span class="yp-quiet" data-method></span>
    </div>
    <div class="yp-match" aria-live="polite"><span></span><button type="button" class="yp-link-btn"></button><a href="#yp-compare">View pair ↑</a></div>
    <div class="yp-map"><canvas role="img" aria-label="Pose map. Use the menus below to select any two poses."></canvas><div class="yp-tooltip" hidden></div></div>
    <p class="yp-quiet">Choose a dot to replace B, or select either pose below.</p>
    <div class="yp-pickers">${pairInputs}</div>`
  let pair = initialPair
  const map = createAtlas(el.querySelector('.yp-map')!, (p) => choose([pair[0], p]))
  const setPickers = pickers(el, choose)
  const table = distanceTable(catalog, catalog)
  let coords: Point2D[] | null = null
  const buttons = el.querySelectorAll<HTMLButtonElement>('[data-measure]')
  const rotation: ComparisonSettings = { ...defaults, measure: 'rotation' }
  const shape: ComparisonSettings = { ...defaults, measure: 'position', alignment: 'shape' }
  let settings = rotation
  let previous: ComparisonSettings | undefined
  let squared: number[][]
  for (const button of buttons)
    button.onclick = () => update(pair, button.dataset.measure === 'rotation' ? rotation : shape)
  function update(next: Pair, mode = settings) {
    settings = mode
    pair = next
    setPickers(pair)
    if (settings !== previous) {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.measure === settings.measure))
      el.querySelector('[data-method]')!.textContent =
        settings === rotation ? 'Turns at the joints, in degrees' : 'Gap after aligning the bodies, in centimeters'
      squared = table(settings)
      coords = embedDistances(squared, coords).points
      map.setState(
        catalog,
        coords,
        clusterDistances(
          squared.map((r) => r.map(Math.sqrt)),
          CLUSTER_COUNT,
        ),
      )
      previous = settings
    }
    map.setPair(pair)
    const i = catalog.indexOf(pair[0])
    const row = squared[i]
    const j = row.reduce((best, v, k) => (k !== i && (best === i || v < row[best]) ? k : best), 0)
    const nearest = catalog[j]
    const btn = el.querySelector<HTMLButtonElement>('.yp-match button')!
    btn.textContent =
      'Closest to ' +
      pair[0].name +
      ' · ' +
      nearest.name +
      ' (' +
      formatDistance(Math.sqrt(row[j]), settings) +
      ')'
    btn.onclick = () => choose([pair[0], nearest])
    el.querySelector('.yp-match span')!.textContent =
      'Pair gap · ' + formatDistance(Math.sqrt(row[catalog.indexOf(pair[1])]), settings)
  }
  return { update, showRotation: () => update(pair, rotation), dispose: map.dispose }
}
