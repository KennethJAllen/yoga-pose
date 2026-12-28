import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { distance2, type FlowMetric } from '../geometry'
import { HANDS } from '../choreography'
import { flows, pathLength } from '../flows'
import { skeleton } from '../rig'

it('names every flow uniquely, with a caption for each geometry and a cover on its path', () => {
  expect(new Set(flows.map((f) => f.name)).size).toBe(flows.length)
  for (const { name, cover, caption, frames } of flows) {
    expect(frames.some((f) => f.landmark === cover), name).toBe(true)
    expect(caption.position && caption.shape, name).toBeTruthy()
  }
})

const place = ({ q, root }: (typeof flows)[number]['frames'][number]) => {
  const { p, world } = skeleton(q)
  return { world, p: p.map((v) => v.clone().add(root)) }
}

describe.each(flows)('$name', ({ frames }) => {
  it('never pushes hands or feet through the mat', () => {
    for (const frame of frames) {
      const { p, world } = place(frame)
      for (const j of [20, 21]) expect(p[j].y, `hand at ${frame.time}`).toBeGreaterThan(0.015)
      for (const j of [7, 8]) {
        const toe = new Vector3(0, -0.06, 0.168).applyQuaternion(world[j]).add(p[j])
        expect(toe.y, `toe at ${frame.time}`).toBeGreaterThan(0.01)
      }
    }
  })

  it('moves smoothly and closes its loop', () => {
    const speed = frames.slice(1).map((f, i) => Math.sqrt(distance2(f.q, frames[i].q, 'position')) * 30)
    expect(Math.max(...speed)).toBeLessThan(1.2)
    expect(Math.max(...speed.slice(1).map((s, i) => Math.abs(s - speed[i])))).toBeLessThan(0.15)
    expect(distance2(frames[0].q, frames[frames.length - 1].q, 'position')).toBeCloseTo(0, 10)
  })
})

describe('Sun Salutation A', () => {
  const { frames } = flows[0]

  it('keeps planted hands still', () => {
    for (const frame of frames) {
      if (frame.time < 5 || frame.time > 18) continue
      const { p } = place(frame)
      for (const [j, side] of [[20, 1], [21, -1]]) {
        const hand = new Vector3(side * HANDS[0], HANDS[1], HANDS[2])
        expect(p[j].distanceTo(hand), `hand at ${frame.time}`).toBeLessThan(0.003)
      }
    }
  })

  it('returns to the same Fold and Reach it passed on the way down', () => {
    for (const name of ['Fold', 'Reach']) {
      const [first, second] = frames.filter((f) => f.landmark === name)
      expect(distance2(first.q, second.q, 'position'), name).toBeCloseTo(0, 6)
    }
  })

  it('folds Low plank back near Start modulo SO(3), and travels less', () => {
    const plank = frames.find((f) => f.landmark === 'Low plank')!
    const gap = (metric: FlowMetric) => Math.sqrt(distance2(frames[0].q, plank.q, metric))
    expect(gap('position')).toBeCloseTo(0.65, 2)
    expect(gap('shape')).toBeCloseTo(0.17, 2)
    expect(pathLength(frames, 'position')).toBeCloseTo(7.31, 1)
    expect(pathLength(frames, 'shape')).toBeCloseTo(4.65, 1)
  })
})
