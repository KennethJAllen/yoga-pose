import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { distance2 } from '../geometry'
import { idealFlow } from '../ideal'
import { journey } from '../recordings'
import { skeleton } from '../rig'

const { frames } = idealFlow
const placed = frames.map((f) => {
  const { p, world } = skeleton(f.q)
  return { time: f.time, world, p: p.map((v) => v.clone().add(f.root!)) }
})
const at = (name: string) => frames.find((f) => f.landmark === name)!
const gap = (name: string, metric: 'position' | 'shape') =>
  Math.sqrt(distance2(frames[0].q, at(name).q, metric))

describe('idealized Sun Salutation', () => {
  it('keeps planted hands still and never pushes the feet through the mat', () => {
    for (const { time, p, world } of placed) {
      if (time > 5 && time < 18) {
        expect(p[20].distanceTo(new Vector3(0.2, 0.024, 0.3)), `left hand at ${time}`).toBeLessThan(0.003)
        expect(p[21].distanceTo(new Vector3(-0.2, 0.024, 0.3)), `right hand at ${time}`).toBeLessThan(0.003)
      }
      for (const j of [7, 8]) {
        const toe = new Vector3(0, -0.06, 0.168).applyQuaternion(world[j]).add(p[j])
        expect(toe.y, `toe at ${time}`).toBeGreaterThan(0.01)
      }
    }
  })

  it('moves smoothly', () => {
    const speed = frames.slice(1).map((f, i) => Math.sqrt(distance2(f.q, frames[i].q, 'position')) * 30)
    expect(Math.max(...speed)).toBeLessThan(1.2)
    expect(Math.max(...speed.slice(1).map((s, i) => Math.abs(s - speed[i])))).toBeLessThan(0.15)
  })

  it('closes its loop, and folds Low plank back toward Start modulo SO(3)', () => {
    expect(journey(frames, 'position').gap).toBeCloseTo(0, 6)
    expect(gap('Low plank', 'position')).toBeGreaterThan(0.55)
    expect(gap('Low plank', 'shape')).toBeLessThan(0.2)
  })
})
