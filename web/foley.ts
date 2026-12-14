// Deterministic noise transients. The preview and muxer read the same stereo samples.
import { RATE, perFrame, type FilmStyle, type Clip } from '../src/film.ts'
import { soundCue } from '../src/stage.ts'
import type { Foley } from '../src/direction.ts'
const cache = new Map<Foley, Float32Array>()
function make(sound: Foley, frames: number) {
  const old = cache.get(sound)
  if (old) return old
  const data = new Float32Array(frames * perFrame)
  let seed = 817513
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1
  const burst = (time: number, vol: number, decay: number, filter: number, rise = 0.002) => {
    let low = 0
    const start = Math.round(RATE * time)
    for (let j = start; j < data.length; j++) {
      const t = (j - start) / RATE
      low += (noise() - low) * filter
      data[j] += low * vol * Math.min(1, t / rise) * Math.exp(-t / decay)
    }
  }
  switch (sound) {
    case 'stamp':
      burst(0.001, 2.7, 0.06, 0.028)
      burst(0.002, 0.63, 0.011, 0.49)
      burst(0.048, 0.58, 0.035, 0.055)
      break
    case 'shutter':
      burst(0.001, 0.83, 0.016, 0.68)
      burst(0.034, 1.36, 0.029, 0.11)
      burst(0.121, 0.63, 0.024, 0.43)
      break
    case 'paper':
      for (let k = 0; k < 36; k++) burst(0.01 + k * 0.008, 0.055 + noise() * 0.04, 0.019, 0.59)
      burst(0.001, 0.77, 0.104, 0.13, 0.062)
      break
    case 'pop':
      burst(0.001, 2.05, 0.034, 0.08)
      burst(0.029, 0.43, 0.01, 0.39)
      break
    case 'swipe':
      burst(0.001, 1.49, 0.058, 0.1, 0.08)
      burst(0.07, 0.25, 0.042, 0.44, 0.031)
      break
    case 'tap':
      burst(0.001, 0.62, 0.011, 0.66)
      burst(0.009, 1.04, 0.022, 0.08)
      break
    case 'hush':
      burst(0.001, 1.86, 0.111, 0.035, 0.121)
      break
  }
  for (let j = 0; j < data.length; j++) data[j] *= Math.min(1, (data.length - j) / 480)
  cache.set(sound, data)
  return data
}
export function addFoley(dest: AudioBuffer, s: FilmStyle, c: Clip, at: number) {
  const t = soundCue(s, c)
  if (!t) return
  const src = make(t.sound, t.end - t.hit)
  const offset = (at - t.hit) * perFrame
  for (let ch = 0; ch < dest.numberOfChannels; ch++) {
    const buf = dest.getChannelData(ch)
    for (
      let j = Math.max(0, -offset);
      j < Math.min(buf.length, src.length - offset, (t.to - at) * perFrame);
      j++
    ) {
      const i = j + offset
      const pan = t.sound === 'swipe' ? (i / src.length - 0.5) * 1.4 : 0
      buf[j] += t.gain * src[i] * (1 + (ch ? pan : -pan))
    }
  }
}
