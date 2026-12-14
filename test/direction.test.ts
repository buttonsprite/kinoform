import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newFilm, fromFilm, revise, durationFrames, styleSpec, type Source } from '../src/film.ts'
import { canStage, stage, preset, soundCue } from '../src/stage.ts'
import { roles, modes, recipes } from '../src/direction.ts'
import { projectTracks } from '../src/tracks.ts'
const shots: Source[] = roles.map((role) => ({
  file: role + '.jpg',
  audio: false,
  frames: 96,
  width: 832,
  height: 468,
  kind: 'image',
  fingerprint: '5'.repeat(64),
}))
test('四套剪法各自生成叙事顺序、时长、声音和轨道，风格不携带台词和素材', () => {
  const film = newFilm(shots)
  for (const [i, name] of modes.entries()) {
    const m = stage(film, preset(name), true)
    assert.equal(durationFrames(m), [156, 204, 252, 120][i])
    assert.deepEqual(
      m.clips.map((c) => c.beat?.role),
      recipes[name].story.order,
    )
    m.clips[0].beat!.text = '私有台词'
    const tracks = projectTracks(m, [])
    assert(tracks.events.some((e) => e.lane === 'audio'))
    assert(tracks.events.some((e) => e.lane === 'title' && e.label === '私有台词'))
    const pure = fromFilm(m)
    assert(!/私有台词|\.jpg/.test(JSON.stringify(pure)))
    assert.deepEqual(styleSpec.parse(pure).direction, m.style.direction)
    pure.direction!.audio.gain = 0
    assert(!stage(film, pure).clips.some((c) => soundCue(pure, c)))
  }
})
test('显式重排保护口播、字幕、叠层和锁定镜头，普通应用不移动片段', () => {
  const f = newFilm(shots)
  f.clips[1].locked = true
  assert.throws(() => stage(f, preset('case'), true))
  f.clips[1].locked = false
  f.subtitles = [{ text: '一句话', from: 0, to: 10 }]
  assert(!canStage(f))
  assert.deepEqual(
    stage(f, preset('case')).clips.map((c) => c.source),
    shots.map((s) => s.file),
  )
  assert.equal(f.clips[0].beat, undefined)
})
test('切点两侧连续取同一个拟音和动画，不重复入场', () => {
  const f = stage(newFilm(shots), preset('comedy'), true)
  const mark = soundCue(f.style, f.clips[0])!
  const split = revise(f, 0, 'split', mark.hit + 2)
  const [a, b] = split.clips
  assert.equal(soundCue(f.style, a)!.to, mark.hit + 2)
  assert.equal(soundCue(f.style, b)!.hit, -2)
  assert.equal(b.beat!.span, f.clips[0].out)
  assert(!canStage(split))
})
test('风格验证拒绝重复角色、超界拟音和未知操作', () => {
  const s = preset('rush')
  const d = s.direction!
  assert.throws(() =>
    styleSpec.parse({
      ...s,
      direction: { ...d, story: { ...d.story, order: Array(4).fill('clue') } },
    }),
  )
  assert.throws(() =>
    styleSpec.parse({ ...s, direction: { ...d, audio: { ...d.audio, gain: 5 } } }),
  )
  assert.throws(() => styleSpec.parse({ ...s, direction: { ...d, script: 'unknown' } }))
})
