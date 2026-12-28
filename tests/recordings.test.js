import test from 'node:test'
import assert from 'node:assert/strict'
import { recordings, journey } from '../src/recordings.js'
import { metrics, distance2 } from '../src/geometry.js'
import { canonical } from '../src/data.js'

test('six excerpts have measured timestamps, complete rotations, and interior landmarks', () => {
  assert.equal(recordings.length, 6)
  for (const { frames } of recordings) {
    assert.equal(frames[0].time, 0)
    assert.ok(frames.at(-1).time > 14)
    assert.equal(frames.filter((frame) => frame.landmark).length, 5)
    for (const [i, { time, q }] of frames.entries()) {
      if (i) assert.ok(frames[i - 1].time < time)
      assert.equal(q.length, 22)
      assert.ok(q.every((r) => Math.abs(r.lengthSq() - 1) < 1e-12))
    }
  }
})

test('a trip through pose space keeps the actual endpoint gap and ignores playback pace', () => {
  const { frames } = recordings[0]
  const faster = frames.map((f) => ({ ...f, time: f.time / 2 }))
  for (const metric of Object.keys(metrics)) {
    const { length, gap } = journey(frames, metric)
    assert.ok(gap > 0 && length > gap)
    assert.equal(gap, Math.sqrt(distance2(frames[0].q, frames.at(-1).q, undefined, metric)))
    assert.deepEqual(journey(faster, metric), { length, gap })
  }
  const { length, gap } = journey(frames, 'position')
  assert.equal(length.toFixed(2), '10.26')
  assert.equal((gap * 100).toFixed(1), '4.5')
})

test('the nearest named pose to Mountain depends on the measurement', () => {
  const mountain = canonical.find((p) => p.name === 'Mountain')
  for (const [metric, expected] of Object.entries({
    position: 'Tree',
    orientation: 'Knee Lift',
    bend: 'Staff',
  })) {
    const d = (p) => distance2(mountain.q, p.q, undefined, metric)
    assert.equal(
      canonical.filter((p) => p !== mountain).sort((a, b) => d(a) - d(b))[0].name,
      expected,
    )
  }
})
