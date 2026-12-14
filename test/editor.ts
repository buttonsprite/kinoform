import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { filmSpec, styleSpec } from '../src/film.ts'
const work = mkdtempSync(join(tmpdir(), 'film-e2e-'))
const file = (s: string) => join(work, s)
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : 'chrome',
  executablePath: process.env.CHROME_PATH,
})
const errors: string[] = []
try {
  const red = file('red.mp4'),
    blue = file('blue.mp4'),
    speech = file('test.wav'),
    srt = file('test.srt')
  const ff = (args: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-nostdin', ...args])
  ff([
    '-f',
    'lavfi',
    '-i',
    'color=c=red:s=320x180:d=2:r=25',
    '-f',
    'lavfi',
    '-i',
    'anoisesrc=color=pink:amplitude=.4:duration=2:sample_rate=44100',
    '-c:v',
    'libx264',
    '-c:a',
    'aac',
    red,
  ])
  ff(['-f', 'lavfi', '-i', 'color=c=blue:s=180x320:d=2:r=24', '-c:v', 'libx264', blue])
  ff([
    '-f',
    'lavfi',
    '-i',
    'anoisesrc=color=brown:amplitude=.25:duration=1:sample_rate=48000',
    '-c:a',
    'pcm_s16le',
    speech,
  ])
  writeFileSync(srt, '1\n00:00:00,080 --> 00:00:01,500\n剪辑测试')
  const p = await browser.newPage({ viewport: { width: 1400, height: 870 } })
  p.setDefaultTimeout(15000)
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('request', (req) => {
    if (!process.env.STUDIO_URL && /^https?:/.test(req.url())) errors.push(req.url())
  })
  p.on('dialog', (dialog) => dialog.accept())
  async function input(button: string, paths: string[]) {
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('#' + button)])
    await chooser.setFiles(paths)
    await p.locator('#status').waitFor({ state: 'hidden' })
  }
  async function download(id: string, saveAs: string) {
    const [d] = await Promise.all([
      p.waitForEvent('download', { timeout: 40000 }),
      p.click('#' + id),
    ])
    await d.saveAs(file(saveAs))
    return file(saveAs)
  }
  await p.goto(process.env.STUDIO_URL ?? pathToFileURL(resolve('dist/index.html')).href)
  await input('load', [red, blue])
  await p.locator('#clips button').nth(1).waitFor()
  await p.locator('#styleName').fill('新栏目')
  await p.locator('#styleName').blur()
  await p.selectOption('#ratio', '9:16')
  await p.selectOption('#font', 'serif')
  await p.click('#saveStyle')
  const style = styleSpec.parse(
    JSON.parse(readFileSync(await download('sendStyle', 'my.style.json'), 'utf8')),
  )
  assert.equal(style.name, '新栏目')
  assert.equal(style.ratio, '9:16')
  const seek = async (f: number) =>
    p.locator('#seek').evaluate((node: HTMLInputElement, n) => {
      node.value = String(n)
      node.dispatchEvent(new Event('input'))
    }, f)
  await seek(24)
  await p.click('#split')
  assert.equal(await p.locator('#clips button').count(), 3)
  await p.click('#undo')
  assert.equal(await p.locator('#clips button').count(), 2)
  await p.click('#redo')
  assert.equal(await p.locator('#clips button').count(), 3)
  await p.click('#undo')
  await p.locator('#clips button').first().click()
  await p.fill('#from', '0.5')
  await p.locator('#from').blur()
  await p.fill('#highlight', '重点')
  await p.fill('#caption', '第一段')
  await p.locator('#fxPanel summary').click()
  await p.selectOption('#fx', 'fx.ring')
  await p.click('#place')
  await p.click('#remember')
  await p.locator('#clips button').nth(1).click()
  await p.click('#applyPattern')
  await p.selectOption('#cut', 'cut.tear')
  await p.click('[data-tab=film]')
  await input('narrate', [speech])
  await input('srt', [srt])
  await p.fill('#opening', '开头')
  await p.fill('#closing', '片尾')
  const project = await download('saveFilm', 'cut.film.json')
  const m = filmSpec.parse(JSON.parse(readFileSync(project, 'utf8')))
  assert.equal(m.clips[0].in, 12)
  assert.equal(m.clips[1].layers[0].asset, 'fx.ring')
  assert.equal(m.clips[1].transition, 'cut.tear')
  assert.equal(m.voice?.source, 'test.wav')
  assert.equal(m.subtitles.length, 1)
  const out = await download('export', 'film.mp4')
  const meta = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-of', 'json', '-show_streams', out], {
      encoding: 'utf8',
    }),
  )
  const [v, a] = meta.streams
  assert.equal(+v.nb_read_frames, 84)
  assert.equal(v.width, 720)
  assert.equal(v.height, 1280)
  assert.equal(a.codec_name, 'aac')
  const sample = (t: string) =>
    ff([
      '-ss',
      t,
      '-i',
      out,
      '-vf',
      'crop=10:10:200:620,scale=1:1',
      '-vframes',
      '1',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-',
    ])
  const r = sample('0.4'),
    b = sample('2.5')
  assert(r[0] > r[2] + 50 && b[2] > b[0] + 50, '两个镜头顺序不符')
  const energy = (t: string) => {
    const raw = ff(['-ss', t, '-i', out, '-t', '0.20', '-vn', '-f', 's16le', '-'])
    let sum = 0
    for (let i = 0; i < raw.length; i += 2) sum += Math.abs(raw.readInt16LE(i))
    return sum / raw.length
  }
  assert(energy('0.1') > 10 && energy('1.1') > 10 && energy('2.4') < 1)
  await p.click('#new')
  await input('open', [project])
  await input('relinkFiles', [red, blue, speech])
  await p.locator('#clips button').nth(1).waitFor()
  assert.equal(await p.inputValue('#styleName'), '新栏目')
  await input('learn', [project])
  await p.locator('#reference button').first().click()
  await p.locator('#rt-dialog').waitFor()
  assert.equal(await p.locator('.rt-lane').count(), 7)
  await p.locator('.rt-bars button').filter({ hasText: '红笔圈一下' }).first().click()
  assert.equal(await p.inputValue('#rt-lane'), 'fx')
  await p.fill('#rt-rule', '看到结果才圈出')
  await p.check('#rt-use')
  await p.click('#rt-confirm')
  const trackFile = await download('rt-export', 'reference.tracks.json')
  const trackData = JSON.parse(readFileSync(trackFile, 'utf8'))
  assert.equal(trackData.events.find((e: { use: boolean }) => e.use).asset, 'fx.ring')
  await p.click('#rt-apply')
  assert((await p.inputValue('#notes')).includes('看到结果才圈出'))
  assert.equal(await p.inputValue('#styleName'), '新栏目')
  await input('learn', [out])
  await p.locator('#reference').waitFor()
  await p.locator('#reference button').first().click()
  await p.locator('#rt-video').waitFor()
  await p.click('#rt-add')
  await p.fill('#rt-label', '核实后的花字')
  await p.selectOption('#rt-asset', 'title.swap')
  await p.check('#rt-use')
  await p.click('#rt-confirm')
  await p.click('#rt-apply')
  assert.equal(await p.inputValue('#ratio'), '9:16')
  await input('learn', [trackFile])
  await p.locator('#reference button').first().click()
  assert.equal(await p.locator('.rt-bars button').count(), trackData.events.length)
  await p.click('#rt-close')
  assert.equal(await p.locator('#bin button').count(), 2)
  await p.click('#new')
  await input('loadStyle', [file('my.style.json')])
  await input('load', [red, blue])
  await p.click('#rough')
  await p.fill('#target', '2')
  await p.click('#go')
  await p.locator('#status').waitFor({ state: 'hidden' })
  await p.waitForFunction(() => document.querySelector('#total')?.textContent?.includes('2.00 秒'))
  assert.equal(await p.inputValue('#styleName'), '新栏目')
  await p.setViewportSize({ width: 375, height: 812 })
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await p.click('#new')
  await p.click('#demo')
  await p.locator('#clips button').nth(3).waitFor()
  assert.equal(await p.locator('#clips button').count(), 4)
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  assert.deepEqual(errors, [])
  console.log('视频工程、裁剪、跨镜头复用、音频时间、成片画面、参考提取与重新打开通过')
} finally {
  await browser.close()
  rmSync(work, { recursive: true, force: true })
}
