import './yoga-pose.css'
import { createBodyView } from './body-view'
import { createFlowsView } from './flows-view'
import { poseByName } from './data'
import type { Alignment } from './geometry'
import { createMapView, createPosesView, initialPair, type Pair } from './poses-view'

export function mount(root: HTMLElement) {
  // Preserve the build-time typeset article for cleanup and a later remount.
  const original = root.cloneNode(true)
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)!
  const disposeBody = createBodyView(find('.yp-body'))
  let pair = initialPair
  let alignment: Alignment = 'position'
  let atlas: ReturnType<typeof createMapView> | undefined
  let flow: ReturnType<typeof createFlowsView> | undefined
  const comparison = createPosesView(find('[data-poses]'), choose, (value) => {
    alignment = value
    comparison.update(pair, alignment)
  })
  function choose(next: Pair) {
    pair = next
    comparison.update(pair, alignment)
    atlas?.update(pair)
  }
  find('[data-example]').onclick = () => {
    alignment = 'shape'
    choose([poseByName('Upward Salute'), poseByName('Handstand')])
    atlas?.showRotation()
  }
  choose(pair)
  const mapEl = find('[data-map]'),
    flowEl = find('[data-flow]')
  const observer = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.target === mapEl && e.isIntersecting) {
        atlas = createMapView(mapEl, choose)
        atlas.update(pair)
        observer.unobserve(mapEl)
      }
      if (e.target === flowEl) {
        if (!flow && e.isIntersecting) {
          flow = createFlowsView(flowEl)
        }
        flow?.setActive(e.isIntersecting)
      }
    }
  })
  observer.observe(mapEl)
  observer.observe(flowEl)
  return () => {
    observer.disconnect()
    disposeBody()
    atlas?.dispose()
    comparison.dispose()
    flow?.dispose()
    root.replaceChildren(...original.childNodes)
  }
}
