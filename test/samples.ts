import assert from 'node:assert/strict'
import { chromium, type Locator } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
const work = mkdtempSync(join(tmpdir(), 'kinoform-samples-'))
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : 'chrome',
  executablePath: process.env.CHROME_PATH,
})
try {
  const url = process.env.STUDIO_URL ?? pathToFileURL(resolve('dist/index.html')).href
  const p = await browser.newPage({ viewport: { width: 1360, height: 820 } })
  const errors: string[] = []
  p.setDefaultTimeout(25000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('dialog', (d) => d.accept())
  p.on('request', (req) => {
    if (
      /^https?:/.test(req.url()) &&
      (!process.env.STUDIO_URL || new URL(req.url()).origin !== new URL(url).origin)
    )
      errors.push(req.url())
  })
  const inside = p.frameLocator('#sample-window iframe:not([hidden])')
  const ready = () => p.waitForSelector('#use-sample:enabled')
  const close = () => p.click('#exit-sample')
  async function save(button: Locator, name: string) {
    const path = join(work, name)
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), button.click()])
    await d.saveAs(path)
    return path
  }
  async function open(files: string[]) {
    const [picker] = await Promise.all([p.waitForEvent('filechooser'), p.click('#open')])
    await picker.setFiles(files)
  }
  await p.goto(url)
  assert.equal(await p.locator('#sample-list button:visible').count(), 2)
  assert(
    await p.locator('#night-cover').evaluate((img) => (img as HTMLImageElement).naturalWidth > 0),
  )
  await p.click('#demo')
  await p.locator('#script input').first().waitFor()
  assert.equal(await p.locator('#directions button').count(), 4)
  const answer = p.locator('#script').getByLabel('揭晓花字', { exact: true })
  await answer.fill('是谁？')
  await answer.blur()
  await p.click('[data-direction=case]')
  assert.equal(await answer.inputValue(), '是谁？')
  const job = await save(p.locator('#saveFilm'), 'dialogue.film.json')
  await p.click('#new')
  await p.click('#pixel-demo')
  await ready()
  const brief = '22:10，下雪。楼外：窗户亮着 / 工作室：电脑说「明天见」 / 站台：下班了。'
  await inside.locator('#brief').fill(brief)
  await inside.locator('#generate').click()
  assert.equal(await inside.locator('#weather').inputValue(), '雪')
  assert.equal(await inside.locator('#rail button').count(), 3)
  const recording = join(work, 'recording.mp4')
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=green:s=320x180:d=1:r=24',
    '-c:v',
    'libx264',
    recording,
  ])
  assert.match((await inside.locator('#photoInput').getAttribute('accept'))!, /video\/mp4/)
  await inside.locator('#photoInput').setInputFiles(recording)
  await inside.locator('#files button').waitFor()
  const story = await save(inside.locator('#save'), 'sample.night.json')
  const data = JSON.parse(readFileSync(story, 'utf8'))
  assert.deepEqual(
    data.shots.map((s: { place: string }) => s.place),
    ['city', 'studio', 'station'],
  )
  assert.equal(data.shots[1].prop, '明天见')
  await close()
  await p.reload()
  await open([job])
  await answer.waitFor()
  assert.equal(await answer.inputValue(), '是谁？')
  assert.equal(await p.locator('[data-direction=case]').getAttribute('aria-pressed'), 'true')
  const [chooseStill] = await Promise.all([
    p.waitForEvent('filechooser'),
    p.locator('#script > div').first().getByText('换片').click(),
  ])
  await chooseStill.setFiles(resolve('assets/night/city.webp'))
  await p.getByText('city.webp', { exact: true }).first().waitFor()
  const first = p.locator('#script input').first()
  assert.equal(await first.inputValue(), '')
  await p.click('[data-direction=chapter]')
  assert.match((await p.locator('#total').textContent())!, /8.50/)
  await p.locator('#stageOptions summary').click()
  await p.selectOption('#editSpeed', '0.75')
  await p.click('#restage')
  assert.equal(await p.inputValue('#editSpeed'), '0.75')
  const styleFile = await save(p.locator('#sendStyle'), 'directions.style.json')
  const written = readFileSync(styleFile, 'utf8')
  assert(!written.includes('是谁？') && !written.includes('city.webp'))
  assert.equal(JSON.parse(written).direction.edit.lengths.setup, 45)
  await p.click('#new')
  await open([story])
  await ready()
  assert.equal(await inside.locator('#brief').inputValue(), brief)
  await p.click('#use-sample')
  await p.waitForFunction(
    () =>
      !document.querySelector('dialog[open]') ||
      document.querySelector('#sample-error')?.textContent,
    null,
    { timeout: 60000 },
  )
  assert.equal(await p.textContent('#sample-error'), '')
  assert.equal(await p.locator('#clips button').count(), 3)
  assert.equal(await p.inputValue('#ratio'), '9:16')
  const film = await save(p.locator('#saveFilm'), 'test.film.json')
  const saved = JSON.parse(readFileSync(film, 'utf8'))
  const lengths = data.shots.map((s: { frames: number }) => s.frames)
  assert.deepEqual(
    saved.clips.map((c: { in: number; out: number }) => c.out - c.in),
    lengths,
  )
  await p.setViewportSize({ width: 375, height: 812 })
  const file = await save(
    p.getByText('保存样片原文件', { exact: true }).filter({ visible: true }),
    '末班车之后.mp4',
  )
  const probe = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file], {
      encoding: 'utf8',
    }),
  )
  const video = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'video')
  assert.deepEqual(
    [video.width, video.height, Number(video.nb_frames)],
    [1080, 1920, lengths.reduce((a: number, b: number) => a + b)],
  )
  assert(probe.streams.some((s: { codec_name: string }) => s.codec_name === 'aac'))
  await p.setViewportSize({ width: 1360, height: 820 })
  await p.click('#new')
  await open([film, file])
  await p.locator('#clips button').nth(2).waitFor()
  await p.click('#new')
  await p.setViewportSize({ width: 375, height: 812 })
  for (const id of ['pixel-demo']) {
    await p.click('#' + id)
    await ready()
    assert(
      await inside
        .locator('body')
        .evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    await close()
  }
  assert.deepEqual(errors, [])
  console.log('两套独立样片、文案与分镜改稿、重新打开、音画和切点、工程复用、窄屏布局通过')
} finally {
  await browser.close()
  rmSync(work, { recursive: true, force: true })
}
