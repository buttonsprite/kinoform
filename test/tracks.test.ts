import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blankStyle, newFilm, type Source, applyPattern } from '../src/film.ts'
import { projectTracks, styleFromTracks, tracksSpec } from '../src/tracks.ts'
import { RegionTracker } from '../src/regions.ts'
import { catalog } from '../src/library.ts'

const media: Source = {
  file: '私人录屏.mp4',
  frames: 120,
  width: 1280,
  height: 720,
  audio: true,
  kind: 'video',
  fingerprint: '0'.repeat(64),
}
const style = catalog().find((r) => r.bundle.project.id === 'punchline@1.1.0')!.bundle.style
if (style.layout !== 'variety') throw Error('缺少元素库')
const assets = style.assets

test('工程分轨保留并行动作、局部时间、声音和跨切点覆盖', () => {
  const m = newFilm([media, { ...media, file: '新素材.mp4' }])
  m.clips[0].caption = '台词 A'
  m.subtitles = [{ from: 36, to: 73, text: '真实字幕' }]
  m.clips[0].layers = [
    { asset: 'title.swap', from: 20, to: 60, text: '只留在这条片', x: 0.5, y: 0.25, scale: 0.8 },
    { asset: 'sticker.reaction', from: 24, to: 84, x: 0.8, y: 0.5, scale: 0.4 },
  ]
  m.clips[1].layers = [{ asset: 'fx.ring', from: 2, to: 21, x: 0.2, y: 0.4, scale: 0.8 }]
  m.clips[1].transition = 'cut.tear'
  const t = projectTracks(m, assets)
  assert.deepEqual([...new Set(t.events.map((e) => e.lane))].sort(), [
    'audio',
    'caption',
    'cut',
    'fx',
    'picture',
    'sticker',
    'title',
  ])
  assert.deepEqual(
    t.events.filter((e) => e.lane === 'caption').map((e) => [e.from, e.to]),
    [
      [0, 36],
      [36, 73],
      [73, 120],
    ],
  )
  assert.equal(t.events.find((e) => e.lane === 'fx')!.from, 122)
  const wipe = t.events.find((e) => e.lane === 'cut')!
  assert.equal((wipe.to! + wipe.from) / 2, 120)
  const active = t.events.filter((e) => e.from <= 45 && e.to! > 45).map((e) => e.lane)
  assert(active.includes('title') && active.includes('sticker') && active.includes('caption'))
  for (const e of t.events) if (['sticker', 'title'].includes(e.lane)) e.use = true
  t.events.find((e) => e.lane === 'sticker')!.rule = '同框可见即撤'
  const reusable = styleFromTracks(t)
  assert(!JSON.stringify(reusable).includes('私人'))
  assert(!JSON.stringify(reusable).includes('只留在'))
  assert.equal(reusable.notes, '同框可见即撤')
  const next = newFilm([{ ...media, frames: 160, file: '另一个项目.mp4' }]).clips[0]
  applyPattern(next, reusable)
  assert.deepEqual(
    next.layers.map((e) => [e.from, e.to]),
    [
      [0, 100],
      [10, 160],
    ],
  )
})
test('单点与未经核实的候选不会生成搭配', () => {
  const base = { format: 'edit-tracks/1', frames: 240, fps: 24, style: blankStyle() }
  const event = {
    lane: 'title',
    from: 13,
    to: null,
    label: '单点',
    origin: 'observation',
    asset: 'title.swap',
  }
  const t = tracksSpec.parse({ ...base, events: [event] })
  assert.equal(styleFromTracks(t).pattern.length, 0)
  for (const edit of [
    { use: true, origin: 'review' },
    { use: true, origin: 'estimate', to: 33 },
    { to: 270 },
    { to: 12 },
    { lane: 'sticker' },
  ])
    assert.throws(() => tracksSpec.parse({ ...base, events: [{ ...event, ...edit }] }))
})
test('平坦的画面不捏造字幕，硬切不冒充转场', () => {
  const r = new RegionTracker()
  for (let f = 0; f < 48; f += 4)
    r.add(f, new Uint8ClampedArray(128 * 72 * 4).fill(f < 24 ? 20 : 230), 128, 72)
  const t = r.result(blankStyle(), 48, [1], false, [0, 0, 0, 0, 0, 0, 200, 0, 0, 0, 0, 0])
  assert.deepEqual(
    t.events.map((e) => e.lane),
    ['picture', 'picture'],
  )
})
test('画面下方持续出现的字带被放在字幕候选轨', () => {
  const detector = new RegionTracker()
  for (let i = 0; i < 12; i++) {
    const pixels = new Uint8ClampedArray(128 * 72 * 4)
    if (i >= 3 && i < 9)
      for (let y = 56; y < 62; y++)
        for (let x = 32; x < 96; x += 3) pixels.fill(250, 4 * (y * 128 + x), 4 * (y * 128 + x + 1))
    detector.add(i * 4, pixels, 128, 72)
  }
  const track = detector.result(blankStyle(), 48, [], false, Array(12).fill(0))
  const sub = track.events.find((e) => e.lane === 'caption')!
  assert.deepEqual([sub.from, sub.to, sub.origin, sub.use], [12, 36, 'estimate', false])
})
