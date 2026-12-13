import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { filmCLI } from '../src/film-cli.ts'
import { blankStyle, filmSpec } from '../src/film.ts'

const temp = mkdtempSync(join(tmpdir(), 'kinoform-offline-'))
const file = (v: string) => join(temp, v)
const ff = (...a: string[]) =>
  execFileSync('ffmpeg', ['-v', 'error', '-nostdin', ...a], { cwd: temp })
try {
  ff('-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24', '-frames:v', '1', 'panel.png')
  ff(
    '-f',
    'lavfi',
    '-i',
    'anoisesrc=color=pink:sample_rate=48000:duration=2:amplitude=0.3',
    'voice.wav',
  )
  const name = 'sample </script><script>window.injected=1</script>'
  const clip = {
    source: 'panel.png',
    out: 48,
    takes: [{ file: 'voice.wav', from: 10, to: 29, start: 4 }],
    graphics: [{ kind: 'text', text: 'first', from: 0, to: 48 }],
    roles: { punch: { text: 'after', x: 0.5, y: 0.28, w: 0.4, h: 0.1 } },
  }
  const style = {
    ...blankStyle(),
    routine: {
      component: 'reveal@1',
      steps: [{ role: 'punch', start: 0.4, end: 0.8, motion: 'stamp' }],
    },
  }
  writeFileSync(
    file('cut.json'),
    JSON.stringify({ format: 'kino-cut/1', name, style, clips: [clip] }),
  )
  await filmCLI(['assemble', file('cut.json'), file('edit.json')])
  const result = (await filmCLI(['render', file('edit.json'), file('clip.mp4')])) as {
    audio: string
  }
  assert.equal(result.audio, 'aac')
  const sound = ff('-i', 'clip.mp4', '-ac', '1', '-ar', '48000', '-f', 's16le', '-')
  const rms = (n: number) => {
    let sum = 0
    for (let i = n * 4000; i < (n + 1) * 4000; i += 2) sum += (sound.readInt16LE(i) / 32768) ** 2
    return Math.sqrt(sum / 2000)
  }
  assert(rms(2) < 0.001 && rms(16) > 0.005 && rms(39) < 0.001)
  await filmCLI(['portable', file('edit.json'), file('work.html')])
  const browser = await chromium.launch({
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
    executablePath: process.env.CHROME_PATH,
  })
  try {
    const page = await browser.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url())
    })
    await page.goto(pathToFileURL(file('work.html')).href)
    await page.waitForSelector('#clips button', { timeout: 12000 })
    assert(!(await page.evaluate(() => Reflect.get(window, 'injected'))))
    await page.click('#cuePanel summary')
    await page.selectOption('#cueList', '1')
    await page.fill('#cueText', 'updated')
    await page.click('#cueSave')
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#saveFilm')])
    const film = filmSpec.parse(JSON.parse(readFileSync(await download.path(), 'utf8')))
    assert.equal(film.name, name)
    assert.equal(film.clips[0].graphics![1].text, 'updated')
    await page.click('#beats summary')
    await page.fill('#beatText', 'new text')
    await page.click('#beatApply')
    await page.click('#cueRemember')
    await page.click('[data-tab=style]')
    const [styleFile] = await Promise.all([page.waitForEvent('download'), page.click('#sendStyle')])
    const styleData = JSON.parse(readFileSync(await styleFile.path(), 'utf8'))
    assert(!JSON.stringify(styleData).includes('new text'))
    assert.equal(styleData.routine.steps[0].role, 'punch')
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
  console.log('分段混音、独立工程网页、无外部请求、单层修改和再保存通过')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
