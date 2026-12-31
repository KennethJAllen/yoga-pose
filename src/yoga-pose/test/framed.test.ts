import { describe, expect, it } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import { warriorPose, warriorSegments } from '../body-view'
import { bodyTree, framedPose } from '../rig'
import {
  angle,
  comparePoses,
  orientationDistance2,
  defaults,
  distance2,
  segmentErrors,
  type ComparisonSettings,
} from '../geometry'
import { catalog, poseByName } from '../data'
import { distanceTable, pathMeasurements } from '../distances'
import { flows } from '../flows'

const q = (name: string) => poseByName(name).q
const salute = q('Upward Salute')
const aligned = { ...defaults, alignment: 'shape' } as const
const rotation = { ...defaults, measure: 'rotation' } as const
const combined = { ...aligned, measure: 'combined' } as const

describe('the framed tree', () => {
  it('shares endpoints and preserves reference lengths and directions', () => {
    const pose = framedPose(q('Triangle'))
    expect(bodyTree.edges.length).toBe(bodyTree.vertices.length - 1)
    expect(pose.p.length).toBe(bodyTree.vertices.length)
    for (const { edge, start, end, frame } of pose.segments) {
      expect(start).toBe(pose.p[edge.from])
      expect(end).toBe(pose.p[edge.to])
      const expected = edge.direction.clone().applyQuaternion(frame).multiplyScalar(edge.length)
      expect(end.clone().sub(start).distanceTo(expected)).toBeLessThan(1e-12)
    }
  })
  it('allows jumps at joints and distinguishes an axial half turn from no turn', () => {
    const start = q('Star')
    const twist = start.map((r) => r.clone())
    twist[20].multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI))
    const r = comparePoses(start, twist)
    expect(r.position).toBeCloseTo(0, 12)
    expect(r.orientation).toBeCloseTo(Math.PI * Math.sqrt(0.155 / bodyTree.length), 10)
    expect(r.edges.filter((e) => e.turn > 1e-6).map((e) => e.edge.from)).toEqual([20])
    expect(orientationDistance2(start, twist)).toBeCloseTo(r.orientation ** 2, 12)
  })
  it('moves every selectable Warrior segment and preserves the stance', () => {
    const start = warriorPose(0)
    const end = warriorPose(1)
    expect(comparePoses(start, q('Warrior II')).position).toBeCloseTo(0, 10)
    expect(comparePoses(end, q('Reverse Warrior')).position).toBeCloseTo(0, 10)
    for (const t of [0.5, 1]) {
      const { edges } = comparePoses(start, warriorPose(t))
      const find = (to: number) => edges.find((e) => e.edge.to === to)!
      for (const [to] of warriorSegments) {
        expect(find(to).turn).toBeGreaterThan(0.1)
        expect(find(to).position2).toBeGreaterThan(0)
      }
      expect(find(4).position2).toBeCloseTo(0, 12)
      expect(find(18).turn).toBeCloseTo(find(20).turn, 10)
      expect(find(18).position2 / find(18).edge.length).toBeLessThan(find(20).position2 / find(20).edge.length)
    }
  })
  it('is independent of rigid subdivision for both continuous integrals', () => {
    const a = new Vector3(3, 1, 0),
      b = new Vector3(-1, 1, 4),
      m = a.clone().lerp(b, 0.3)
    const whole = segmentErrors(1, a, b, 1.5)
    const first = segmentErrors(0.3, a, m, 1.5),
      second = segmentErrors(0.7, m, b, 1.5)
    expect(first.position2 + second.position2).toBeCloseTo(whole.position2, 12)
    expect(first.orientation2 + second.orientation2).toBeCloseTo(whole.orientation2, 12)
  })
  it('agrees with the principal angle and handles quaternion signs', () => {
    for (const { q: pose } of catalog)
      pose.forEach((r, i) => {
        const s = salute[i]
        expect(angle(r, s)).toBeCloseTo(r.angleTo(s), 6)
        expect(angle(r, new Quaternion(-s.x, -s.y, -s.z, -s.w))).toBeCloseTo(angle(r, s), 12)
      })
  })
})

describe('measurements', () => {
  it('reproduces the change of neighbors', () => {
    const warrior = q('Warrior I')
    const nearest = (settings: ComparisonSettings) =>
      catalog
        .filter((p) => p.q !== warrior)
        .sort((a, b) => distance2(warrior, a.q, settings) - distance2(warrior, b.q, settings))[0].name
    expect(nearest(aligned)).toBe('Chair')
    expect(nearest(rotation)).toBe('Upward Salute')
  })
  it('keeps the orientation field distance and the aligned combined distance under global rotation', () => {
    const pose = q('Locust'),
      turned = pose.map((r) => r.clone())
    turned[0].premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 2))
    const r = comparePoses(salute, pose, combined),
      other = comparePoses(salute, turned, combined)
    expect(r.combined).toBeCloseTo(other.combined, 10)
    expect(r.orientation).toBeCloseTo(other.orientation, 10)
    expect(comparePoses(pose, turned, combined).orientation).toBeCloseTo(0, 10)
    expect(comparePoses(pose, turned).orientation).toBeCloseTo(0, 10)
  })
  it('matches edge sums to the Gauss integral and preserves the optimal alignment at every scale', () => {
    for (const p of catalog) {
      for (const scale of [0.05, 0.3, 1]) {
        const settings = { ...combined, scale }
        const r = comparePoses(salute, p.q, settings)
        expect(r.edges.reduce((s, e) => s + e.position2, 0)).toBeCloseTo(r.position ** 2, 10)
        expect(r.orientation ** 2).toBeCloseTo(orientationDistance2(salute, p.q), 12)
        expect(r.combined ** 2).toBeCloseTo(r.alignment.distance2 / scale ** 2 + r.orientation ** 2, 10)
        expect(r.combined ** 2).toBeCloseTo(distance2(salute, p.q, settings), 9)
      }
    }
  })
  const table = distanceTable(catalog, catalog)
  it.each([defaults, aligned, rotation, combined, { ...combined, alignment: 'position' as const }])(
    '$alignment / $measure obeys the triangle inequality and matches the map',
    (settings) => {
      const matrix = table(settings).map((row) => row.map(Math.sqrt))
      for (const [i, row] of matrix.entries()) {
        expect(row[i]).toBe(0)
        for (const [j, d] of row.entries()) {
          expect(d).toBeCloseTo(matrix[j][i], 9)
          expect(d * d).toBeCloseTo(distance2(catalog[i].q, catalog[j].q, settings), 9)
          expect(row.every((v, k) => v + matrix[k][j] >= d - 1e-9)).toBe(true)
        }
      }
    },
  )
  it.each(flows)('$name closes while accumulating positive angular and combined lengths', (flow) => {
    for (const settings of [rotation, combined]) {
      const { fromStart, traveled } = pathMeasurements(flow.frames, settings)
      expect(fromStart.at(-1)).toBeCloseTo(0, 6)
      expect(traveled.at(-1)).toBeGreaterThan(0)
      expect(traveled.every((v, i) => !i || v >= traveled[i - 1])).toBe(true)
    }
  })
})
