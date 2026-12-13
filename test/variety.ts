import { homedir } from 'node:os'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { read, resolveJob, catalog } from '../src/library.ts'
import { direct, type Bundle } from '../src/model.ts'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
const errors: string[] = []
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : 'chrome',
  executablePath: process.env.CHROME_PATH,
})
try {
  const p = await browser.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(5000)
  const id = 'punchline@1.0.0'
  const bundle = catalog().find((x) => x.bundle.project.id === id)!.bundle
  const style = bundle.style
  assert(style.layout === 'variety')
  await p.goto(pathToFileURL(resolve('dist/p/' + id + '/index.html')).href)
  const ui = await p.locator('h1').innerText()
  assert.equal(ui, '接个梗')
  await p.locator('#tabs button').nth(1).click()
  const seen = new Set()
  for (const asset of style.assets) {
    const b = direct(bundle, { solo: asset.id })
    const summary = await p.evaluate((value) => {
      const fn = (
        window as unknown as {
          EditStudio: { transparentFrames: (b: Bundle) => (i: number) => string }
        }
      ).EditStudio.transparentFrames(value)
      const frames = [0.06, 0.13, 0.25, 0.44, 0.58, 0.75, 0.95].map((t) =>
        Math.round((value.recipe.frames - 1) * t),
      )
      const signatures = frames.map((n) => fn(n))
      const cv = document.createElement('canvas')
      cv.width = 1280
      cv.height = 720
      const blank = cv.toDataURL().split(',')[1]
      return {
        distinct: new Set(signatures).size,
        visible: signatures.some((x) => x !== blank),
        stable: fn(frames[1]) === signatures[1],
      }
    }, b)
    assert(
      summary.visible && summary.stable && summary.distinct >= 2,
      asset.id + ' ' + JSON.stringify(summary),
    )
  }
  for (const g of style.techniques) {
    await p.locator('select[aria-label=剪法]').selectOption(g.name)
    // Some beats reuse exactly the same artwork; the difference is at the cut.
    const sequence = createHash('sha256')
    for (const f of [32, 43, 46, 76]) {
      await p.locator('#seek').evaluate((s: HTMLInputElement, i) => {
        s.value = String(i)
        s.dispatchEvent(new Event('input'))
      }, f)
      const px = await p.locator('#preview').evaluate((c: HTMLCanvasElement) => c.toDataURL())
      sequence.update(px)
    }
    seen.add(sequence.digest('hex'))
  }
  assert.equal(seen.size, 16)
  await p.locator('#tabs button').nth(2).click()
  await p.locator('[data-asset="title.swap"]').click()
  await p.locator('[name=text]').fill('真下班')
  const [job] = await Promise.all([p.waitForEvent('download'), p.locator('#save').click()])
  const data = resolveJob(read(await job.path()))
  assert.equal(data.bundle.look?.text, '真下班')
  assert.equal(data.bundle.recipe.frames, 60)
  const [d] = await Promise.all([
    p.waitForEvent('download', { timeout: 30000 }),
    p.locator('#export').click(),
  ])
  const count = execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-count_frames',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=nb_read_frames',
      '-of',
      'csv=p=0',
      await d.path(),
    ],
    { encoding: 'utf8' },
  )
  assert.equal(Number(count), 60)
  await p.locator('.groups button').getByText('贴纸').click()
  await p.locator('[data-asset="sticker.freeze"]').click()
  await p.locator('.apply').click()
  assert.equal(await p.locator('select[aria-label=贴纸]').inputValue(), 'sticker.freeze')
  await p.setViewportSize({ width: 375, height: 800 })
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  for (const item of catalog()) {
    const src = readFileSync('dist/p/' + item.bundle.project.id + '/index.html', 'utf8')
    assert(!src.includes('"portraits":{'), '私有角色不应出现在通用工作台')
    assert(!src.includes(homedir()), '不得暴露本机路径')
  }
  assert.deepEqual(errors, [])
  console.log('45 个透明元素可定位，16 组搭配、改字与保存、单项导出、贴纸替换和手机宽度均通过')
} finally {
  await browser.close()
}
