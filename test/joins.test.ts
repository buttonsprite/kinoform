import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Source, newFilm, revise, fromFilm, filmSpec } from '../src/film.ts'
import { joins, joinPlan, joinSound, cutNames } from '../src/joins.ts'
import { preset, stage } from '../src/stage.ts'
import { projectTracks } from '../src/tracks.ts'
import { roles } from '../src/direction.ts'
const sources: Source[] = roles.map((name) => ({
  kind: 'video',
  file: name + '.mp4',
  width: 1280,
  height: 720,
  frames: 180,
  audio: false,
  fingerprint: '1'.repeat(64),
}))
test('三处切点各有独立画面与拟音，第一镜无转场', () => {
  for (const mode of ['case', 'chapter'] as const) {
    const f = stage(newFilm(sources), preset(mode), true)
    const track = projectTracks(f, [])
    const set = mode === 'case' ? joins.slice(0, 3) : joins.slice(3)
    assert.equal(joinPlan(f, 0), undefined)
    assert.deepEqual(
      track.events.filter((e) => e.lane === 'cut').map((e) => e.label),
      set.map((k) => cutNames[k]),
    )
    assert.equal(
      track.events.filter((e) => e.lane === 'audio' && e.label.startsWith('转场')).length,
      3,
    )
    f.style.direction!.audio.gain = 0
    assert.equal(joinSound(f, 1), undefined)
    assert.equal(joinPlan(f, 1)?.kind, set[0])
    f.style.direction!.motion.amount = 0
    assert.equal(joinPlan(f, 1), undefined)
  }
})
test('镜头可覆盖转场和时长，切开后保持相位，不把跟踪坐标带入风格', () => {
  const f = stage(newFilm(sources), preset('case'), true),
    b = f.clips[1].beat!
  b.cut = 'flip'
  b.frames = 20
  b.path = [
    [0, 0.3, 0.1],
    [10, 0.4, 0.6],
  ]
  const split = revise(f, 1, 'split', 6)
  assert.equal(joinPlan(split, 2)?.kind, 'flip')
  assert.equal(joinPlan(split, 2)?.start, -6)
  assert.equal(joinPlan(split, 2)?.frames, 20)
  assert(!JSON.stringify(fromFilm(f)).includes('"path"'))
  b.cut = 'straight'
  assert.equal(joinPlan(f, 1), undefined)
  b.frames = 31
  assert.throws(() => filmSpec.parse(f))
  b.frames = 12
  b.path.reverse()
  assert.throws(() => filmSpec.parse(f))
})
