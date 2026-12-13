import { spawn, execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { chromium, type Page } from 'playwright-core'
import { direct, type Bundle } from './model.ts'
import { json, type Release } from './library.ts'

// Only transparent pixels and the chosen component are encoded. No footage is loaded.
export async function overlay(dir: string, p: Release, all = false) {
  const { bundle, release } = p
  if (bundle.style.layout !== 'variety') throw Error('需要带有动效库的项目')
  const browser = await chromium.launch({
    headless: true,
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
    executablePath: process.env.CHROME_PATH,
  })
  try {
    const page = await browser.newPage()
    await page.goto(pathToFileURL(join(dir, 'preview.html')).href)
    if (!all) return await single(page, dir, bundle, release)
    const results = []
    for (const a of bundle.style.assets) {
      const solo = direct(bundle, { solo: a.id })
      const path = join(dir, a.id + '.json')
      if (existsSync(path)) {
        const old = JSON.parse(readFileSync(path, 'utf8'))
        const movie = join(dir, a.id + '.mov')
        if (
          old.release === release &&
          old.file === movie &&
          existsSync(movie) &&
          old.sha256 === createHash('sha256').update(readFileSync(movie)).digest('hex')
        ) {
          results.push(old)
          continue
        }
      }
      const result = await single(page, dir, solo, release)
      results.push(result)
    }
    writeFileSync(join(dir, 'overlays.json'), json(results))
    return { dir, count: results.length }
  } finally {
    await browser.close()
  }
}
async function single(page: Page, dir: string, b: Bundle, release: string) {
  if (!b.look?.solo || b.style.layout !== 'variety')
    throw Error('透明导出需要 look.solo 指定一个动效')
  const { frames, fps } = b.recipe
  const target = join(dir, b.look.solo + '.mov')
  const temp = target + '.' + randomUUID() + '.mov'
  try {
    await page.evaluate((bundle) => {
      // @ts-expect-error Bundled in the standalone app.
      window.framePNG = window.EditStudio.transparentFrames(bundle)
    }, b)
    const proc = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-f',
        'image2pipe',
        '-framerate',
        String(fps),
        '-c:v',
        'png',
        '-i',
        'pipe:0',
        '-an',
        '-c:v',
        'prores_ks',
        '-profile:v',
        '4',
        '-pix_fmt',
        'yuva444p10le',
        '-alpha_bits',
        '16',
        temp,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] },
    )
    let error = ''
    proc.stderr.on('data', (chunk) => {
      error += String(chunk)
    })
    proc.stdin.on('error', (e) => {
      error += e.message
    })
    const done = new Promise<number | null>((resolve) => {
      proc.once('error', (e) => {
        error += e.message
        resolve(-1)
      })
      proc.once('close', (code) => resolve(code))
    })
    try {
      for (let frame = 0; frame < frames; frame++) {
        const data = await page.evaluate((i) => {
          // @ts-expect-error Frame encoder initialized above.
          return window.framePNG(i) as string
        }, frame)
        if (error || proc.stdin.destroyed) throw Error(error || 'FFmpeg 中断了导出')
        await new Promise<void>((resolve, reject) =>
          proc.stdin.write(Buffer.from(data, 'base64'), (e) => (e ? reject(e) : resolve())),
        )
      }
      proc.stdin.end()
      if ((await done) !== 0) throw Error(error || '透明动效导出失败')
    } finally {
      if (proc.exitCode === null) proc.kill()
    }
    const meta = JSON.parse(
      execFileSync(
        'ffprobe',
        [
          '-v',
          'error',
          '-select_streams',
          'v:0',
          '-count_frames',
          '-of',
          'json',
          '-show_streams',
          temp,
        ],
        { encoding: 'utf8' },
      ),
    ).streams[0]
    if (
      meta.codec_name !== 'prores' ||
      !meta.pix_fmt.startsWith('yuva') ||
      Number(meta.nb_read_frames) !== frames
    )
      throw Error('透明通道或总帧数不符')
    renameSync(temp, target)
    const result = {
      file: target,
      release,
      look: b.look,
      frames,
      fps,
      pixelFormat: meta.pix_fmt,
      sha256: createHash('sha256').update(readFileSync(target)).digest('hex'),
    }
    writeFileSync(join(dir, b.look.solo + '.json'), json(result))
    return result
  } finally {
    if (existsSync(temp)) unlinkSync(temp)
  }
}
