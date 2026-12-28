import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { distance2, type FlowMetric } from '../geometry'
import { HANDS } from '../choreography'
import { flowByName, flows, journey, type Flow } from '../flows'
import { skeleton } from '../rig'

const choreographed = flows.filter((f) => f.frames[0].root)
const gap = ({ frames }: Flow, a: string, b: string, metric: FlowMetric) => {
  const at = (name: string) =>
    name === 'Start' ? frames[0] : frames.find((f) => f.landmark === name)!
  return Math.sqrt(distance2(at(a).q, at(b).q, metric))
}

describe('every flow', () => {
  it('has a unique name, a caption for each geometry, and a cover on its path', () => {
    expect(new Set(flows.map((f) => f.name)).size).toBe(flows.length)
    for (const { name, cover, caption, frames } of flows) {
      expect(frames.some((f) => f.landmark === cover), name).toBe(true)
      expect(caption.position && caption.shape, name).toBeTruthy()
    }
  })
})

describe.each(choreographed)('$name, choreographed', ({ frames }) => {
  const placed = frames.map((f) => {
    const { p, world } = skeleton(f.q)
    return { time: f.time, world, p: p.map((v) => v.clone().add(f.root!)) }
  })

  it('never pushes hands or feet through the mat', () => {
    for (const { time, p, world } of placed) {
      for (const j of [20, 21]) expect(p[j].y, `hand at ${time}`).toBeGreaterThan(0.015)
      for (const j of [7, 8]) {
        const toe = new Vector3(0, -0.06, 0.168).applyQuaternion(world[j]).add(p[j])
        expect(toe.y, `toe at ${time}`).toBeGreaterThan(0.01)
      }
    }
  })

  it('moves smoothly and closes its loop', () => {
    const speed = frames.slice(1).map((f, i) => Math.sqrt(distance2(f.q, frames[i].q, 'position')) * 30)
    expect(Math.max(...speed)).toBeLessThan(1.2)
    expect(Math.max(...speed.slice(1).map((s, i) => Math.abs(s - speed[i])))).toBeLessThan(0.15)
    expect(journey(frames, 'position').gap).toBeCloseTo(0, 6)
  })
})

describe('planted hands', () => {
  it.each([
    ['Sun Salutation', 5, 18],
    ['Vinyasa', 0, 9.7],
  ])('stay still throughout %s', (name, start, end) => {
    for (const { time, q, root } of flowByName(name).frames) {
      if (time < start || time > end) continue
      const { p } = skeleton(q)
      for (const [j, side] of [[20, 1], [21, -1]]) {
        const hand = new Vector3(side * HANDS[0], HANDS[1], HANDS[2])
        expect(p[j].add(root!).distanceTo(hand), `hand at ${time}`).toBeLessThan(0.003)
      }
    }
  })

  it('reach the shins in Half lift', () => {
    const frame = flowByName('Half Salutation').frames.find((f) => f.landmark === 'Half lift')!
    const { p } = skeleton(frame.q)
    const [knee, ankle, wrist] = [p[4], p[7], p[20]]
    expect(wrist.y).toBeLessThan(knee.y + 0.03)
    expect(wrist.y).toBeGreaterThan(ankle.y)
    expect(Math.abs(wrist.z - knee.z)).toBeLessThan(0.15)
  })
})

describe('Sun Salutation modulo SO(3)', () => {
  it.each(['Sun Salutation', 'Sun Salutation, recorded'])('folds Low plank back near Start: %s', (name) => {
    const flow = flowByName(name)
    expect(gap(flow, 'Start', 'Low plank', 'position')).toBeGreaterThan(0.55)
    expect(gap(flow, 'Start', 'Low plank', 'shape')).toBeLessThan(0.2)
  })

  it('has a path length that ignores speed and shrinks when rotation is free', () => {
    const { frames } = flowByName('Sun Salutation, recorded')
    const trip = journey(frames, 'shape')
    expect(trip.length).toBeGreaterThan(0)
    expect(trip.length).toBeLessThan(journey(frames, 'position').length)
    expect(journey(frames.map((f) => ({ ...f, time: f.time / 2 })), 'shape')).toEqual(trip)
  })
})
