import {
  distance2,
  orientationDistance2,
  metric2,
  positionDistance2,
  quotientDistance2,
  type ComparisonSettings,
} from './geometry'
import type { PoseRotations } from './rig'

type Sample = { q: PoseRotations }

// Rows are samples, columns are landmarks. Keep the three independent terms
// so changing the relative scale only requires recombining scalar distances.
export function distanceTable(rows: readonly Sample[], columns: readonly Sample[]) {
  const tabulate = (fn: (a: PoseRotations, b: PoseRotations) => number) =>
    rows.map((a) => columns.map((b) => (a.q === b.q ? 0 : fn(a.q, b.q))))
  let mat: number[][], shape: number[][], orientation: number[][]
  return (settings: ComparisonSettings) => {
    if (settings.measure !== 'position') orientation ??= tabulate(orientationDistance2)
    if (settings.measure === 'rotation') return orientation
    const x =
      settings.alignment === 'shape'
        ? (shape ??= tabulate(quotientDistance2))
        : (mat ??= tabulate(positionDistance2))
    if (settings.measure === 'position') return x
    return x.map((r, i) => r.map((v, j) => metric2(v, orientation[i][j], settings)))
  }
}

export const degrees = (rad: number) => Math.round((rad * 180) / Math.PI) + '°'
export function formatDistance(value: number, { measure }: ComparisonSettings) {
  if (measure === 'position') return Math.round(value * 100) + ' cm'
  return degrees(value) + (measure === 'combined' ? ' equiv.' : '')
}

// General endpoint and length calculations for comparisons with the angular flow.
export function pathMeasurements(frames: readonly Sample[], metric: ComparisonSettings) {
  const fromStart = frames.map((f) => Math.sqrt(distance2(frames[0].q, f.q, metric)))
  let length = 0
  const traveled = frames.map((f, i) => {
    if (i) length += Math.sqrt(distance2(frames[i - 1].q, f.q, metric))
    return length
  })
  return { fromStart, traveled }
}
