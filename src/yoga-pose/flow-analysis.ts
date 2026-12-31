import { articulation2, relationships, regions, type BodyRegion } from './geometry'
import type { FlowFrame } from './flows'

export type Shares = Record<BodyRegion, number>

export interface Movement {
  /** Raw joint contributions to the squared step starting at this sample. */
  jointSquares: number[]
  shares: Shares
  dominant: BodyRegion | null
  explanation: string
}

export interface FlowAnalysis {
  fromStart: number[]
  traveled: number[]
  movement: Movement[]
}

function describe(groups: Map<string, number>) {
  const [[first, share], [second]] = [...groups].sort((a, b) => b[1] - a[1])
  if (share >= 0.5) return 'Most of the change is at the ' + first + '.'
  return 'The ' + first + ' and ' + second + ' are changing together.'
}

const cache = new WeakMap<readonly FlowFrame[], FlowAnalysis>()

/** The color window is centered on the outgoing step. A hold takes precedence
 * over any nonzero neighbors. Neither smoothing nor projection affects distance. */
export function analyzeFlow(frames: readonly FlowFrame[]): FlowAnalysis {
  const cached = cache.get(frames)
  if (cached) return cached
  const traveled = [0]
  const fromStart = frames.map((f) => Math.sqrt(articulation2(frames[0].q, f.q)))
  const raw = frames.map((frame, i) => {
    const squares: number[] = []
    const next = frames[i + 1]
    const step = Math.sqrt(articulation2(frame.q, next?.q ?? frame.q, squares))
    if (next) traveled.push(traveled[i] + step)
    return { squares, still: step < 1e-8 }
  })

  let pose = ''
  const movement = raw.map(({ squares: jointSquares, still }, i): Movement => {
    pose = frames[i].landmark ?? pose
    const shares: Shares = { Arms: 0, Legs: 0, Torso: 0, Head: 0 }
    if (still)
      return {
        jointSquares,
        shares,
        dominant: null,
        explanation: pose ? 'Holding ' + pose + '.' : 'Holding still.',
      }

    const weighted = relationships.map((_, j) => {
      let sum = 0
      for (let k = Math.max(0, i - 4); k <= Math.min(raw.length - 1, i + 4); k++) sum += raw[k].squares[j]
      return sum
    })
    const total = weighted.reduce((a, b) => a + b, 0)
    const groups = new Map<string, number>()
    relationships.forEach(({ region, group }, j) => {
      const share = weighted[j] / total
      shares[region] += share
      groups.set(group, (groups.get(group) ?? 0) + share)
    })
    const dominant = regions.reduce((a, b) => (shares[b] > shares[a] ? b : a))
    return { jointSquares, shares, dominant, explanation: describe(groups) }
  })
  const result = { fromStart, traveled, movement }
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
