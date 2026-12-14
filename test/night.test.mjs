import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clean, demo, draft, locate, total } from '../web/night/story.js'
import { soundEvents } from '../web/night/audio.js'
import { nightPage } from '../src/deliver.ts'

test('像素版只打包三个布景，旧项目中的其他场景不会被静默替换', async () => {
  const html = await nightPage()
  const plates = JSON.parse(html.match(/id="plates">([^<]+)<\/script>/)[1])
  assert.deepEqual(Object.keys(plates), ['city', 'studio', 'station'])
  const film = demo(0)
  assert.equal(total(film), 258)
  assert.deepEqual(clean(JSON.parse(JSON.stringify(film))), film)
  assert.throws(() => clean({ shots: [{ place: 'desk' }] }), /其他片场/)
  assert.throws(() => clean({ shots: [{ place: ['city'] }] }), /其他片场/)
  assert.throws(() => draft('故事 / '.repeat(10)), /九个/)
})
test('指定的地点、天气和屏幕文字可重复编排，切点位于后一镜的首帧', () => {
  const film = draft('22:20，下雪。楼外：关灯 / 工作室：电脑说「回家」 / 站台：明天见')
  assert.deepEqual(
    film.shots.map((s) => s.place),
    ['city', 'studio', 'station'],
  )
  assert.equal(film.weather, '雪')
  assert.equal(film.time, '22:20')
  assert.equal(film.shots[1].prop, '回家')
  assert.equal(locate(film, film.shots[0].frames - 1).i, 0)
  assert.equal(locate(film, film.shots[0].frames).i, 1)
  assert.deepEqual(film, draft(film.brief))
})
test('拟音跟随镜头顺序，关掉列车或音效会移除对应事件', () => {
  const film = demo(0)
  assert(soundEvents(film).some((e) => e.name === 'rail'))
  assert(!soundEvents({ ...film, train: '无列车' }).some((e) => e.name === 'rail'))
  assert.deepEqual(soundEvents({ ...film, audio: false }), [])
  film.shots.reverse()
  assert(soundEvents(film).find((e) => e.name === 'rail').sec > 7)
})
