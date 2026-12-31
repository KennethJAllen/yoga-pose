import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { defaults, distance2 as measure2, type Alignment } from '../geometry'
import { HANDS } from '../choreography'
import { poseByName, sanskrit } from '../data'
import { flows, type FlowFrame as Frame } from '../flows'
import { skeleton } from '../rig'
const distance2 = (a: Frame['q'], b: Frame['q'], alignment: Alignment) =>
  measure2(a, b, { ...defaults, alignment })

it('names every flow uniquely, with a movement caption and a cover on its path', () => {
  expect(new Set(flows.map((f) => f.name)).size).toBe(flows.length)
  for (const { name, cover, caption, frames } of flows) {
    expect(
      frames.some((f) => f.landmark === cover),
      name,
    ).toBe(true)
    expect(caption, name).toBeTruthy()
  }
})

it('calls out a breath for every step, and a Sanskrit name for every pose on the path', () => {
  for (const { name, cues, frames } of flows) {
    expect(cues[0].time, name).toBe(0)
    for (const { pose, breath } of cues) expect(pose && breath, name).toBeTruthy()
    for (const { landmark } of frames) if (landmark) expect(sanskrit(landmark), landmark).toBeTruthy()
  }
})

const place = ({ q, root }: Frame) => {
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

const between = (a: Frame, b: Frame, metric: Alignment) => Math.sqrt(distance2(a.q, b.q, metric))

describe('planted hands', () => {
  // From the first lunge to the last pose on the hands, leaving out each Warrior between.
  it.each([
    ['Sun Salutation A', [[9.1, 20.4]]],
    [
      'Sun Salutation B',
      [
        [9.2, 18.1],
        [23.5, 32.4],
        [37.8, 49.1],
      ],
    ],
  ])('stay still in %s', (name, spans) => {
    for (const frame of flows.find((f) => f.name === name)!.frames) {
      if (!spans.some(([start, end]) => frame.time >= start && frame.time <= end)) continue
      const { p } = place(frame)
      for (const [j, side] of [
        [20, 1],
        [21, -1],
      ]) {
        const hand = new Vector3(side * HANDS[0], HANDS[1], HANDS[2])
        expect(p[j].distanceTo(hand), `hand at ${frame.time}`).toBeLessThan(0.003)
      }
    }
  })
})

/** Distance travelled through pose space, however fast the flow is performed. */
function pathLength(frames: readonly Frame[], metric: Alignment): number {
  let length = 0
  for (let i = 1; i < frames.length; i++) {
    length += Math.sqrt(distance2(frames[i - 1].q, frames[i].q, metric))
  }
  return length
}

describe('Sun Salutation A', () => {
  const { frames } = flows[0]

  it('returns to the same poses it passed on the way down', () => {
    for (const name of ['Mountain', 'Upward Salute', 'Forward Fold', 'Half Lift']) {
      const [first, second] = frames.filter((f) => f.landmark === name)
      expect(distance2(first.q, second.q, 'position'), name).toBeCloseTo(0, 6)
    }
  })

  it('folds Low Plank back near Mountain modulo SO(3), and travels less', () => {
    const plank = frames.find((f) => f.landmark === 'Low Plank')!
    const gap = (metric: Alignment) => Math.sqrt(distance2(frames[0].q, plank.q, metric))
    expect(gap('position')).toBeCloseTo(0.65, 2)
    expect(gap('shape')).toBeCloseTo(0.17, 2)
    expect(pathLength(frames, 'position')).toBeCloseTo(7.78, 1)
    expect(pathLength(frames, 'shape')).toBeCloseTo(5.17, 1)
  })
})

describe('Sun Salutation B', () => {
  const { frames } = flows[1]
  const at = (name: string) => frames.find((f) => f.landmark === name)!
  const [right, left] = [at('Warrior I, right'), at('Warrior I, left')]

  it('passes through the Chair and Warrior I of the pose map', () => {
    expect(Math.sqrt(distance2(at('Chair').q, poseByName('Chair').q, 'position'))).toBeLessThan(0.05)
    expect(Math.sqrt(distance2(left.q, poseByName('Warrior I').q, 'position'))).toBeLessThan(0.08)
  })

  it('stands in Warrior I with the front knee over the ankle and the back leg straight', () => {
    for (const [frame, front, rear] of [
      [left, 0, 1],
      [right, 1, 0],
    ] as const) {
      const { p } = place(frame)
      expect(Math.abs(p[4 + front].z - p[7 + front].z)).toBeLessThan(0.05)
      const [thigh, shin] = [p[4 + rear].clone().sub(p[1 + rear]), p[7 + rear].clone().sub(p[4 + rear])]
      expect(thigh.angleTo(shin)).toBeLessThan(0.15)
    }
  })

  it('brings Chair to Downward Dog modulo SO(3), but keeps the mirrored Warriors apart', () => {
    expect(between(at('Chair'), at('Downward Dog'), 'position')).toBeCloseTo(0.91, 2)
    expect(between(at('Chair'), at('Downward Dog'), 'shape')).toBeCloseTo(0.15, 2)
    expect(between(right, left, 'position')).toBeCloseTo(0.53, 2)
    expect(between(right, left, 'shape')).toBeCloseTo(0.24, 2)
  })
})
