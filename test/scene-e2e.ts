import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { filmCLI } from '../src/film-cli.ts'
import { filmSpec } from '../src/film.ts'
import { tracksSpec } from '../src/tracks.ts'
import { events } from '../src/scene.ts'

const temp = mkdtempSync(join(tmpdir(), 'kinoform-scene-'))
const file = (s: string) => join(temp, s)
const read = (s: string) => JSON.parse(readFileSync(file(s), 'utf8'))
const write = (s: string, v: unknown) => writeFileSync(file(s), JSON.stringify(v))
const ff = (...args: string[]) =>
  execFileSync('ffmpeg', ['-loglevel', 'error', '-nostdin', ...args], { cwd: temp })
const cli = (op: string, ...args: string[]) =>
  filmCLI([op, ...args.map((v) => (v.includes('.') ? file(v) : v))])
async function input(id: string, size: string, source: string, point: string, side: number) {
  ff(
    '-f',
    'lavfi',
    '-i',
    source + '=size=144x144:rate=24:duration=1',
    '-frames:v',
    '1',
    id + '.png',
  )
  ff(
    '-f',
    'lavfi',
    '-i',
    'color=color=0x152434:size=' + size + ':rate=24:duration=3',
    '-loop',
    '1',
    '-i',
    id + '.png',
    '-filter_complex',
    '[1:v]scale=' + side + ':' + side + '[chip];[0:v][chip]overlay=' + point,
    '-t',
    '3',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    id + '.mp4',
  )
  await cli('init', id + '.json', id + '.mp4')
}
try {
  await input('wide', '640x360', 'testsrc2', 'x=420+20*sin(t*1.8):y=120+20*cos(t*1.8)', 96)
  const browser = await chromium.launch({
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
    executablePath: process.env.CHROME_PATH,
  })
  try {
    const p = await browser.newPage()
    const errors: string[] = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(
      process.env.STUDIO_URL || pathToFileURL(join(process.cwd(), 'dist/index.html')).href,
    )
    const choose = async (id: string, source: string) => {
      const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('#' + id)])
      await chooser.setFiles(file(source))
    }
    await choose('add', 'wide.mp4')
    await p.click('#clips button')
    await p.click('#scenePanel summary')
    await choose('pickSubject', 'wide.png')
    await p.waitForFunction(
      () => document.querySelector<HTMLSelectElement>('#sceneImage')?.value === 'wide.png',
    )
    await p.click('#matchScene')
    await p.waitForSelector('#sceneActions:visible', { timeout: 10000 })
    await p.click('#fxPanel summary')
    await p.selectOption('#fx', 'fx.glint')
    await p.selectOption('#trigger', 'land')
    await p.selectOption('#follow', 'target')
    await p.click('#place')
    await p.click('#learnScene')
    const [download] = await Promise.all([p.waitForEvent('download'), p.click('#saveFilm')])
    await download.saveAs(file('first.json'))
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
  const first = filmSpec.parse(read('first.json'))
  const c = first.clips[0]
  assert.equal(first.clips.length, 1)
  assert.equal(c.layers[0].follow, 'target')
  assert.equal(c.layers[0].from, events(c.scene!).land)
  assert(c.scene!.target.length > 6)
  await cli('anchors', 'first.json', 'anchors.json')
  assert.equal(read('anchors.json').scenes[0].frames.length, 72)
  await cli('render', 'first.json', 'first.mp4')
  await cli('tracks', 'first.mp4', 'study.json', 'wide.png')
  const t = tracksSpec.parse(read('study.json'))
  assert(t.events.some((e) => e.path && e.origin === 'estimate' && !e.use))
  await cli('learn', 'first.json', 'theme.form.json')
  assert(!JSON.stringify(read('theme.form.json')).includes('wide.png'))
  await input('portrait', '360x640', 'testsrc', 'x=65:y=371+14*sin(t)', 92)
  const style = read('theme.form.json')
  style.ratio = '9:16'
  write('portrait.form.json', style)
  await cli('apply', 'portrait.json', 'portrait.form.json', 'styled.json')
  await cli('scene', 'styled.json', 'portrait.png', 'auto', 'second.json')
  const next = filmSpec.parse(read('second.json'))
  assert(next.clips[0].scene!.target[0].x < 0.45)
  assert(!JSON.stringify(next).includes('wide.'))
  assert.equal(next.clips[0].layers[0].cue, 'land')
  await cli('render', 'second.json', 'second.mp4')
  const skipped = await cli('scene', 'portrait.json', 'wide.png', 'auto', 'skip.json')
  assert.equal((skipped as { applied: boolean }).applied, false)
  assert(!read('skip.json').clips[0].scene)
  // A transparent halftone cutout should keep the same center after downscaling.
  writeFileSync(file('paper.png'), readFileSync('assets/editor.png'))
  ff(
    '-f',
    'lavfi',
    '-i',
    'color=color=0xf3eee3:size=960x540:rate=24:duration=2',
    '-loop',
    '1',
    '-i',
    'paper.png',
    '-filter_complex',
    '[0:v]drawbox=x=634:y=100:w=250:h=340:color=0xe8c459:t=fill[bg];[1:v]scale=232:232[chip];[bg][chip]overlay=x=640+8*sin(t*1.8):y=150+12*cos(t*1.8)',
    '-t',
    '2',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    'album.mp4',
  )
  await cli('init', 'album.json', 'album.mp4')
  await cli('scene', 'album.json', 'paper.png', 'auto', 'album-edit.json')
  const path = filmSpec.parse(read('album-edit.json')).clips[0].scene!.target
  assert(path.length >= 13)
  for (const point of path) {
    const phase = (point.at * 1.8) / 24
    assert(
      Math.hypot(
        point.x * 960 - 756 - 8 * Math.sin(phase),
        point.y * 540 - 266 - 12 * Math.cos(phase),
      ) < 6,
    )
  }
  console.log('透明剪报随移动目标缩放后，落点误差在 6 像素以内')
  console.log('KinoForm · 网页建镜、动效跟随、轨道分析、两批异画幅素材和无匹配跳过通过')
  if (process.platform === 'darwin' && process.env.KINO_METAL === '1') {
    await cli('prepare', 'first.json', 'baked.json', 'metal')
    await cli('render', 'baked.json', 'metal.mp4')
    const rev = read('first.json')
    rev.clips[0].layers[0].asset = 'fx.focus'
    write('revision.json', rev)
    const result = await cli('prepare', 'revision.json', 'cached.json', 'metal')
    assert((result as { plates: { reused: boolean }[] }).plates[0].reused)
    await cli('prepare', 'cached.json', 'portable.json', 'canvas')
    assert.deepEqual(filmSpec.parse(read('portable.json')), filmSpec.parse(rev))
    const stale = read('cached.json')
    stale.clips[0].scene.target[0].x = 0.2
    assert.throws(() => filmSpec.parse(stale))
    console.log('Metal 渲染、缓存复用、解除底片、拒绝过期参数通过')
  }
} finally {
  if (process.env.KINO_KEEP_TEST === '1') console.log(temp)
  else rmSync(temp, { recursive: true, force: true })
}
