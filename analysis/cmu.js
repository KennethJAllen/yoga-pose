import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Quaternion } from 'three'
import { BVHLoader } from 'three/addons/loaders/BVHLoader.js'
import assert from 'node:assert/strict'

// CMU subject 144 only. Compare corresponding local rotations within this
// subject. These are not SMPL parameters and shouldn't be rendered as such.
const channels = [
  'Hips',
  'LHipJoint LeftUpLeg',
  'RHipJoint RightUpLeg',
  'LowerBack',
  'LeftLeg',
  'RightLeg',
  'Spine',
  'LeftFoot',
  'RightFoot',
  'Spine1',
  'LeftToeBase',
  'RightToeBase',
  'Neck Neck1',
  'LeftShoulder',
  'RightShoulder',
  'Head',
  'LeftArm',
  'RightArm',
  'LeftForeArm',
  'RightForeArm',
  'LeftHand',
  'RightHand',
]

export function recording(directory, id) {
  const loader = new BVHLoader()
  const { clip } = loader.parse(readFileSync(join(directory, '144_' + id + '.bvh'), 'utf8'))
  const track = (name) => clip.tracks.find((t) => t.name === name)
  const data = channels.map((chain) =>
    chain.split(' ').map((name) => track(name + '.quaternion').values),
  )
  const hips = track('Hips.position')
  assert(Math.abs(hips.times[1] - 1 / 120) < 1e-6)
  // The BVH conversion prepended a fabricated calibration frame.
  return Array.from({ length: hips.times.length - 1 }, (_, index) => {
    const frame = index + 1
    const q = data.map((chain) => {
      const rotation = new Quaternion()
      for (const values of chain) rotation.multiply(new Quaternion().fromArray(values, frame * 4))
      assert(Math.abs(rotation.length() - 1) < 1e-5)
      return rotation.normalize()
    })
    return { q, time: index / 120, height: hips.values[3 * frame + 1] }
  })
}

export function sample(frames, n) {
  return Array.from(
    { length: n },
    (_, i) => frames[Math.round(((frames.length - 1) * i) / (n - 1))],
  )
}
