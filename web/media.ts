import { Input, ALL_FORMATS, BlobSource, CanvasSink, AudioBufferSink } from 'mediabunny'
import { type Source, type FilmStyle, FPS } from '../src/film.ts'
import { RegionTracker } from '../src/regions.ts'
import { Observer } from '../src/analysis.ts'

export type Footage = {
  info: Source
  file: File
  start: number
  url: string
  input?: Input
  video?: CanvasSink
  audio?: AudioBufferSink
  image?: ImageBitmap
}
export type Media = Map<string, Footage>
export function closeMedia(asset: Footage) {
  asset.image?.close()
  asset.input?.dispose()
  URL.revokeObjectURL(asset.url)
}
async function fingerprint(f: File) {
  const bytes = await new Blob([String(f.size), f.slice(0, 65536), f.slice(-65536)]).arrayBuffer()
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, '0')).join('')
}
export async function inspect(file: File): Promise<Footage> {
  const base = { file: file.name, fingerprint: await fingerprint(file) }
  if (/^image\//.test(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name)) {
    const image = await createImageBitmap(file)
    return {
      file,
      start: 0,
      url: URL.createObjectURL(file),
      image,
      info: {
        ...base,
        kind: 'image',
        frames: 4 * FPS,
        width: image.width,
        height: image.height,
        audio: false,
      },
    }
  }
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const [v, a] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()])
    const t = v ?? a
    if (!t) throw Error('没有可用的音视频轨道')
    const [start, end, readable, sound] = await Promise.all([
      t.getFirstTimestamp(),
      t.computeDuration(),
      t.canDecode(),
      a?.canDecode(),
    ])
    if (!readable || (a && !sound)) throw Error('浏览器不支持该编码，请先转成 H.264 / AAC')
    const frames = Math.round((end - start) * FPS)
    if (!Number.isFinite(frames) || frames < 1) throw Error('素材时长无效')
    return {
      file,
      input,
      start,
      url: URL.createObjectURL(file),
      video: v ? new CanvasSink(v, { poolSize: 2 }) : undefined,
      audio: a ? new AudioBufferSink(a) : undefined,
      info: {
        ...base,
        kind: v ? 'video' : 'voice',
        width: v?.displayWidth ?? 0,
        height: v?.displayHeight ?? 0,
        frames,
        audio: !!a,
      },
    }
  } catch (e) {
    input.dispose()
    throw Error(file.name + ' · ' + (e as Error).message)
  }
}
export async function still(a: Footage, frame: number) {
  if (a.image) return a.image
  const v = await a.video?.getCanvas(a.start + frame / FPS)
  if (!v) throw Error('无法读取画面 ' + a.file.name)
  return v.canvas
}
export async function analyse(a: Footage, progress: (v: number) => void = () => {}, track = false) {
  const { width, height, frames } = a.info
  if (!width) throw Error('请选择参考视频或参考图片')
  const ratio: FilmStyle['ratio'] = width === height ? '1:1' : width < height ? '9:16' : '16:9'
  const w = 128,
    h = Math.round(128 * (ratio === '1:1' ? 1 : ratio === '16:9' ? 9 / 16 : 16 / 9))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const obs = new Observer()
  const tracker = track ? new RegionTracker() : null
  function add(img: CanvasImageSource, t: number) {
    ctx.drawImage(img, 0, 0, w, h)
    const pixels = ctx.getImageData(0, 0, w, h).data
    obs.add(t, pixels, w, h)
    tracker?.add(Math.round(t * FPS), pixels, w, h)
  }
  if (a.image) add(a.image, 0)
  else {
    const track = await a.input!.getPrimaryVideoTrack()
    const sink = new CanvasSink(track!, { width: w, height: h, fit: 'fill', poolSize: 2 })
    const count = Math.min(480, Math.ceil(frames / 4))
    const times = Array.from(
      { length: count },
      (_, i) => a.start + Math.floor((i * frames) / count) / FPS,
    )
    let i = 0
    for await (const shot of sink.canvasesAtTimestamps(times)) {
      if (shot) add(shot.canvas, times[i] - a.start)
      i++
      if (i % 8 === 0) progress(i / count)
    }
  }
  if (!obs.samples.length) throw Error('参考片没有可用画面')
  const report = obs.finish(frames / FPS, ratio)
  const tracks = tracker?.result(
    report.style,
    frames,
    report.cuts,
    a.info.audio,
    obs.samples.map((s) => s.change),
  )
  if (tracks && a.image) {
    tracks.frames = 1
    tracks.step = 0
    tracks.events = [
      {
        lane: 'picture',
        from: 0,
        to: null,
        label: '静态参考图',
        origin: 'observation',
        evidence: '一张图片不能确定动作时长',
        motion: '',
        rule: '',
        use: false,
      },
    ]
  }
  return { report, samples: obs.samples, tracks }
}

export async function levels(a: Footage, from: number, to: number) {
  if (!a.audio) throw Error('素材没有音轨')
  const start = a.start + from / FPS
  const sum = new Float64Array(to - from),
    count = new Uint32Array(to - from)
  for await (const s of a.audio.buffers(start, a.start + to / FPS)) {
    for (let ch = 0; ch < s.buffer.numberOfChannels; ch++) {
      const data = s.buffer.getChannelData(ch)
      for (let i = 0; i < data.length; i++) {
        const frame = Math.floor((s.timestamp - start + i / s.buffer.sampleRate) * FPS)
        if (frame >= 0 && frame < sum.length) {
          sum[frame] += data[i] * data[i]
          count[frame]++
        }
      }
    }
  }
  return Float32Array.from(sum, (v, i) => Math.sqrt(v / Math.max(1, count[i])))
}
