import { locateImage } from './find.ts'
import { addMatch } from '../src/tracks.ts'
import { type Film, filmSpec, beforeRough, styleSpec, message, newFilm } from '../src/film.ts'
import { roughCut, spokenRanges, type Sample } from '../src/analysis.ts'
import { closeMedia, inspect, analyse, levels, type Media } from './media.ts'
import { checkSources, exportFilm } from './export-film.ts'
import type { Bundle } from '../src/model.ts'

export function download(data: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
export async function importFiles(files: File[], existing: Media = new Map()) {
  const pool: Media = new Map()
  try {
    for (const file of files) {
      if (pool.has(file.name) || existing.has(file.name))
        throw Error('文件名重复，请区分同名文件 ' + file.name)
      pool.set(file.name, await inspect(file))
    }
    return pool
  } catch (e) {
    for (const entry of pool.values()) closeMedia(entry)
    throw e
  }
}
export async function rough(m: Film, media: Media, seconds: number, progress: (n: number) => void) {
  beforeRough(m)
  const stats = new Map<string, Sample[]>()
  const sources = m.sources.filter(
    (x) => x.kind === 'video' && m.clips.some((c) => c.source === x.file),
  )
  for (const [i, v] of sources.entries()) {
    const result = await analyse(media.get(v.file)!, (p) => progress((i + p) / sources.length))
    stats.set(v.file, result.samples)
  }
  return roughCut(m, stats, seconds)
}
export type Request = {
  offset?: number
  frames?: number
  op: 'probe' | 'locate' | 'init' | 'learn' | 'tracks' | 'render' | 'rough' | 'speech' | 'index'
  film?: unknown
  seconds?: number
  style?: unknown
}
export function agent(kit: Bundle, release: string) {
  return async (r: Request, files: File[]) => {
    const media = await importFiles(files)
    try {
      const first = media.values().next().value
      if (!first) throw Error('请指定媒体')
      if (r.op === 'tracks' || r.op === 'locate') {
        const image = [...media.values()][1]
        if (r.op === 'locate')
          return await locateImage(first, image, r.offset ?? 0, r.frames ?? first.info.frames)
        const t = (await analyse(first, undefined, true)).tracks!
        if (!image || first.image) return t
        const path = await locateImage(first, image, 0, first.info.frames, true)
        return path
          ? addMatch(
              t,
              path,
              (first.info.width * image.info.height) / (first.info.height * image.info.width),
            )
          : t
      }
      if (r.op === 'learn') return (await analyse(first)).report
      if (r.op === 'probe') return Array.from(media.values(), (v) => v.info)
      if (r.op === 'index') {
        const all = []
        for (const item of media.values())
          all.push({
            source: item.info,
            analysis: item.info.kind === 'video' ? (await analyse(item)).report : null,
          })
        return all
      }
      if (r.op === 'init')
        return {
          kit: { project: kit.project.id, release },
          ...newFilm(
            [...media.values()].map((x) => x.info),
            r.style ? styleSpec.parse(r.style) : undefined,
          ),
        }
      const m = filmSpec.parse(r.film)
      if (m.kit && m.kit.release !== release) throw Error('工程所需的元素库版本与当前不一致')
      checkSources(m, media)
      if (r.op === 'speech') return await speech(m, media, () => {})
      if (r.op === 'rough') return await rough(m, media, r.seconds!, () => {})
      const data = await exportFilm(m, media, kit, () => {})
      download(data, 'edit.mp4')
      return { size: data.size }
    } catch (e) {
      throw Error(message(e))
    } finally {
      for (const v of media.values()) closeMedia(v)
    }
  }
}

export async function speech(m: Film, media: Media, progress: (n: number) => void) {
  beforeRough(m)
  const clips = []
  let anyAudio = false
  for (const [i, c] of m.clips.entries()) {
    const v = media.get(c.source)!
    if (!v.audio || c.gain === 0) clips.push(c)
    else {
      anyAudio = true
      const spans = spokenRanges(await levels(v, c.in, c.out))
      // A silent clip may carry an important screen action. Keep it in the absence of speech evidence.
      if (!spans.length) clips.push(c)
      for (const [j, s] of spans.entries()) {
        clips.push({
          ...c,
          in: c.in + s.start,
          out: c.in + s.end,
          id: j ? crypto.randomUUID() : c.id,
          highlight: j ? '' : c.highlight,
          transition: j ? null : c.transition,
        })
      }
    }
    progress((i + 1) / m.clips.length)
  }
  if (!anyAudio) throw Error('镜头没有可用的原声，请选择按节奏选段')
  return filmSpec.parse({ ...m, clips })
}
