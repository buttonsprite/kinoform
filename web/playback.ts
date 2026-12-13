import { compositor } from './composite.ts'
import { type Film, timeline, durationFrames, FPS, locate } from '../src/film.ts'
import type { Bundle } from '../src/model.ts'
import { still, type Media } from './media.ts'

export class Player {
  canvas: HTMLCanvasElement
  picture = document.createElement('video')
  talk = document.createElement('audio')
  paint: ReturnType<typeof compositor>
  frame = 0
  running = false
  generation = 0
  animation = 0
  media: Media
  tick: (frame: number) => void
  fault: (e: unknown) => void
  constructor(
    canvas: HTMLCanvasElement,
    kit: Bundle,
    media: Media,
    tick: (frame: number) => void,
    fault: (e: unknown) => void,
  ) {
    this.canvas = canvas
    this.media = media
    this.paint = compositor(canvas, kit, media)
    this.picture.playsInline = true
    this.tick = tick
    this.fault = fault
  }
  stop() {
    this.running = false
    this.generation++
    this.picture.pause()
    this.talk.pause()
    cancelAnimationFrame(this.animation)
    this.tick(this.frame)
  }
  async seek(m: Film, target: number) {
    this.stop()
    const gen = this.generation
    const total = durationFrames(m),
      frame = Math.max(0, Math.min(total - 1, Math.round(target)))
    this.frame = frame
    this.tick(frame)
    const { i, c, start } = locate(m, frame),
      a = this.media.get(c.source)!
    try {
      const img = await still(a, c.in + frame - start)
      if (gen === this.generation)
        this.paint(m, i, frame, start, total, img, a.info.width, a.info.height)
    } catch (e) {
      if (gen === this.generation) this.fault(e)
    }
  }
  async play(m: Film) {
    if (this.running) {
      await this.seek(m, this.frame)
      return
    }
    const total = durationFrames(m)
    if (this.frame >= total - 1) this.frame = 0
    this.running = true
    const gen = ++this.generation
    this.tick(this.frame)
    const spans = timeline(m)
    const current = () => gen === this.generation
    const run = async (index: number) => {
      if (!current()) return
      const { c, i, start, end } = spans[index],
        a = this.media.get(c.source)!
      const base = this.frame
      const setup = async (el: HTMLMediaElement, src: string, position: number, volume: number) => {
        if (el.src !== src) el.src = src
        el.volume = Math.min(1, volume)
        el.muted = !volume
        el.currentTime = position
        await el.play()
        if (!current() && !this.running) el.pause()
      }
      try {
        const jobs = []
        if (a.video) jobs.push(setup(this.picture, a.url, (c.in + base - start) / FPS, c.gain))
        if (m.voice && base < this.media.get(m.voice.source)!.info.frames)
          jobs.push(setup(this.talk, this.media.get(m.voice.source)!.url, base / FPS, m.voice.gain))
        await Promise.all(jobs)
        if (!current()) return
        const since = performance.now()
        const update = (ts: number) => {
          if (!current()) return
          const frame = a.video
            ? start + Math.floor(this.picture.currentTime * FPS) - c.in
            : base + Math.floor(((ts - since) * FPS) / 1000)
          if (frame >= end || (a.video && this.picture.ended)) {
            this.picture.pause()
            this.talk.pause()
            if (end >= total) void this.seek(m, total - 1)
            else {
              this.frame = end
              void run(i + 1)
            }
            return
          }
          this.frame = Math.min(end - 1, Math.max(frame, base))
          this.paint(
            m,
            i,
            this.frame,
            start,
            total,
            a.image ?? this.picture,
            a.info.width,
            a.info.height,
          )
          this.tick(this.frame)
          this.animation = requestAnimationFrame(update)
        }
        this.animation = requestAnimationFrame(update)
      } catch (e) {
        if (current()) {
          this.stop()
          this.fault(e)
        }
      }
    }
    await run(locate(m, this.frame).i)
  }
}
