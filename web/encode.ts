import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } from 'mediabunny'
import type { Bundle, Copy } from '../src/model.ts'
import { draw } from './draw.ts'
export async function mp4(b: Bundle, copy: Copy, progress: (fraction: number) => void) {
  const { fps, frames } = b.recipe
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 720
  const opts = { bitrate: 4_000_000, width: canvas.width, height: canvas.height }
  if (!(await canEncodeVideo('avc', opts)))
    throw Error('当前浏览器无法导出 H.264，请用新版 Chrome 打开。')
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  })
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate: opts.bitrate })
  output.addVideoTrack(source, { frameRate: fps })
  await output.start()
  try {
    for (let i = 0; i < frames; i++) {
      draw(canvas, b, copy, i)
      await source.add(i / fps, 1 / fps)
      progress((i + 1) / frames)
    }
    source.close()
    await output.finalize()
    return new Blob([output.target.buffer!], { type: 'video/mp4' })
  } catch (e) {
    if (output.state === 'started') await output.cancel()
    throw e
  }
}
