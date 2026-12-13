import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { catalog, hash, json, load, read, resolveJob, writeOnce, type Release } from './library.ts'
import { bundleShape, validateCopy } from './model.ts'
import { overlay } from './overlay.ts'
import { buildSite, hfProject, pageFactory } from './deliver.ts'

const [action, arg, n] = process.argv.slice(2)
function audit(dir: string, p: Release, rows: ReturnType<typeof resolveJob>['rows']) {
  const results = rows.map((row) => {
    const base = join(dir, String(row.number).padStart(3, '0'))
    try {
      const receipt = read(base + '.json') as {
        id: string
        release: string
        sha256: string
        engine: string
      }
      if (
        receipt.id !== row.id ||
        receipt.release !== p.release ||
        receipt.sha256 !== digest(base + '.mp4') ||
        receipt.engine !== digest(join(dir, 'preview.html'))
      )
        throw Error('版本或校验值不符')
      const meta = JSON.parse(
        execFileSync(
          'ffprobe',
          ['-v', 'error', '-count_frames', '-of', 'json', '-show_streams', base + '.mp4'],
          { encoding: 'utf8' },
        ),
      )
      const [v] = meta.streams
      const { fps, frames } = p.bundle.recipe
      if (
        meta.streams.length !== 1 ||
        v.codec_name !== 'h264' ||
        v.width !== 1280 ||
        v.height !== 720 ||
        Number(v.nb_read_frames) !== frames ||
        Math.abs(Number(v.duration) - frames / fps) > 0.001
      )
        throw Error('视频规格或解码帧数不符')
      return { number: row.number, ok: true }
    } catch (e) {
      return { number: row.number, ok: false, reason: e instanceof Error ? e.message : '检查失败' }
    }
  })
  const failed = results.filter((x) => !x.ok)
  const result = { dir, total: rows.length, passed: rows.length - failed.length, failed }
  writeFileSync(join(dir, 'audit.json'), json(result))
  if (failed.length > 0) process.exitCode = 1
  return result
}
const personal = process.env.STUDIO_LIBRARY
function output(data: unknown) {
  process.stdout.write(json(data))
}
function digest(path: string) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}
function item(id: string) {
  const p = personal ? load(personal, id) : catalog().find((p) => p.bundle.project.id === id)
  if (!p) throw Error('找不到这个项目')
  return p
}
async function render(dir: string, p: Release, rows: ReturnType<typeof resolveJob>['rows']) {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({
    headless: true,
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
    executablePath: process.env.CHROME_PATH,
  })
  try {
    const page = await browser.newPage({ acceptDownloads: true })
    const file = join(dir, 'preview.html')
    await page.goto(pathToFileURL(resolve(file)).href)
    const engine = digest(file)
    const result = []
    for (const row of rows) {
      const base = join(dir, String(row.number).padStart(3, '0'))
      const path = base + '.mp4',
        receipt = base + '.json'
      if (existsSync(receipt) && existsSync(path)) {
        const prev = read(receipt) as { engine: string; sha256: string; id: string }
        if (prev.id === row.id && prev.engine === engine && prev.sha256 === digest(path)) {
          result.push({ file: path, reused: true })
          continue
        }
      }
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 90000 }),
        page.evaluate(
          async ({ p, copy }) => {
            // @ts-expect-error The inline browser entry is bundled by esbuild.
            await window.EditStudio.exportJob(p, copy)
          },
          { p, copy: row.copy },
        ),
      ])
      await download.saveAs(path + '.partial')
      renameSync(path + '.partial', path)
      writeFileSync(receipt, json({ ...row, release: p.release, engine, sha256: digest(path) }))
      result.push({ file: path, reused: false })
    }
    return result
  } finally {
    await browser.close()
  }
}
async function main() {
  if (action === 'doctor') {
    const info = await (await import('./doctor.ts')).doctor()
    if (!info.ok) process.exitCode = 1
    return output(info)
  }
  if (action === 'film')
    return output(await (await import('./film-cli.ts')).filmCLI(process.argv.slice(3)))
  if (action === 'style' && arg) {
    const { style } = item(arg).bundle
    if (style.layout !== 'variety' || !n) return output(style)
    const matches = (value: unknown) =>
      JSON.stringify(value).toLowerCase().includes(n.toLowerCase())
    return output({
      assets: style.assets.filter(matches),
      techniques: style.techniques.filter(matches),
      observations: style.observations.filter(matches),
    })
  }
  if (action === 'build') return output(await buildSite())
  if (action === 'list' || action === 'lock')
    return output(
      catalog(action === 'lock').map(({ bundle, release }) => ({ ...bundle.project, release })),
    )
  if (action === 'import' && arg) {
    const pkg = read(arg) as Release
    const bundle = bundleShape.parse(pkg.bundle)
    validateCopy(bundle, bundle.project.defaults)
    if (hash(bundle) !== pkg.release) throw Error('方案包摘要不匹配')
    const folder = join('.local', 'imports', pkg.release)
    for (const k of ['project', 'recipe', 'style'] as const)
      writeOnce(join(folder, k + 's', bundle[k].id + '.json'), json(bundle[k]))
    return output({ library: folder, project: bundle.project.id })
  }
  if (action === 'fork' && arg && n) {
    // Fork one project without bringing in any sibling projects.
    const { bundle } = item(arg)
    const id = n + '@1.0.0'
    const local = bundleShape.parse({
      ...bundle,
      project: { ...bundle.project, id, title: n, creator: '本地创作者', style: id },
      style: { ...bundle.style, id, name: n },
    })
    const dir = join('.local', 'workspaces', id)
    if (existsSync(dir)) throw Error('此项目已存在，请另取名称')
    for (const k of ['project', 'recipe', 'style'] as const)
      writeOnce(join(dir, k + 's', local[k].id + '.json'), json(local[k]))
    const path = join(dir, 'one.json')
    writeOnce(path, json({ project: id, set: {} }))
    return output({ library: dir, project: id, job: path })
  }
  if (action === 'overlays' && arg) {
    const p = item(arg)
    const preview = (await pageFactory())([p])
    const dir = join(
      '.local',
      'overlays',
      p.release,
      hash(preview + digest('src/overlay.ts')).slice(0, 12),
    )
    writeOnce(join(dir, 'preview.html'), preview)
    return output(await overlay(dir, p, true))
  }
  if (action === 'pack' && arg) {
    const p = item(arg),
      dir = join('.local', 'packages', p.release)
    writeOnce(join(dir, 'package.json'), json(p))
    const preview = (await pageFactory())([p])
    const file = join(dir, hash(preview).slice(0, 16) + '.html')
    writeOnce(file, preview)
    return output({ dir, file })
  }
  if (['plan', 'render', 'hf', 'audit', 'overlay'].includes(action)) {
    if (!arg) throw Error('需要本地任务 JSON 路径')
    const data = resolveJob(read(arg), personal)
    const { run, bundle, release, rows } = data,
      p = { bundle, release }
    const version = hash(
      [
        'web/draw.ts',
        'assets/editor.png',
        'web/variety.ts',
        'web/revision.ts',
        'web/picker.ts',
        'src/variety.ts',
        'src/arrange.ts',
        'web/studio.ts',
        'web/index.html',
        'web/encode.ts',
        'src/deliver.ts',
        'src/model.ts',
        'src/library.ts',
        'package-lock.json',
      ].map(digest),
    ).slice(0, 12)
    const dir = join('.local', 'runs', run, version)
    writeOnce(join(dir, 'plan.json'), json(data))
    const summary = { dir, project: bundle.project.id, count: rows.length }
    if (action === 'plan') return output(summary)
    if (action === 'audit') return output(audit(dir, p, rows))
    const index = Number(n ?? 1)
    const batch = action === 'render' && n === 'all'
    if (!batch && (!Number.isInteger(index) || !rows[index - 1])) throw Error('无效的候选编号')
    if (action === 'hf') {
      const project = join(dir, 'hf-' + index)
      await hfProject(project, p, rows[index - 1].copy)
      return output({ ...summary, project })
    }
    // Keep the original pinned definition intact. Apply the first local row only on this private page.
    writeOnce(
      join(dir, 'preview.html'),
      (await pageFactory())([item(bundle.project.id)], { copy: rows[0].copy, look: bundle.look }),
    )
    if (action === 'overlay') return output(await overlay(dir, p))
    return output({ ...summary, results: await render(dir, p, batch ? rows : [rows[index - 1]]) })
  }
  throw Error(
    '用法：npm run studio -- film | list | style 项目@版本 [关键词] | lock | build | fork 项目@版本 新名称 | pack 项目@版本 | import 包路径 | plan 任务 | audit 任务 | overlay 任务 | overlays 项目@版本 | hf 任务 [序号] | render 任务 [序号或 all]',
  )
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
