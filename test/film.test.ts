import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  durationFrames,
  filmSpec,
  locate,
  newFilm,
  parseSrt,
  revise,
  styleSpec,
  blankStyle,
  rememberPattern,
  applyPattern,
  type Source,
} from '../src/film.ts'
import { Observer, roughCut } from '../src/analysis.ts'

const media: Source = {
  kind: 'video',
  frames: 240,
  audio: true,
  width: 1920,
  height: 1080,
  file: '相机.mp4',
  fingerprint: '0'.repeat(64),
}
const original = () => newFilm([media, { ...media, file: '演示.mp4' }])
test('切片精确到帧，跨切点的动效被裁到各段，本段字幕跟片走', () => {
  const m = original()
  m.clips[0].layers.push({ asset: 'fx.ring', from: 35, to: 55, x: 0.4, y: 0.6, scale: 0.5 })
  m.clips[0].caption = '这是第一段'
  const n = revise(m, 0, 'split', 48)
  assert.deepEqual(
    n.clips.map((c) => [c.in, c.out]),
    [
      [0, 48],
      [48, 240],
      [0, 240],
    ],
  )
  assert.deepEqual(
    n.clips.slice(0, 2).map((c) => c.layers.map((v) => [v.from, v.to])),
    [[[35, 48]], [[0, 7]]],
  )
  assert.equal(locate(n, 48).i, 1)
  assert.equal(durationFrames(n), 480)
  assert.equal(revise(n, 2, 'left').clips[2].caption, '这是第一段')
  assert.equal(m.clips.length, 2)
})
test('锁住的镜头不能被前面的删减挪动', () => {
  const m = original()
  m.clips[1].locked = true
  assert.throws(() => revise(m, 0, 'remove'), /锁定/)
  assert.throws(() => revise(m, 1, 'trim', 1, 33), /解锁/)
  assert.throws(() => revise(m, 0, 'split', 0))
})
test('新的风格复用相对时间，不夹带原始文案、文件和路径', () => {
  const m = original(),
    c = m.clips[0]
  c.layers.push({
    asset: 'title.marker',
    text: '只属于客户的文案',
    from: 60,
    to: 180,
    x: 0.2,
    y: 0.5,
    scale: 0.6,
  })
  const s = styleSpec.parse({ ...m.style, pattern: rememberPattern(c) })
  assert(!JSON.stringify(s).includes('客户'))
  assert.throws(() => styleSpec.parse({ ...s, file: media.file }))
  const next = revise(m, 1, 'trim', 0, 120).clips[1]
  applyPattern(next, s)
  assert.deepEqual(next.layers, [
    { asset: 'title.marker', from: 30, to: 90, x: 0.2, y: 0.5, scale: 0.6 },
  ])
})
test('SRT 保留原时间，空行和重叠处理明确', () => {
  const m = original()
  m.subtitles = parseSrt(
    '1\r\n00:00:01,000 --> 00:00:02,750\r\n多行\r\n合并\r\n\r\n2\n00:00:03,000 --> 00:00:04,000\n继续',
  )
  assert.equal(m.subtitles[0].to, 66)
  assert.deepEqual(revise(m, 0, 'right').subtitles, m.subtitles)
  m.subtitles[1].from = 65
  assert.throws(() => filmSpec.parse(m))
})
test('拒绝缺失、越界与非法文件引用', () => {
  const m = original()
  assert.throws(() => revise(m, 0, 'trim', 0, 241))
  assert.throws(() => newFilm([{ ...media, file: '../foo.mp4' }]))
  assert.throws(() => newFilm([{ ...media, kind: 'voice' }]))
  assert.throws(() => newFilm([media, media]))
  assert.throws(() => newFilm([media, { ...media, kind: 'voice', file: 'a.wav', frames: 390 }]))
  assert.throws(() => styleSpec.parse({ ...blankStyle(), transition: 'title.hit' }))
})
test('只把明显变化当作切点，静态画面不虚构节奏', () => {
  const a = new Observer()
  for (let n = 0; n < 12; n++) a.add(n / 6, new Uint8ClampedArray(12 * 12 * 4).fill(128), 12, 12)
  const first = a.finish(2, '16:9')
  assert.deepEqual(first.style.rhythm, [])
  assert.equal(first.band, null)
  for (let n = 12; n < 24; n++) a.add(n / 6, new Uint8ClampedArray(12 * 12 * 4).fill(217), 12, 12)
  assert.deepEqual(a.finish(4, '16:9').style.rhythm, [2, 2])
})
test('按镜头长度比例粗剪，目标帧数、顺序和入出点保持有效', () => {
  const m = original()
  m.style.rhythm = [0.7, 1.4, 2]
  for (const n of [2, 3, 12, 53, 110, 376, 478, 479, 480, 481]) {
    const r = roughCut(m, new Map(), n / 24)
    assert.equal(durationFrames(r), Math.min(480, n))
    const last = new Map<string, number>()
    for (const s of r.clips) {
      assert((last.get(s.source) ?? 0) <= s.in)
      last.set(s.source, s.out)
    }
  }
  m.clips[0].locked = true
  assert.throws(() => roughCut(m, new Map(), 1))
})

import { fromFilm } from '../src/film.ts'
import { spokenRanges } from '../src/analysis.ts'
test('已有工程提取镜头时长和手法，不带原片文件或台词', () => {
  const m = revise(original(), 0, 'split', 42)
  m.clips[0].layers.push({
    asset: 'caption.line',
    from: 1,
    to: 30,
    x: 0.5,
    y: 0.7,
    text: '私人台词',
    scale: 0.6,
  })
  const s = fromFilm(m)
  assert.deepEqual(s.rhythm, [1.75, 8.25, 10])
  assert.equal(s.pattern[0].asset, 'caption.line')
  assert(!JSON.stringify(s).includes('私人台词') && !JSON.stringify(s).includes('相机.mp4'))
})
test('去停顿保留短间隔和两侧气口', () => {
  const vol = new Float32Array(96).fill(0.4)
  vol.fill(0, 6, 11)
  vol.fill(0, 24, 72)
  assert.deepEqual(spokenRanges(vol), [
    { start: 0, end: 28 },
    { start: 68, end: 96 },
  ])
  assert.deepEqual(spokenRanges(new Float32Array(96)), [])
})
