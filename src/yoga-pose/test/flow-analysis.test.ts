import { expect, it, describe } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import { analyzeFlow, createNarrator } from '../flow-analysis'
import { movementTones, palette } from '../flow-colors'
import { flows, type FlowFrame } from '../flows'
import { orientationDistance2, regions, regionOf, lengths, bodyLength } from '../geometry'
import { bodyTree, names } from '../rig'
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
  [16, 'Arms'],
  [1, 'Legs'],
  [15, 'Head'],
] as const)('isolates a turn at joint %i', (index, region) => {
  const step = isolated(index)
  expect(step.dominant).toBe(region)
  expect(step.shares[region]).toBeCloseTo(1, 12)
  expect(step.explanation).toContain(region.toLowerCase())
  expect(movementTones(step, step, 0)[region].near.toLowerCase()).toBe(palette[region].toLowerCase())
})

it('propagates a spine turn along every affected branch', () => {
  const step = isolated(3)
  const total = lengths[3] + lengths[6] + lengths[9] + lengths.slice(12).reduce((a, b) => a + b, 0)
  expect(step.shares.Legs).toBe(0)
  expect(step.shares.Torso).toBeCloseTo((lengths[3] + lengths[6] + lengths[9]) / total, 12)
  expect(step.shares.Head).toBeCloseTo((lengths[12] + lengths[15]) / total, 12)
  expect(step.shares.Arms).toBeGreaterThan(0)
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
  const { movement } = analyzeFlow([base, frame(0, 1, 1), frame(1, 1, 2)])
  expect(movement[0].dominant).toBeNull()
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
  const arm = lengths[16] + lengths[18] + lengths[20]
  const leg = lengths[1] + lengths[4] + lengths[7] + lengths[10]
  expect(step.shares.Arms).toBeCloseTo((5 * arm) / (5 * arm + leg), 10)
  expect(step.shares.Legs).toBeCloseTo(leg / (5 * arm + leg), 10)
  expect(step.edgeSquares.reduce((a, b) => a + b, 0)).toBeCloseTo((0.1 ** 2 * leg) / bodyLength, 10)
})

it('filters brief ranking changes during playback and responds immediately to scrubbing and holds', () => {
  const say = createNarrator()
  const arm = isolated(16),
    hip = isolated(1),
    still = isolated(0)
  expect(say(arm, 0, true)).toContain('arms')
  expect(say(hip, 0.1, true)).toContain('arms')
  expect(say(hip, 0.36, true)).toContain('legs')
  expect(say(arm, 0.4, false)).toContain('arms')
  expect(say(still, 0.45, true)).toContain('Holding')
  expect(say(hip, 0.46, true)).toContain('legs')
})

describe.each(flows)('$name angular playback', (flow) => {
  it('partitions the orientation integral over the four regions', () => {
    const { frames } = flow
    const result = analyzeFlow(frames)
    expect(analyzeFlow(frames)).toBe(result)
    expect(result.movement).toHaveLength(frames.length)
    let maxError = 0
    for (const [i, m] of result.movement.entries()) {
      const next = frames[i + 1] ?? frames[i]
      const expected = orientationDistance2(frames[i].q, next.q)
      const raw = { Arms: 0, Legs: 0, Torso: 0, Head: 0 }
      bodyTree.edges.forEach((edge, j) => (raw[regionOf(edge)] += m.edgeSquares[j]))
      const sum = (values: typeof raw) => Object.values(values).reduce((a, b) => a + b, 0)
      maxError = Math.max(maxError, Math.abs(sum(raw) - expected), Math.abs(sum(m.shares) - (m.dominant ? 1 : 0)))
      if (m.dominant) expect(m.shares[m.dominant]).toEqual(Math.max(...Object.values(m.shares)))
      else expect(expected).toBeLessThan(1e-16)
    }
    expect(maxError).toBeLessThan(1e-12)
  })
  it('keeps the final Downward Dog hold still, including its boundaries', () => {
    const start = flow.frames.map((f) => f.landmark).lastIndexOf('Downward Dog')
    const { movement } = analyzeFlow(flow.frames)
    expect(
      movement
        .slice(start, start + 90)
        .every((m) => m.explanation === 'Holding Downward Dog.' && m.dominant === null),
    ).toBe(true)
    expect(movement[start + 90].dominant).not.toBeNull()
  })
})
