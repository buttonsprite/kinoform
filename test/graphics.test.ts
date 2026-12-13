import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assemble, cutSpec, dependencies } from '../src/cut.ts'
import { newFilm, blankStyle, filmSpec, revise, fromFilm, type Source } from '../src/film.ts'
import { applyRoutine, routineSpec } from '../src/graphics.ts'
import { textTracks } from '../src/recognize.ts'
import { projectTracks, styleFromTracks, tracksSpec } from '../src/tracks.ts'
const photo: Source = {
  file: 'base.png',
  width: 480,
  height: 360,
  frames: 96,
  fingerprint: 'b'.repeat(64),
  kind: 'image',
  audio: false,
}
const sounds: Source[] = ['x.wav', 'y.wav'].map((file) => ({
  ...photo,
  file,
  kind: 'voice',
  audio: true,
  frames: 70,
  width: 0,
  height: 0,
}))
const routine = routineSpec.parse({
  component: 'reveal@1',
  zoom: true,
  steps: [
    { role: 'focus', start: 0.05, end: 0.97, motion: 'draw' },
    { role: 'reaction', start: 0.25, end: 0.9, motion: 'slide' },
    { role: 'punch', start: 0.5, end: 1, motion: 'stamp' },
  ],
})
const roles = {
  focus: { x: 0.2, y: 0.5, w: 0.2, h: 0.08 },
  reaction: { image: 'only-here.png', x: 0.7, y: 0.2, w: 0.19, h: 0.19 },
  punch: { x: 0.5, y: 0.35, w: 0.4, h: 0.14, text: 'local message' },
}
test('分句按输入顺序铺设，延长末尾图片，裁剪后保留声音源入点', () => {
  const f = newFilm([photo, ...sounds])
  assert.equal(f.clips[0].out, 140)
  assert.deepEqual(
    f.clips[0].takes?.map((v) => [v.from, v.to]),
    [
      [0, 70],
      [70, 140],
    ],
  )
  const s = revise(f, 0, 'split', 94)
  assert.equal(s.clips[1].takes?.[0].start, 24)
  assert.equal(s.clips[1].takes?.[0].to, 46)
  assert.equal(s.clips[1].takes?.[0].file, 'y.wav')
  assert.throws(() => newFilm([{ ...photo, kind: 'video' }, ...sounds]))
})
test('局部字幕、动作组合和分段声音从剪法直接生成可移植工程', () => {
  const cut = cutSpec.parse({
    format: 'kino-cut/1',
    name: 'local',
    style: { ...blankStyle(), routine },
    clips: [
      { source: photo.file, out: 12 },
      {
        source: photo.file,
        out: 80,
        roles,
        cues: [{ from: 12, to: 34, text: 'local words' }],
        takes: [{ from: 0, to: 45, file: 'x.wav' }],
      },
    ],
  })
  assert.deepEqual(dependencies(cut), ['base.png', 'only-here.png', 'x.wav'])
  const f = assemble(cut, [photo, { ...photo, file: 'only-here.png' }, ...sounds])
  assert.equal(f.subtitles[0].from, 24)
  const snapshot = fromFilm(f)
  assert(!JSON.stringify(snapshot).includes('local'))
  assert(!JSON.stringify(snapshot).includes('only-here'))
  assert.equal(applyRoutine(snapshot.routine!, {}, 100).length, 0)
  const next = applyRoutine(snapshot.routine!, { ...roles, reaction: undefined }, 112)
  assert.deepEqual(
    next.map((v) => v.from),
    [6, 56],
  )
  assert(next[0].zoom)
  const split = revise(f, 1, 'split', 42)
  const rest = split.clips[2]
  assert.equal(rest.graphics![1].offset, 22)
  assert.equal(rest.graphics![1].duration, 52)
  const study = projectTracks(f, [])
  assert(study.events.some((e) => e.role === 'reaction' && e.from === 32))
  for (const e of study.events) if (e.role) e.use = true
  const learned = styleFromTracks(study)
  assert.equal(learned.routine?.steps[2].start, 0.5)
  assert.throws(() => filmSpec.parse({ ...f, sources: [photo] }))
})
test('文字只记录可见时刻，人脸跨切点或遮挡不猜身份', () => {
  const original = tracksSpec.parse({
    format: 'edit-tracks/1',
    fps: 24,
    frames: 60,
    style: blankStyle(),
    events: [{ lane: 'picture', origin: 'estimate', label: 'new', from: 24, to: 60 }],
  })
  const box = { x: 0.84, y: 0.21, w: 0.12, h: 0.14, text: '', score: 0.93 }
  const t = textTracks(
    original,
    [0, 6, 12, 18, 24, 30, 36, 42, 48].map((frame) => ({
      frame,
      boxes: frame === 12 ? [{ ...box, text: 'candidate' }] : [],
      faces: frame === 36 ? [] : [box],
    })),
    6,
  )
  assert.deepEqual(
    t.events.filter((e) => e.motion === '人脸位置').map((e) => [e.from, e.to]),
    [
      [0, 24],
      [24, 36],
      [42, 54],
    ],
  )
  const word = t.events.find((e) => e.label === 'candidate')!
  assert.equal(word.to, null)
  word.use = true
  assert.throws(() => styleFromTracks(t))
})
test('未知图层、输入穿越、倒序动作与错误时长拒绝导入', () => {
  const cut = { format: 'kino-cut/1', name: 'local', clips: [{ source: 'poster.png', out: 20 }] }
  for (const value of [
    { image: '../secret.png', kind: 'image', from: 0, to: 1 },
    { kind: 'script', from: 0, to: 1 },
    { kind: 'text', from: 4, to: 2, text: 'bad' },
  ])
    assert.throws(() =>
      dependencies(cutSpec.parse({ ...cut, clips: [{ ...cut.clips[0], graphics: [value] }] })),
    )
  assert.throws(() => routineSpec.parse({ ...routine, steps: routine.steps.slice().reverse() }))
})

test('合并同一位置的低分辨率角标，不把普通双人画面当小窗', () => {
  const original = tracksSpec.parse({
    format: 'edit-tracks/1',
    fps: 24,
    frames: 60,
    style: blankStyle(),
    events: [{ lane: 'picture', origin: 'estimate', from: 30, to: 60, label: 'cut' }],
  })
  const box = { x: 0.9, y: 0.1, w: 0.14, h: 0.05, text: '', score: 0.5 }
  const t = textTracks(
    original,
    Array.from({ length: 10 }, (_, i) => ({
      frame: i * 6,
      boxes: [{ ...box, text: 'label ' + i }],
      faces: [
        { ...box, x: 0.44, y: 0.45, w: i < 5 ? 0.23 : 0.1 },
        { ...box, x: 0.78, y: 0.52, w: 0.1 },
      ],
    })),
    6,
  )
  assert.equal(t.events.filter((e) => e.motion === '固定角标').length, 1)
  assert.deepEqual(
    t.events.filter((e) => e.lane === 'sticker').map((e) => [e.from, e.to]),
    [[0, 30]],
  )
})
