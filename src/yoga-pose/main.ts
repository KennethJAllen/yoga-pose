import './yoga-pose.css'
import { createFlowsView } from './flows-view'
import type { FlowMetric } from './geometry'
import { createPosesView } from './poses-view'

const TABS = ['poses', 'flows'] as const
type Tab = (typeof TABS)[number]

const ABOUT: Record<FlowMetric, string> = {
  position: 'Poses are compared as performed on the mat, with gravity pointing down.',
  shape: 'The whole body may turn freely in 3D (modulo SO(3)), so only its shape counts.',
}

const TEMPLATE = `
<div class="yp-mode-bar">
  <div class="yp-segmented" role="group" aria-label="How poses are compared">
    <button type="button" data-metric="position">With gravity</button>
    <button type="button" data-metric="shape">Ignore whole-body rotation</button>
  </div>
  <p class="yp-quiet" aria-live="polite"></p>
</div>

<div class="yp-tabs" role="tablist" aria-label="Explorer views">
  <button type="button" class="yp-tab" role="tab" id="yp-tab-poses" aria-controls="yp-panel-poses">Pose Space</button>
  <button type="button" class="yp-tab" role="tab" id="yp-tab-flows" aria-controls="yp-panel-flows">Flows</button>
</div>

<div id="yp-panel-poses" role="tabpanel" aria-labelledby="yp-tab-poses"></div>
<div id="yp-panel-flows" role="tabpanel" aria-labelledby="yp-tab-flows"></div>
`

export function mount(root: HTMLElement): () => void {
  root.classList.add('yp-root')
  root.innerHTML = TEMPLATE
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!

  const modes = [...root.querySelectorAll<HTMLButtonElement>('.yp-segmented button')]
  const poses = createPosesView(q('#yp-panel-poses'))
  const flows = createFlowsView(q('#yp-panel-flows'))

  let metric: FlowMetric | null = null
  function setMetric(next: FlowMetric) {
    if (next === metric) return
    metric = next
    for (const b of modes) b.setAttribute('aria-pressed', String(b.dataset.metric === metric))
    q('.yp-mode-bar p').textContent = ABOUT[metric]
    poses.setMetric(metric)
    flows.setMetric(metric)
  }

  function setTab(tab: Tab) {
    for (const name of TABS) {
      const button = q(`#yp-tab-${name}`)
      button.setAttribute('aria-selected', String(name === tab))
      button.tabIndex = name === tab ? 0 : -1
      q(`#yp-panel-${name}`).hidden = name !== tab
    }
    flows.setActive(tab === 'flows')
  }

  for (const b of modes) b.addEventListener('click', () => setMetric(b.dataset.metric as FlowMetric))
  TABS.forEach((name, i) => {
    const button = q(`#yp-tab-${name}`)
    button.addEventListener('click', () => setTab(name))
    button.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      const other = TABS[1 - i]
      setTab(other)
      q(`#yp-tab-${other}`).focus()
    })
  })

  setMetric('position')
  setTab('poses')

  return () => {
    poses.dispose()
    flows.dispose()
    root.replaceChildren()
  }
}
