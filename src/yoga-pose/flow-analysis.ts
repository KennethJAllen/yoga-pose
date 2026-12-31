import { orientationDistance2, regionOf, regions, type BodyRegion } from './geometry'
import { bodyTree } from './rig'
import type { FlowFrame } from './flows'

export type Shares = Record<BodyRegion, number>

export interface Movement {
  /** Length-weighted segment contributions to the squared step starting at this sample. */
  edgeSquares: number[]
  shares: Shares
  dominant: BodyRegion | null
  explanation: string
}

export interface FlowAnalysis {
  movement: Movement[]
}

function describe(region: BodyRegion) {
  const verb = region === 'Arms' || region === 'Legs' ? 'account' : 'accounts'
  return 'The ' + region.toLowerCase() + ' ' + verb + ' for the largest share of the turn.'
}

const cache = new WeakMap<readonly FlowFrame[], FlowAnalysis>()

/** The color window is centered on the outgoing step. A hold takes precedence
 * over any nonzero neighbors. Neither smoothing nor projection affects distance. */
export function analyzeFlow(frames: readonly FlowFrame[]): FlowAnalysis {
  const cached = cache.get(frames)
  if (cached) return cached
  const raw = frames.map((frame, i) => {
    const squares: number[] = []
    const next = frames[i + 1]
    const step = Math.sqrt(orientationDistance2(frame.q, next?.q ?? frame.q, squares))
    return { squares, still: step < 1e-8 }
  })

  let pose = ''
  const movement = raw.map(({ squares: edgeSquares, still }, i): Movement => {
    pose = frames[i].landmark ?? pose
    const shares: Shares = { Arms: 0, Legs: 0, Torso: 0, Head: 0 }
    if (still)
      return {
        edgeSquares,
        shares,
        dominant: null,
        explanation: pose ? 'Holding ' + pose + '.' : 'Holding still.',
      }

    let total = 0
    bodyTree.edges.forEach((edge, j) => {
      let sum = 0
      for (let k = Math.max(0, i - 4); k <= Math.min(raw.length - 1, i + 4); k++) sum += raw[k].squares[j]
      shares[regionOf(edge)] += sum
      total += sum
    })
    for (const region of regions) shares[region] /= total
    const dominant = regions.reduce((a, b) => (shares[b] > shares[a] ? b : a))
    return { edgeSquares, shares, dominant, explanation: describe(dominant) }
  })
  const result = { movement }
  cache.set(frames, result)
  return result
}

// Seek, pause and hold changes are immediate. During playback ignore brief
// changes of rank that would make the explanation flicker.
export function createNarrator() {
  let shown = '',
    pending = '',
    since = 0
  let wasStill = true
  return (move: Movement, time: number, playing: boolean) => {
    const now = move.explanation
    if (now !== pending) {
      pending = now
      since = time
    }
    if (!playing || !move.dominant || wasStill || time - since >= 0.25) shown = now
    wasStill = !move.dominant
    return shown
  }
}
