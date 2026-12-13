import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { catalog, read, resolveJob } from '../src/library.ts'
import { hfProject } from '../src/deliver.ts'

const scratch = mkdtempSync(join(tmpdir(), 'studio-smoke-'))
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : 'chrome',
  executablePath: process.env.CHROME_PATH,
})
const url = (p: string) => pathToFileURL(resolve(p)).href
const failures: string[] = []
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 850 } })
  p.setDefaultTimeout(10000)
  p.on('pageerror', (error) => failures.push(error.message))
  p.on('request', (req) => {
    if (!process.env.STUDIO_URL && /^https?:/.test(req.url())) failures.push(req.url())
  })
  const home = process.env.STUDIO_URL ?? url('dist/index.html')
  await p.goto(new URL('samples.html', home).href)
  const pixel = () => p.locator('#preview').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  assert.equal(await p.locator('h1').innerText(), '接个梗')
  assert.equal(await p.locator('#seek').inputValue(), '0')
  const poses = new Set()
  for (const at of [18, 42, 60, 101, 140]) {
    await p.locator('#seek').evaluate((s: HTMLInputElement, f) => {
      s.value = String(f)
      s.dispatchEvent(new Event('input'))
    }, at)
    poses.add(await pixel())
  }
  assert.equal(poses.size, 5)
  assert.equal(await p.locator('#choices button').count(), 1)
  await p.goto(new URL('p/desk@1.0.0/index.html', home).href)
  const first = await pixel()
  await p.locator('[name=answer]').fill('试试这样')
  assert.notEqual(await pixel(), first)
  const [job] = await Promise.all([p.waitForEvent('download'), p.locator('#save').click()])
  const loaded = resolveJob(read(await job.path()))
  assert.equal(loaded.rows[0].copy.answer, '试试这样')
  await p.locator('[name=guess]').fill('')
  await p.locator('#export').click()
  assert.match(await p.locator('#message').innerText(), /填写/)
  await p.locator('[name=guess]').fill('新的参数')
  await p.setViewportSize({ width: 375, height: 812 })
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  const [download] = await Promise.all([
    p.waitForEvent('download', { timeout: 30000 }),
    p.locator('#export').click(),
  ])
  const info = JSON.parse(
    execFileSync(
      'ffprobe',
      [
        '-loglevel',
        'error',
        '-count_frames',
        '-show_streams',
        '-of',
        'json',
        await download.path(),
      ],
      { encoding: 'utf8' },
    ),
  )
  assert.equal(info.streams.length, 1)
  assert.equal(info.streams[0].codec_name, 'h264')
  assert.equal(info.streams[0].nb_read_frames, '120')
  for (const r of catalog()) {
    const id = r.bundle.project.id
    const path = 'p/' + id + '/'
    const src = readFileSync('dist/' + path + 'index.html', 'utf8')
    assert(!src.includes(id.startsWith('desk') ? 'press@1.0.0' : 'desk@1.0.0'))
    await p.goto(
      process.env.STUDIO_URL ? new URL(path, home).href : url('dist/' + path + 'index.html'),
    )
    assert.equal(await p.locator('h1').innerText(), r.bundle.project.title)
    const hf = join(scratch, id)
    await hfProject(hf, r, r.bundle.project.defaults)
    const other = await browser.newPage()
    await other.goto(url(hf + '/index.html'))
    for (const frame of [0, 35, 49, 119, r.bundle.recipe.frames - 1, 13]) {
      await p.locator('#seek').evaluate((input: HTMLInputElement, f) => {
        input.value = String(f)
        input.dispatchEvent(new Event('input'))
      }, frame)
      const comparison = await other.evaluate((f) => {
        const w = window as unknown as {
          __timelines: { main: { seek: (t: number, suppress: boolean) => void } }
        }
        w.__timelines.main.seek(f / 24, true)
        return document.querySelector('canvas')!.toDataURL()
      }, frame)
      assert.equal(
        (await pixel()) === comparison,
        true,
        '时间线与网页画面不符 ' + id + ' 帧 ' + frame,
      )
    }
    await other.close()
  }
  assert.deepEqual(failures, [])
  console.log('预览、项目隔离、参数回读、移动宽度、MP4 解码、HyperFrames 逐点对照通过')
} finally {
  await browser.close()
  rmSync(scratch, { recursive: true, force: true })
}
