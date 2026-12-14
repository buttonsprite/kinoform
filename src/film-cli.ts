import { joinSound } from './joins.ts'
import { modes } from './direction.ts'
import { preset, stage, soundCue } from './stage.ts'
import { z } from 'zod'
import { blankStyle } from './film.ts'
import { lstatSync } from 'node:fs'
import { cutSpec, dependencies, assemble } from './cut.ts'
import { apple, textTracks } from './recognize.ts'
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
  'film preset comedy|case|chapter|rush 风格.json | film assemble 剪法.json 新工程.json | portable 工程.json 便携.html | stills 连续帧.json 轨道.json | ocr 视频 轨道.json [间隔帧] | transcribe 文稿.json 声音… | scene 工程 图片 auto或落点.json 新工程 [镜头序号] | anchors 工程 位置.json | prepare 工程 新工程 metal或canvas | pattern 工程 新工程 [镜头序号] | film studio 项目@版本 输出.html | init 工程.json 素材… | index 素材… | tracks 参考.mp4 参考.tracks.json | learn 参考.mp4 风格.json | apply 工程 风格 新工程 | srt 工程 字幕 新工程 | rough 工程 秒数 新工程 [素材目录] | speech 工程 新工程 [素材目录] | render 工程 成片.mp4 [素材目录] | check 工程'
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
    m.clips.some((_, i) => joinSound(m, i)) ||
    m.clips.some((c) => soundCue(m.style, c)) ||
    m.clips.some((c) => c.takes?.some((t) => t.gain)) ||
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
  if (op === 'preset') {
    const mode = z.enum(modes).parse(a)
    save(b, preset(mode))
    return { style: b, mode }
  }
  if (op === 'transcribe') {
    if (!b) throw Error(help)
    const files = apple(
      'transcribe',
      args.slice(2).map((x) => resolve(x)),
    )
    save(a, { format: 'kino-speech/1', files })
    return { transcript: a, count: files.length }
  }
  if (op === 'stills') {
    const input = z
      .strictObject({
        fps: z.literal(24),
        offset: z.int().nonnegative().default(0),
        frames: z.int().positive(),
        ratio: z.enum(['16:9', '9:16', '1:1']).default('16:9'),
        shots: z.array(z.int().nonnegative()).default([]),
        samples: z
          .array(z.strictObject({ at: z.int().nonnegative(), file: sourceSpec.shape.file }))
          .min(1)
          .max(600),
      })
      .parse(read(a))
    const { frames, offset, samples } = input
    const shots = [0, ...input.shots]
    for (const times of [shots, samples.map((s) => s.at)])
      if (times.some((t, i) => t >= frames || (i && t <= times[i - 1])))
        throw Error('采样时间和切点应递增且在区间内')
    const gaps = samples
      .slice(1)
      .map((s, i) => s.at - samples[i].at)
      .sort((a, b) => a - b)
    const step = gaps[Math.floor(gaps.length / 2)] ?? 1
    const tracks = tracksSpec.parse({
      format: 'edit-tracks/1',
      fps: 24,
      frames,
      offset,
      step,
      style: { ...blankStyle(), ratio: input.ratio },
      events: shots.map((from, i) => ({
        label: '参考区间 ' + (i + 1),
        lane: 'picture',
        origin: 'observation',
        from,
        to: shots[i + 1] ?? frames,
        evidence: '按提供的参考区间和切点划分',
      })),
    })
    const rows = apple('read-text', [
      '--stills',
      ...samples.flatMap((s) => [String(s.at), resolve(dirname(a), s.file)]),
    ])
    const out = textTracks(tracks, rows, step)
    save(b, out)
    return { tracks: b, frames, events: out.events.length, samples: samples.length }
  }
  if (op === 'ocr') {
    const tracks = tracksSpec.parse(await run({ op: 'tracks' }, [a]))
    const step = c === undefined ? Math.max(6, Math.ceil(tracks.frames / 40)) : Number(c)
    if (!Number.isSafeInteger(step) || step < 1 || Math.ceil(tracks.frames / step) > 600)
      throw Error('请增大采样间隔，最多检查 600 个时间点')
    const samples = apple('read-text', [resolve(a), '0', String(tracks.frames), String(step)])
    const out = textTracks(tracks, samples, step)
    save(b, out)
    return { tracks: b, frames: out.frames, events: out.events.length, interval: step }
  }
  if (op === 'assemble') {
    const data = cutSpec.parse(read(a)),
      files = dependencies(data).map((f) => resolve(dirname(a), f))
    const sources = sourceSpec.array().parse(await run({ op: 'probe' }, files))
    const k = selectedKit()
    const movie = assemble(data, sources, { project: k.bundle.project.id, release: k.release })
    save(b, movie)
    return {
      project: b,
      clips: movie.clips.length,
      seconds: durationFrames(movie) / FPS,
      subtitles: movie.subtitles.length,
    }
  }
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
  if (op === 'portable') {
    if (!b?.toLowerCase().endsWith('.html')) throw Error('输出文件须为 .html')
    const kit = selectedKit(m.kit?.project)
    if (m.kit && m.kit.release !== kit.release) throw Error('元素库版本不一致')
    const names = new Set(
      m.clips.flatMap((c) => [
        c.source,
        c.scene?.image,
        c.scene?.plate?.background,
        ...(c.graphics ?? []).map((g) => g.image),
        ...(c.takes ?? []).map((t) => t.file),
      ]),
    )
    if (m.voice) names.add(m.voice.source)
    m.sources = m.sources.filter((s) => names.has(s.file))
    const paths = m.sources.map((v) => resolve(dirname(a), v.file))
    let total = 0
    for (const p of paths) {
      const stat = lstatSync(p)
      if (!stat.isFile() || stat.isSymbolicLink()) throw Error('只支持工程目录中的普通文件')
      total += stat.size
    }
    if (total > 96 * 1024 * 1024)
      throw Error('便携网页最多嵌入 96 MiB 原件，请改为工程与素材目录交付')
    const actual = await probe(paths)
    if (JSON.stringify(actual) !== JSON.stringify(m.sources)) throw Error('素材已更改，请重新关联')
    const parts = paths.map((p, i) => [m.sources[i].file, readFileSync(p).toString('base64')])
    const escaped = JSON.stringify({ m, parts }).replaceAll('<', '\\u003c')
    const html = await filmPage(kit)
    const boot =
      '<script>(()=>{const data=' +
      escaped +
      ';const files=data.parts.map(([n,b])=>new File([Uint8Array.from(atob(b),x=>x.charCodeAt(0))],n));workspace.restore(data.m,files).catch(e=>{document.getElementById("feedback").textContent=e.message})})()</script>'
    writeOnce(
      b,
      html.replace('</body>', () => boot + '</body>'),
    )
    return { file: b, media: parts.length, bytes: total }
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
    if (op === 'apply') {
      if (d && d !== '--stage') throw Error('重排请使用 --stage')
      const next = stage(m, styleSpec.parse(read(b)), d === '--stage')
      save(c, next)
      return { project: c, shots: next.clips.length }
    } else m.subtitles = parseSrt(readFileSync(b, 'utf8'))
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
