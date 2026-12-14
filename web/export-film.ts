import { joinSound } from '../src/joins.ts'
import { addJoinSound } from './foley.ts'
import { heldFrames } from './composite.ts'
import { soundCue } from '../src/stage.ts'
import { addFoley } from './foley.ts'
import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  canEncodeVideo,
  canEncodeAudio,
  AudioBufferSource,
} from 'mediabunny'
import {
  FPS,
  perFrame,
  RATE,
  dimensions,
  filmSpec,
  timeline,
  durationFrames,
  type Film,
} from '../src/film.ts'
import { compositor } from './composite.ts'
import type { Media, Footage } from './media.ts'
import type { Bundle } from '../src/model.ts'

// Decode only the current interval, preserving gaps, source offsets and the output sample clock.
async function addSound(dest: AudioBuffer, source: Footage, from: number, gain: number) {
  if (!source.audio || !gain || from >= source.info.frames) return
  const start = from / FPS + source.start
  for await (const part of source.audio.buffers(start, start + dest.duration)) {
    const buf = part.buffer,
      first = Math.round((part.timestamp - start) * RATE)
    const limit = Math.min(dest.length, first + Math.round(buf.duration * RATE))
    for (let ch = 0; ch < 2; ch++) {
      const input = buf.getChannelData(Math.min(ch, buf.numberOfChannels - 1)),
        output = dest.getChannelData(ch)
      const step = buf.sampleRate / RATE
      for (let n = Math.max(0, first); n < limit; n++) {
        const u = (n - first) * step,
          idx = Math.floor(u),
          frac = u - idx
        const a = input[idx] ?? 0,
          b = input[idx + 1] ?? a
        output[n] += (a + (b - a) * frac) * gain
      }
    }
  }
}
export function checkSources(m: Film, media: Media) {
  for (const ref of m.sources) {
    const real = media.get(ref.file)?.info
    if (
      !real ||
      real.fingerprint !== ref.fingerprint ||
      real.kind !== ref.kind ||
      real.frames !== ref.frames ||
      ref.audio !== real.audio ||
      ref.width !== real.width ||
      ref.height !== real.height
    )
      throw Error('原文件缺失或已变更 ' + ref.file)
  }
}
export async function exportFilm(
  m: Film,
  media: Media,
  kit: Bundle,
  progress: (p: number) => void,
  signal?: AbortSignal,
) {
  m = filmSpec.parse(m)
  checkSources(m, media)
  const total = durationFrames(m)
  const canvas = document.createElement('canvas'),
    [width, height] = dimensions(m.style)
  canvas.width = width
  canvas.height = height
  const paint = compositor(canvas, kit, media)
  const held = heldFrames(kit, media)
  const opts = { bitrate: 5_000_000, width, height }
  const voice = m.voice ? media.get(m.voice.source) : undefined
  const audible =
    m.clips.some((_, i) => joinSound(m, i)) ||
    m.clips.some((c) => soundCue(m.style, c)) ||
    m.clips.some((c) => c.takes?.some((t) => t.gain)) ||
    !!m.voice?.gain ||
    m.clips.some((c) => c.gain > 0 && media.get(c.source)!.audio)
  const [supportsVideo, supportsAudio] = await Promise.all([
    canEncodeVideo('avc', opts),
    audible
      ? canEncodeAudio('aac', { sampleRate: RATE, numberOfChannels: 2, bitrate: 160000 })
      : true,
  ])
  if (!supportsVideo || !supportsAudio)
    throw Error('浏览器不支持 H.264 或 AAC 编码，请使用本机 Chrome，不会丢弃原声')
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const picture = new CanvasSource(canvas, { codec: 'avc', bitrate: opts.bitrate })
  const sound = audible ? new AudioBufferSource({ codec: 'aac', bitrate: 160000 }) : null
  output.addVideoTrack(picture, { frameRate: FPS })
  if (sound) output.addAudioTrack(sound)
  await output.start()
  try {
    for (const { i, c, start, end } of timeline(m)) {
      const outgoing = await held(m, i, start, total)
      const join = joinSound(m, i)
      const source = media.get(c.source)!
      function* offsets() {
        for (let n = 0; n < end - start; n++) yield source.start + (c.in + n) / FPS
      }
      const sequence = source.video?.canvasesAtTimestamps(offsets())
      try {
        for (let pos = start; pos < end; pos++) {
          signal?.throwIfAborted()
          const n = pos - start
          if (sound && n % FPS === 0) {
            const length = Math.min(FPS, end - pos) * perFrame
            const samples = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: RATE })
            await addSound(samples, source, c.in + n, c.gain)
            if (voice) await addSound(samples, voice, pos, m.voice!.gain)
            for (const take of c.takes ?? []) {
              const lo = Math.max(n, take.from),
                hi = Math.min(n + length / perFrame, take.to)
              if (hi <= lo || !take.gain) continue
              const block = new AudioBuffer({
                length: (hi - lo) * perFrame,
                numberOfChannels: 2,
                sampleRate: RATE,
              })
              await addSound(block, media.get(take.file)!, take.start + lo - take.from, take.gain)
              for (let channel = 0; channel < 2; channel++) {
                const dest = samples.getChannelData(channel),
                  source = block.getChannelData(channel)
                for (let i = 0; i < source.length; i++) dest[(lo - n) * perFrame + i] += source[i]
              }
            }
            addFoley(samples, m.style, c, n)
            if (join && n < join.frames + join.start)
              addJoinSound(samples, join, m.style.direction!.audio.gain, n)
            for (let ch = 0; ch < 2; ch++) {
              const buffer = samples.getChannelData(ch)
              for (let j = 0; j < length; j++) buffer[j] = Math.max(-1, Math.min(1, buffer[j]))
            }
            await sound.add(samples)
          }
          const img = source.image ?? (await sequence!.next()).value?.canvas
          if (!img) throw Error('无法解码 ' + c.source + ' 第 ' + (c.in + n) + ' 帧')
          paint(m, i, pos, start, total, img, source.info.width, source.info.height, outgoing)
          await picture.add(pos / FPS, 1 / FPS)
          progress((pos + 1) / total)
        }
      } finally {
        await sequence?.return()
      }
    }
    picture.close()
    sound?.close()
    await output.finalize()
    return new Blob([target.buffer!], { type: 'video/mp4' })
  } catch (e) {
    if (output.state === 'started') await output.cancel()
    throw e
  }
}
