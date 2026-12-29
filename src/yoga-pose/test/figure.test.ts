import { describe, expect, it } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import { catalog, poseByName } from '../data'
import { bestYaw, buildFigure, extent, floorOf, makeCamera, moveFigure } from '../figure'
import { buildPose } from '../rig'

describe('flat figure', () => {
  it('gives every pose a finite, human-sized silhouette', () => {
    for (const { name, q } of catalog) {
      const camera = makeCamera(bestYaw(q), 0.16)
      const b = extent(buildFigure(q), camera.right, camera.up)
      for (const size of [b.x1 - b.x0, b.y1 - b.y0]) {
        expect(size, name).toBeGreaterThan(0.2)
        expect(size, name).toBeLessThan(2.4)
      }
    }
  })

  it('builds an orthonormal camera', () => {
    const { right, up, toward } = makeCamera(-1.1, 0.3)
    expect(right.dot(up)).toBeCloseTo(0)
    expect(right.clone().cross(up).distanceTo(toward)).toBeCloseTo(0)
  })

  it('faces frontal poses and views folding poses from the side', () => {
    expect(Math.abs(bestYaw(poseByName('Star').q))).toBeLessThan(0.6)
    expect(Math.abs(bestYaw(poseByName('Downward Dog').q))).toBeGreaterThan(1)
  })

  it('shows which way the palms face by the side the thumbs are on', () => {
    // Arms wide, front of the body toward +Z: thumbs lead with the palms down and trail with them up.
    const thumbSide = (palm: 1 | -1) => {
      const hand = { palm: [0, palm, 0] } as const
      const { parts } = buildFigure(buildPose({ arms: [[[1, 0, 0]], [[-1, 0, 0]]], hands: [hand, hand] }))
      const hands = parts.flatMap(({ blobs }) => blobs).filter(({ c }) => Math.abs(c.x) > 0.8)
      const z = hands.map(({ c }) => c.z)
      return Math.max(...z) + Math.min(...z)
    }
    expect(thumbSide(-1)).toBeGreaterThan(0.03)
    expect(thumbSide(1)).toBeLessThan(-0.03)
  })

  it('moves rigidly', () => {
    const fig = buildFigure(poseByName('Mountain').q)
    const up = new Vector3(0, 1, 0)
    const { y0, y1 } = extent(fig, up, up)
    const flip = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI)
    moveFigure(fig, new Vector3(0, 2, 0), flip, new Vector3())
    expect(floorOf(fig)).toBeCloseTo(2 - y1)
    expect(extent(fig, up, up).y1).toBeCloseTo(2 - y0)
  })
})
