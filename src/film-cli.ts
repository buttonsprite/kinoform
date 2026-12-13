import { anchors } from './scene.ts'
import { bindClip, unbake, sourceSpec, applyPattern, type Source } from './film.ts'
import { prepare } from './native.ts'
import { execFileSync } from 'node:child_process'
import { existsSync, writeFileSync, mkdtempSync, rmSync, linkSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright-core'
import { catalog, load, read, json, writeOnce } from './library.ts'
import { projectTracks, styleFromTracks, tracksSpec } from './tracks.ts'
import { filmPage } from './deliver.ts'
import {
  filmSpec,
  styleSpec,
  fromFilm,
  parseSrt,
  dimensions,
  durationFrames,
  FPS,
  type Film,
} from './film.ts'
import type { Request } from '../web/film-api.ts'
import { readFileSync } from 'node:fs'

const help =
  'film scene 工程 图片 auto或落点.json 新工程 [镜头序号] | anchors 工程 位置.json | prepare 工程 新工程 metal或canvas | pattern 工程 新工程 [镜头序号] | film studio 项目@版本 输出.html | init 工程.json 素材… | index 素材… | tracks 参考.mp4 参考.tracks.json | learn 参考.mp4 风格.json | apply 工程 风格 新工程 | srt 工程 字幕 新工程 | rough 工程 秒数 新工程 [素材目录] | speech 工程 新工程 [素材目录] | render 工程 成片.mp4 [素材目录] | check 工程'
function save(file: string, result: unknown) {
  if (!file?.toLowerCase().endsWith('.json')) throw Error('输出工程或风格须使用新的 .json 路径')
  writeOnce(file, json(result))
}
function audit(m: Film, path: string) {
  const probe = JSON.parse(
    execFileSync(
      'ffprobe',
      ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', path],
      { encoding: 'utf8' },
    ),
  )
  const v = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'video')
  const a = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'audio')
  const [w, h] = dimensions(m.style),
    frames = durationFrames(m)
  const audio =
    !!m.voice?.gain ||
    m.clips.some((c) => c.gain && m.sources.find((s) => s.file === c.source)?.audio)
  if (
    !v ||
    v.width !== w ||
    v.height !== h ||
    Number(v.nb_read_frames) !== frames ||
    v.codec_name !== 'h264' ||
    !!a !== audio ||
    (a && (a.codec_name !== 'aac' || Math.abs(Number(a.duration) - frames / FPS) > 0.09))
  )
    throw Error('时长、音轨或画面规格检查失败')
  return { frames, seconds: frames / FPS, width: w, height: h, audio: a?.codec_name ?? null }
}
function selectedKit(key?: string) {
  const id = key ?? process.env.STUDIO_PROJECT ?? 'punchline@1.1.0'
  const r = process.env.STUDIO_LIBRARY
    ? load(resolve(process.env.STUDIO_LIBRARY), id)
    : catalog().find((x) => x.bundle.project.id === id)
  if (!r) throw Error('缺少元素库 ' + id + '，请用 STUDIO_LIBRARY 指向对应项目库')
  return r
}
async function run(request: Request, paths: string[], target?: string) {
  if (!paths.length) throw Error(help)
  for (const p of paths) if (!existsSync(p)) throw Error('找不到素材 ' + p + '，请传入素材目录')
  const dir = mkdtempSync(join(tmpdir(), 'local-film-'))
  try {
    const home = join(dir, 'index.html')
    const kit = selectedKit(request.film ? filmSpec.parse(request.film).kit?.project : undefined)
    writeFileSync(home, await filmPage(kit))
    const browser = await chromium.launch({
      headless: true,
      channel: process.env.CHROME_PATH ? undefined : 'chrome',
      executablePath: process.env.CHROME_PATH,
    })
    try {
      const page = await browser.newPage({ acceptDownloads: true })
      await page.goto(pathToFileURL(home).href)
      await page.setInputFiles(
        '#bridge',
        paths.map((path) => resolve(path)),
      )
      const download = target ? page.waitForEvent('download', { timeout: 0 }) : undefined
      download?.catch(() => {})
      const result = await page.evaluate(async (req) => {
        const w = window as unknown as {
          filmAgent: (r: Request, files: File[]) => Promise<unknown>
        }
        return await w.filmAgent(
          req,
          Array.from(document.querySelector<HTMLInputElement>('#bridge')!.files!),
        )
      }, request)
      if (target && download) {
        const tmp = target + '.' + randomUUID() + '.partial'
        try {
          await (await download).saveAs(tmp)
          const stats = audit(filmSpec.parse(request.film), tmp)
          linkSync(tmp, target)
          return { file: target, ...stats }
        } finally {
          if (existsSync(tmp)) unlinkSync(tmp)
        }
      }
      return result
    } finally {
      await browser.close()
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export async function filmCLI(args: string[]) {
  const [op, a, b, c, d] = args
  if (!op || !a) throw Error(help)
  if (op === 'studio') {
    const kit = selectedKit(a)
    if (!b?.endsWith('.html')) throw Error('请提供新的 HTML 输出路径')
    writeOnce(b, await filmPage(kit))
    return { file: b, kit: kit.bundle.project.id }
  }
  if (op === 'index') return run({ op }, args.slice(1))
  if (op === 'tracks') {
    let data
    if (a.toLowerCase().endsWith('.json')) {
      const m = filmSpec.parse(read(a))
      const kit = selectedKit(m.kit?.project)
      if (m.kit && m.kit.release !== kit.release) throw Error('项目元素库版本不一致')
      const style = kit.bundle.style
      if (style.layout !== 'variety') throw Error('当前项目缺少元素库')
      data = projectTracks(m, style.assets)
    } else data = tracksSpec.parse(await run({ op }, c ? [a, c] : [a]))
    save(b, data)
    return { tracks: b, frames: data.frames, events: data.events.length, step: data.step }
  }
  if (op === 'learn') {
    if (a.toLowerCase().endsWith('.json')) {
      const input = read(a)
      const tracks = (input as { format?: string })?.format === 'edit-tracks/1'
      const style = tracks
        ? styleFromTracks(tracksSpec.parse(input))
        : fromFilm(filmSpec.parse(input))
      save(b, style)
      return { style, source: tracks ? 'tracks' : 'film' }
    }
    const report = (await run({ op }, [a])) as { style: unknown }
    save(b, styleSpec.parse(report.style))
    return report
  }
  if (op === 'init') {
    const m = filmSpec.parse(await run({ op }, args.slice(2)))
    save(a, m)
    return { project: a, seconds: durationFrames(m) / FPS, clips: m.clips.length }
  }
  const m = filmSpec.parse(read(a))
  const probe = async (paths: string[]): Promise<Source[]> =>
    sourceSpec.array().parse(await run({ op: 'probe' }, paths))
  const at = (index = '1') => {
    const clip = m.clips[Number(index) - 1]
    if (!clip) throw Error('请选择从 1 开始的镜头序号')
    return clip
  }
  if (op === 'anchors') {
    const scenes = m.clips.flatMap((clip, i) =>
      clip.scene
        ? [{ index: i + 1, id: clip.id, in: clip.in, out: clip.out, ...anchors(clip.scene) }]
        : [],
    )
    save(b, { format: 'kino-traces/1', scenes })
    return { file: b, scenes: scenes.length }
  }
  if (op === 'prepare') {
    if (!['metal', 'canvas'].includes(c)) throw Error('请选择 metal 或 canvas')
    if (resolve(dirname(a)) !== resolve(dirname(b))) throw Error('请把底片工程保存在原素材目录')
    const result = await prepare(m, dirname(a), c as 'metal' | 'canvas', probe)
    save(b, result.film)
    return { project: b, engine: c, plates: result.stats }
  }
  if (op === 'pattern') {
    const count = applyPattern(at(c), m.style)
    save(b, filmSpec.parse(m))
    return { project: b, applied: count }
  }
  if (op === 'scene') {
    const clip = at(args[5])
    if (!b || !c || !d) throw Error(help)
    if (resolve(dirname(a)) !== resolve(dirname(b))) throw Error('请将主体图片放到工程素材目录')
    const [image] = await probe([b])
    if (image.kind !== 'image') throw Error('请提供主体图片')
    const exists = m.sources.find((src) => src.file === image.file)
    if (exists && exists.fingerprint !== image.fingerprint) throw Error('主体图片与已有素材同名')
    const original = structuredClone(clip)
    unbake(clip)
    if (clip.source === image.file) throw Error('主体图片不能与底图相同')
    const spec =
      c === 'auto'
        ? {
            target: await run({ op: 'locate', offset: clip.in, frames: clip.out - clip.in }, [
              join(dirname(a), clip.source),
              b,
            ]),
          }
        : read(c)
    if (c === 'auto' && !(spec as { target: unknown }).target) {
      m.clips[m.clips.indexOf(clip)] = original
      save(d, m)
      return { project: d, applied: false, reason: '找不到稳定且唯一的落点，已保留原镜头' }
    }
    if (!exists) m.sources.push(image)
    bindClip(clip, { ...(spec as object), image: image.file }, m.style, !clip.layers.length)
    save(d, filmSpec.parse(m))
    return { project: d, applied: true, frames: clip.scene!.frames, follow: clip.layers.length }
  }
  if (op === 'check')
    return {
      project: a,
      seconds: durationFrames(m) / FPS,
      clips: m.clips.length,
      subtitles: m.subtitles.length,
      style: m.style.name,
    }
  if (op === 'apply' || op === 'srt') {
    if (op === 'apply') m.style = styleSpec.parse(read(b))
    else m.subtitles = parseSrt(readFileSync(b, 'utf8'))
    save(c, filmSpec.parse(m))
    return { project: c }
  }
  if (op !== 'render' && op !== 'rough' && op !== 'speech') throw Error(help)
  const dir = resolve((op === 'rough' ? d : c) ?? dirname(a))
  const paths = m.sources.map((x) => join(dir, x.file))
  if (op === 'render') {
    if (!b?.toLowerCase().endsWith('.mp4') || existsSync(b))
      throw Error('请指定未使用的 MP4 输出路径')
    return run({ op, film: m }, paths, b)
  }
  const next = filmSpec.parse(
    await run({ op, film: m, seconds: op === 'rough' ? Number(b) : undefined }, paths),
  )
  const name = op === 'rough' ? c : b
  save(name, next)
  return { project: name, seconds: durationFrames(next) / FPS, clips: next.clips.length }
}
