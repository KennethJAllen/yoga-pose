import { expect, it, describe } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import { analyzeFlow, createNarrator } from '../flow-analysis'
import { markerColor, movementTones, palette } from '../flow-colors'
import { flows, type FlowFrame } from '../flows'
import { articulation2, regions, relationships } from '../geometry'
import { names } from '../rig'
import { buildFigure } from '../figure'

function frame(joint: number, radians: number, i = 0): FlowFrame {
  const q = names.map(() => new Quaternion())
  q[joint].setFromAxisAngle(new Vector3(1, 0, 0), radians)
  return { q, root: new Vector3(), time: i / 30 }
}

const base = frame(0, 0)
function isolated(index: number) {
  return analyzeFlow([base, frame(index, 0.5, 1)]).movement[0]
}

it.each([
  [16, 'Arms', 'shoulders'],
  [1, 'Legs', 'hips'],
  [3, 'Torso', 'torso'],
  [15, 'Head', 'head'],
] as const)('isolates a turn at joint %i', (index, region, group) => {
  const step = isolated(index)
  expect(step.dominant).toBe(region)
  expect(step.shares[region]).toBeCloseTo(1, 12)
  expect(step.explanation).toContain(group)
  expect(movementTones(step, step, 0)[region].near.toLowerCase()).toBe(palette[region].toLowerCase())
  expect(markerColor(step.dominant)).toBe(palette[region])
})

it('gives every visible body part a region and interpolates its color', () => {
  const arms = isolated(16),
    legs = isolated(1)
  const parts = buildFigure(base.q).parts
  expect(new Set(parts.map((p) => p.region))).toEqual(new Set(regions))
  const mid = movementTones(arms, legs, 0.5)
  expect(mid.Arms.near).not.toBe(mid.Head.near)
  expect(mid.Legs.near).not.toBe(mid.Head.near)
  expect(mid.Arms.near).not.toBe(movementTones(arms, arms, 0).Arms.near)
})

it('keeps rigid turns neutral even adjacent to internal motion', () => {
  const { movement, fromStart, traveled } = analyzeFlow([base, frame(0, 1, 1), frame(1, 1, 2)])
  expect(movement[0].dominant).toBeNull()
  expect(fromStart[1]).toBeCloseTo(0, 12)
  expect(traveled[1]).toBeCloseTo(0, 12)
  expect(movement[1].dominant).toBe('Legs')
  const colors = movementTones(movement[0], movement[1], 0.8)
  expect(colors.Arms.near).toBe(colors.Legs.near)
})

it('uses the four samples on each side and weights squared steps before normalization', () => {
  const frames = Array.from({ length: 12 }, (_, i) => {
    const f = frame(16, i < 1 ? 0 : i < 2 ? 1 : i < 7 ? 1.2 : i < 11 ? 1.3 : 2.3, i)
    if (i >= 6) f.q[1].setFromAxisAngle(new Vector3(1, 0, 0), 0.1)
    return f
  })
  const step = analyzeFlow(frames).movement[5]
  // Ignore the large turns at steps 0 and 10. Steps 1 and 6 turn the shoulder and step 5 turns the hip.
  expect(step.shares.Arms).toBeCloseTo(5 / 6, 10)
  expect(step.shares.Legs).toBeCloseTo(1 / 6, 10)
  expect(step.jointSquares.reduce((a, b) => a + b, 0)).toBeCloseTo(0.1 ** 2 / 14, 10)
})

it('filters brief ranking changes during playback and responds immediately to scrubbing and holds', () => {
  const say = createNarrator()
  const arm = isolated(16),
    hip = isolated(1),
    still = isolated(0)
  expect(say(arm, 0, true)).toContain('shoulders')
  expect(say(hip, 0.1, true)).toContain('shoulders')
  expect(say(hip, 0.36, true)).toContain('hips')
  expect(say(arm, 0.4, false)).toContain('shoulders')
  expect(say(still, 0.45, true)).toContain('Holding')
  expect(say(hip, 0.46, true)).toContain('hips')
})

describe.each(flows)('$name angular playback', (flow) => {
  it('partitions angular steps and closes at the correct traveled distance', () => {
    const { frames } = flow
    const result = analyzeFlow(frames)
    expect(analyzeFlow(frames)).toBe(result)
    expect(result.movement).toHaveLength(frames.length)
    let maxError = 0
    for (const [i, m] of result.movement.entries()) {
      const next = frames[i + 1] ?? frames[i]
      const expected = articulation2(frames[i].q, next.q)
      const raw = { Arms: 0, Legs: 0, Torso: 0, Head: 0 }
      relationships.forEach(({ region }, j) => (raw[region] += m.jointSquares[j]))
      const sum = (values: typeof raw) => Object.values(values).reduce((a, b) => a + b, 0)
      maxError = Math.max(maxError, Math.abs(sum(raw) - expected), Math.abs(sum(m.shares) - (m.dominant ? 1 : 0)))
      if (m.dominant) expect(m.shares[m.dominant]).toEqual(Math.max(...Object.values(m.shares)))
      else expect(expected).toBeLessThan(1e-16)
    }
    expect(maxError).toBeLessThan(1e-12)
    expect(result.fromStart.at(-1)).toBeCloseTo(0, 10)
    expect((result.traveled.at(-1)! * 180) / Math.PI).toBeCloseTo(flow === flows[0] ? 1020.69 : 2084.88, 1)
  })
  it('keeps the final Downward Dog hold still, including its boundaries', () => {
    const start = flow.frames.map((f) => f.landmark).lastIndexOf('Downward Dog')
    const { movement, traveled } = analyzeFlow(flow.frames)
    expect(
      movement
        .slice(start, start + 90)
        .every((m) => m.explanation === 'Holding Downward Dog.' && m.dominant === null),
    ).toBe(true)
    expect(traveled[start + 90]).toBeCloseTo(traveled[start], 8)
    expect(movement[start + 90].dominant).not.toBeNull()
  })
})
