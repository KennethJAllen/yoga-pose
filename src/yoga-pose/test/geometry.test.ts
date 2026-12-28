import { describe, expect, it } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import { catalog, poseByName } from '../data'
import { skeleton } from '../rig'
import {
  align,
  bodyLength,
  contributions,
  distance2,
  lengths,
  positionDistance2,
  quotientDistance2,
} from '../geometry'
import { embedDistances } from '../mds'
import { clusterDistances } from '../cluster'
import { recordings, journey } from '../recordings'

describe('yoga-pose catalog & rig', () => {
  it('defines 26 named poses with unit quaternions and consistent knee hinges', () => {
    expect(catalog).toHaveLength(26)
    expect(new Set(catalog.map((p) => p.name)).size).toBe(26)
    for (const { q } of catalog) {
      expect(q).toHaveLength(22)
      for (const rot of q) expect(rot.length()).toBeCloseTo(1, 6)
      // Authored knees bend strictly about local X
      expect(q[4].y).toBeCloseTo(0, 6)
      expect(q[4].z).toBeCloseTo(0, 6)
      expect(q[5].y).toBeCloseTo(0, 6)
      expect(q[5].z).toBeCloseTo(0, 6)
    }
    expect(lengths.every((l) => l > 0)).toBe(true)
    expect(bodyLength).toBeGreaterThan(4)
  })

  it('pins pelvis to origin in forward kinematics', () => {
    const { p } = skeleton(poseByName('Mountain').q)
    expect(p[0].length()).toBeCloseTo(0, 10)
  })
})

describe('metric-tree distances & Procrustes mod SO(3)', () => {
  it('is symmetric, sign-invariant, and invariant under arbitrary global 3D rotations', () => {
    const a = poseByName('Warrior II').q
    const b = poseByName('Tree').q
    const flippedB = b.map((q) => new Quaternion(-q.x, -q.y, -q.z, -q.w))
    expect(positionDistance2(b, flippedB)).toBeCloseTo(0, 10)
    expect(quotientDistance2(b, flippedB)).toBeCloseTo(0, 10)

    const spin = new Quaternion().setFromAxisAngle(new Vector3(1, 2, -1).normalize(), 2.1)
    const rotatedA = a.map((q) => q.clone())
    rotatedA[0].premultiply(spin)

    const self = align(a, rotatedA)
    expect(self.distance2).toBeCloseTo(0, 10)
    expect(self.angle).toBeCloseTo(2.1, 5)
    expect(positionDistance2(a, rotatedA)).toBeGreaterThan(0.2)

    const ab = align(a, b)
    const ba = align(b, a)
    expect(ab.distance2).toBeCloseTo(ba.distance2, 10)
    expect(ab.distance2).toBeCloseTo(quotientDistance2(a, b), 10)
    expect(ab.contributions.reduce((s, x) => s + x, 0)).toBeCloseTo(ab.distance2, 10)
    expect(ab.distance2).toBeLessThanOrEqual(positionDistance2(a, b) + 1e-10)
  })

  it('collapses rotated twins (Upward Staff / Downward Dog, Handstand / Upward Salute) into shared clusters', () => {
    const staff = poseByName('Upward Staff')
    const dog = poseByName('Downward Dog')
    const handstand = poseByName('Handstand')
    const salute = poseByName('Upward Salute')

    expect(Math.sqrt(positionDistance2(staff.q, dog.q))).toBeGreaterThan(1.0)
    expect(Math.sqrt(quotientDistance2(staff.q, dog.q))).toBeLessThan(0.08)
    expect(Math.sqrt(quotientDistance2(handstand.q, salute.q))).toBeLessThan(0.06)

    const d2 = catalog.map((a) => catalog.map((b) => quotientDistance2(a.q, b.q)))
    const d = d2.map((r) => r.map(Math.sqrt))
    const labels = clusterDistances(d, 4)

    expect(labels[catalog.indexOf(staff)]).toBe(labels[catalog.indexOf(dog)])
    expect(labels[catalog.indexOf(handstand)]).toBe(labels[catalog.indexOf(salute)])

    const { points, project } = embedDistances(d2)
    expect(points).toHaveLength(catalog.length)
    for (const [x, y] of points) {
      expect(Number.isFinite(x)).toBe(true)
      expect(Number.isFinite(y)).toBe(true)
    }
    // Landmark projection recovers anchors up to sign/orthogonal transform.
    const proj0 = project(d2[0])
    expect(Number.isFinite(proj0[0]) && Number.isFinite(proj0[1])).toBe(true)
  })
})

describe('recorded Sun Salutation flows', () => {
  it('folds Low plank back near Start under shape (mod SO(3)) and preserves speed invariance', () => {
    expect(recordings).toHaveLength(6)
    const { frames } = recordings[0]
    const start = frames[0]
    const plank = frames.find((f) => f.landmark === 'Low plank')!
    expect(plank).toBeDefined()

    const worldDist = Math.sqrt(distance2(start.q, plank.q, 'position'))
    const shapeDist = Math.sqrt(distance2(start.q, plank.q, 'shape'))
    expect(worldDist).toBeGreaterThan(0.55)
    expect(shapeDist).toBeLessThan(0.2)

    const worldTrip = journey(frames, 'position')
    const shapeTrip = journey(frames, 'shape')
    expect(shapeTrip.length).toBeGreaterThan(0)
    expect(shapeTrip.length).toBeLessThan(worldTrip.length)

    const faster = frames.map((f) => ({ ...f, time: f.time / 2 }))
    expect(journey(faster, 'shape')).toEqual(shapeTrip)

    const contrib = contributions(start.q, plank.q, 'shape')
    expect(contrib.reduce((s, x) => s + x, 0)).toBeCloseTo(shapeDist * shapeDist, 8)
  })
})
