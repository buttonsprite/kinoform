import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const b = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : 'chrome',
  executablePath: process.env.CHROME_PATH,
})
try {
  const p = await b.newPage({ viewport: { width: 1410, height: 860 } })
  p.setDefaultTimeout(90000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('dialog', (dialog) => dialog.accept())
  p.on('request', (r) => {
    if (
      /^https?:/.test(r.url()) &&
      (!process.env.STUDIO_URL ||
        new URL(r.url()).origin !== new URL(process.env.STUDIO_URL).origin)
    )
      errors.push(r.url())
  })
  await p.goto(process.env.STUDIO_URL ?? pathToFileURL(resolve('dist/index.html')).href)
  await p.click('#rail-demo')
  await p.locator('#previewJoins button').last().waitFor()
  const check = async (name: string) =>
    assert((await p.locator('#previewJoins').textContent())?.includes(name))
  await check('镜头穿越')
  assert.match(await p.innerText('#total'), /13\.00/)
  await p.click('#previewJoins button')
  await p.waitForFunction(() => +(document.querySelector('#seek') as HTMLInputElement).value > 109)
  await p.click('#play')
  await p.click('[data-direction=chapter]')
  await check('机械翻牌')
  assert.match(await p.innerText('#total'), /15\.00/)
  await p.locator('#clips button').nth(1).click()
  await p.selectOption('#beatCut', 'strip')
  await p.fill('#beatLength', '12')
  await p.locator('#beatLength').blur()
  await p.waitForFunction(
    () => +(document.querySelector('#seek') as HTMLInputElement).value === 102,
  )
  await check('胶片快移')
  await p.click('#undo')
  assert.equal(await p.inputValue('#beatLength'), '')
  await p.click('#undo')
  await check('机械翻牌')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.click('[data-tab=style]')
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  console.log('铁路视频、转场播放、单镜覆盖、撤销和移动宽度通过')
} finally {
  await b.close()
}
