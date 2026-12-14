// Local agent entry. Only opens the bundled editor next to this file.
import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import { draft } from './story.js'
const [input, destination, voice, screen] = process.argv.slice(2)
if (!input || !destination)
  throw Error(
    'npm run night -- "一句故事或 .night.json 文件" 新目录 [口播路径或 -] [录屏或截图路径]',
  )
const folder = resolve(destination),
  html = new URL('../../dist/night.html', import.meta.url)
if (!existsSync(html)) throw Error('请先运行 npm run build')
if (existsSync(folder + '/成片.mp4') || existsSync(folder + '/项目.night.json'))
  throw Error('请选择未使用的输出目录')
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : 'chrome',
  executablePath: process.env.CHROME_PATH,
})
try {
  const p = await browser.newPage({ acceptDownloads: true })
  p.setDefaultTimeout(30000)
  p.on('pageerror', (e) => console.error(e.message))
  await p.goto(html.href)
  await p.locator('#wait').waitFor({ state: 'hidden' })
  if (input.endsWith('.night.json')) {
    await p.setInputFiles('#projectInput', resolve(input))
    await p.waitForFunction(
      () => document.body.dataset.loaded === '1' || document.body.dataset.loaded === 'error',
    )
    if ((await p.locator('body').getAttribute('data-loaded')) === 'error')
      throw Error(await p.locator('#notice').textContent())
  } else {
    draft(input)
    await p.fill('#brief', input)
    await p.click('#generate')
  }
  const attach = async (kind, path) => {
    if (!path || path === '-') return
    await p.evaluate(() => (document.body.dataset.loaded = '0'))
    await p.setInputFiles('#' + kind + 'Input', resolve(path))
    await p.waitForFunction(
      () => document.body.dataset.loaded === '1' || document.body.dataset.loaded === 'error',
    )
    if ((await p.locator('body').getAttribute('data-loaded')) === 'error')
      throw Error(await p.locator('#notice').textContent())
  }
  await attach('audio', voice)
  await attach('photo', screen)
  const save = async (name, dest) => {
    const result = Promise.race([
      p.waitForEvent('download', { timeout: 300000 }),
      p
        .waitForFunction(() => document.body.dataset.loaded === 'error', null, { timeout: 300000 })
        .then(async () => {
          throw Error(await p.locator('#notice').textContent())
        }),
    ])
    await p.click('#' + name)
    const d = await result
    await d.saveAs(folder + '/' + dest)
  }
  mkdirSync(folder, { recursive: true })
  await save('save', '项目.night.json')
  await save('export', '成片.mp4')
  console.log(folder)
} finally {
  await browser.close()
}
