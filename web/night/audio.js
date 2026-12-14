import { total } from './story.js'
import {
  Output,
  Mp4OutputFormat,
  BufferTarget,
  CanvasSource,
  AudioBufferSource,
  canEncodeVideo,
  canEncodeAudio,
} from 'mediabunny'
const SR = 48000
export function soundEvents(d) {
  const events = []
  const put = (name, sec, ratio, pan) => events.push({ name, sec, gain: ratio, pan })
  if (!d.audio) return events
  let t = 0
  for (const s of d.shots) {
    const len = s.frames / 24
    if (s.place === 'city') {
      if (d.train !== '无列车')
        put('rail', t - 0.06, 0.81, d.train === '反向' ? [0.49, -0.51] : [-0.54, 0.51])
      put('click', t + 0.76, 0.46, 0.08)
      put('pop', t + len * 0.58 - 0.055, 0.26, 0.19)
    }
    if (s.place === 'studio') {
      put('button', t - 0.045, 0.42, -0.12)
      put('type', t + 0.3, 0.285, 0.12)
      put('pop', t + (d.screen === '进度' ? 0.72 : 0.49) * len - 0.08, 0.32, 0.14)
    }
    if (s.place === 'station') {
      if (d.stationTrain && d.train !== '无列车')
        put('rail', t + len * 0.26, 0.6, d.train === '反向' ? [0.4, -0.41] : [-0.44, 0.38])
      put('click', t + 0.74, 0.4, 0)
      if (d.cat) put('pop', t + len * 0.52 - 0.06, 0.33, 0.18)
    }
    t += len
  }
  return events
}
export function mixSound(d, banks, voice) {
  const length = total(d) * 2000
  if (!voice && !d.audio) return null
  const bed = new AudioBuffer({ sampleRate: SR, length, numberOfChannels: 2 })
  function add(a, time, gain, pan, fade = 200) {
    if (!a) return
    let first = Math.round(time * SR)
    for (let k = 0; k < 2; k++) {
      const y = bed.getChannelData(k),
        x = a.getChannelData(Math.min(k, a.numberOfChannels - 1))
      const p0 = Array.isArray(pan) ? pan[0] : pan,
        p1 = Array.isArray(pan) ? pan[1] : pan
      const end = Math.min(x.length, length - first)
      for (let j = Math.max(0, -first); j < end; j++) {
        const u = j / x.length,
          v = p0 + (p1 - p0) * u
        y[first + j] +=
          gain * x[j] * Math.sqrt(1 + (k ? 1 : -1) * v) * Math.min(1, j / fade, (end - j) / fade)
      }
    }
  }
  if (d.audio)
    for (let start = 0; start < length / SR; start += 5.8)
      add(banks.rain, start, { 雨: 1.36, 晴夜: 0.16, 雪: 0.61, 流萤: 0.28 }[d.weather], 0, 9200)
  for (const e of soundEvents(d)) add(banks[e.name], e.sec, e.gain, e.pan, 370)
  if (voice) add(voice, 0, 1, 0, 210)
  let hi = 0
  for (let k = 0; k < 2; k++) for (let v of bed.getChannelData(k)) hi = Math.max(hi, Math.abs(v))
  const gain = Math.min(voice ? 1 : 2.1, 0.9 / Math.max(0.001, hi))
  if (gain !== 1)
    for (let k = 0; k < 2; k++) {
      let ch = bed.getChannelData(k)
      for (let i = 0; i < ch.length; i++) ch[i] *= gain
    }
  return bed
}
export async function movie(d, paint, buf, progress, signal) {
  const cv = document.createElement('canvas')
  cv.width = 1080
  cv.height = 1920
  const draw = paint(cv),
    frames = total(d),
    bitrate = 9_500_000
  if (!(await canEncodeVideo('avc', { width: 1080, height: 1920, bitrate })))
    throw Error('当前设备无法编码 H.264，请在桌面 Chrome 中打开。')
  if (
    buf &&
    !(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: SR, bitrate: 192000 }))
  )
    throw Error('当前设备不能编码 AAC，已保留项目。请使用桌面 Chrome。')
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  })
  const v = new CanvasSource(cv, { codec: 'avc', bitrate })
  const a = buf ? new AudioBufferSource({ codec: 'aac', bitrate: 192000 }) : null
  output.addVideoTrack(v, { frameRate: 24 })
  if (a) output.addAudioTrack(a)
  await output.start()
  try {
    for (let f = 0; f < frames; f++) {
      signal.throwIfAborted()
      if (a && f % 24 === 0) {
        const len = Math.min(24, frames - f) * 2000
        const chunk = new AudioBuffer({ sampleRate: SR, length: len, numberOfChannels: 2 })
        for (let i = 0; i < 2; i++)
          chunk.getChannelData(i).set(buf.getChannelData(i).subarray(2000 * f, 2000 * f + len))
        await a.add(chunk)
      }
      draw(f)
      await v.add(f / 24, 1 / 24)
      if (f % 4 === 0) progress((f + 1) / frames)
    }
    v.close()
    a?.close()
    await output.finalize()
    return new Blob([output.target.buffer], { type: 'video/mp4' })
  } catch (e) {
    if (output.state === 'started') await output.cancel()
    throw e
  }
}

import { Input, ALL_FORMATS, BlobSource, CanvasSink } from 'mediabunny'
export async function screenClip(bytes, mime) {
  const src = new Input({
    source: new BlobSource(new Blob([bytes], { type: mime })),
    formats: ALL_FORMATS,
  })
  try {
    const track = await src.getPrimaryVideoTrack()
    if (!track || !(await track.canDecode())) throw Error('不支持此录屏编码，请选用 H.264 MP4')
    const start = await track.getFirstTimestamp(),
      end = await track.computeDuration()
    const count = Math.min(180, Math.ceil(12 * (end - start)))
    const k = Math.min(450 / track.displayWidth, 306 / track.displayHeight)
    const frames = []
    const sink = new CanvasSink(track, {
      width: Math.max(1, Math.round(track.displayWidth * k)),
      height: Math.max(1, Math.round(track.displayHeight * k)),
      fit: 'contain',
      poolSize: 2,
    })
    for await (const item of sink.canvasesAtTimestamps(
      Array.from({ length: count }, (_, j) => start + j / 12),
    )) {
      if (item) frames.push(await createImageBitmap(item.canvas))
    }
    if (!frames.length) throw Error('读取视频帧失败')
    return { frames }
  } finally {
    src.dispose()
  }
}
