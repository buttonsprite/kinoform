import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  applyPattern,
  bindClip,
  filmSpec,
  fromFilm,
  newFilm,
  revise,
  styleSpec,
  type Source,
} from '../src/film.ts'
import { anchors, bind, evaluate, events, formSpec, sceneSpec } from '../src/scene.ts'
import { projectTracks, styleFromTracks, tracksSpec, addMatch } from '../src/tracks.ts'
import { template } from '../src/match.ts'

const form = formSpec.parse({
  enter: 0,
  land: 0.5,
  takeover: 0.7,
  finish: 'paper',
  path: [{ t: 0.5, x: 0.05, y: 0.05, turn: 0.5 }],
})
const params = {
  image: 'private.png',
  target: [
    { at: 0, x: 0.8, y: 0.7, width: 0.15 },
    { at: 100, x: 0.4, y: 0.3, width: 0.2, angle: 0.4 },
  ],
  form,
}
function setup() {
  const bg: Source = {
    file: 'test.mp4',
    frames: 240,
    width: 1280,
    height: 720,
    audio: false,
    fingerprint: 'a'.repeat(64),
    kind: 'video',
  }
  const m = newFilm([bg, { ...bg, file: params.image, kind: 'image' }])
  m.clips.pop()
  const c = m.clips[0]
  c.in = 10
  c.out = 111
  bindClip(c, params, m.style)
  c.layers.push({
    from: 50,
    to: 80,
    asset: 'fx.glint',
    cue: 'land',
    follow: 'target',
    x: 0.72,
    y: 0.15,
    scale: 0.6,
  })
  return filmSpec.parse(m)
}
test('按源片帧插值，交接前后跟随同一个移动目标', () => {
  const s = bind(10, 101, params)
  assert.deepEqual(events(s), { enter: 10, land: 60, takeover: 80 })
  assert.equal(evaluate(s, 10).alpha, 1)
  assert.equal(evaluate(s, 80).alpha, 0)
  assert(evaluate(s, 35).subject.angle > 0.5)
  const trace = anchors(s)
  assert.equal(trace.frames.length, 101)
  for (const p of trace.frames.slice(50))
    for (const k of ['x', 'y', 'angle', 'width'] as const)
      assert(Math.abs(p.subject[k] - p.target[k]) < 1e-6)
})
test('分割和裁剪仍按原位置采样，交接时刻在整片中只出现一次', () => {
  const m = setup()
  const split = revise(m, 0, 'split', 69)
  const cut = revise(split, 0, 'trim', 20, 69)
  const t = projectTracks(cut, [])
  assert.deepEqual(
    t.events.filter((e) => e.label === '主体落地').map((e) => e.from),
    [40],
  )
  const second = cut.clips[1]
  assert.equal(second.layers[0].from, 0)
  assert.equal(
    evaluate(second.scene!, second.in).target.x,
    evaluate(m.clips[0].scene!, 69).target.x,
  )
})
test('换片复用路径和触发条件，缺少对象时保留原有动效', () => {
  const m = setup()
  const style = fromFilm(m)
  assert(!JSON.stringify(style).includes('private.png'))
  assert(!JSON.stringify(style).includes('0.72'))
  const n = setup().clips[0]
  n.in = 0
  n.out = 201
  delete n.scene
  n.layers = []
  assert.equal(applyPattern(n, style), 0)
  bindClip(n, { image: 'new.png', target: [{ at: 0, x: 0.21, y: 0.19, width: 0.11 }] }, style, true)
  assert.equal(n.layers[0].from, 100)
  assert.equal(n.layers[0].follow, 'target')
  assert.equal(sceneSpec.parse(n.scene).target[0].x, 0.21)
  const tracks = projectTracks(m, [])
  assert.equal(styleFromTracks(tracks).scene, undefined)
  assert.equal(styleFromTracks(tracks).pattern.length, 0)
  for (const v of tracks.events) if (v.form || v.asset) v.use = true
  const saved = styleFromTracks(tracks)
  assert.deepEqual(saved.scene, form)
  assert.equal(saved.pattern[0].cue, 'land')
})
test('引用轨迹必须显式核实，工程拒绝错误事件、出界素材和可执行字段', () => {
  const t = projectTracks(setup(), [])
  const candidate = addMatch(
    t,
    [
      { x: 0.2, y: 0.2, width: 0.55, angle: 0, at: 0 },
      ...[20, 23, 26, 30].map((at) => ({ x: 0.7, y: 0.7, width: 0.1, angle: 0, at })),
    ],
    1,
  )
  const e = candidate.events.find((v) => v.origin === 'estimate')!
  assert(e.form)
  e.use = true
  assert.throws(() => tracksSpec.parse(candidate))
  assert.throws(() => styleSpec.parse({ ...t.style, scene: { script: 'x' } }))
  assert.throws(() =>
    formSpec.parse({
      path: [
        { t: 0.4, x: 0, y: 0 },
        { t: 0.1, x: 0, y: 0 },
      ],
    }),
  )
  const s = bind(0, 101, params)
  assert.throws(() => sceneSpec.parse({ ...s, image: '../hidden.png' }))
  assert.throws(() => sceneSpec.parse({ ...s, frames: 5 }))
  const m = setup()
  m.clips[0].layers[0].from = 0
  assert.throws(() => filmSpec.parse(m))
})
test('没有纹理的图片不进行自动归位', () => {
  assert.throws(() =>
    template({ width: 24, height: 24, data: new Uint8ClampedArray(24 * 24 * 4).fill(215) }),
  )
})
test('矩形目标按原始宽高比定位，重复目标拒绝猜测', () => {
  const width = 192,
    height = 112
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  const image = new Uint8ClampedArray(90 * 90 * 4)
  const rgb = (x: number, y: number) => [x < 0.5 ? 63 : 165, y < 0.5 ? 209 : 25, 30, 255]
  for (let y = 0; y < 90; y++)
    for (let x = 0; x < 90; x++) image.set(rgb(x / 90, y / 90), 4 * (y * 90 + x))
  const add = (at: number) => {
    for (let y = 0; y < 24; y++)
      for (let x = 0; x < 48; x++) data.set(rgb(x / 48, y / 24), 4 * ((y + 32) * width + x + at))
  }
  const find = template({ width: 90, height: 90, data: image }, 0.5)
  add(18)
  const hit = find({ width, height, data }, 0)
  assert(hit && Math.abs(hit.key.x * width - 42) < 4 && Math.abs(hit.key.y * height - 44) < 4)
  add(112)
  assert.equal(find({ width, height, data }, 0), null)
})
