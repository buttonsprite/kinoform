import { template } from '../src/match.ts'
import { type Key } from '../src/scene.ts'
import { type Footage, still } from './media.ts'
import { FPS } from '../src/film.ts'

function raster(img: CanvasImageSource, width: number, height: number) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, width, height)
  return ctx.getImageData(0, 0, width, height)
}
// Decode at most 48 timestamps in a candidate shot. Require the final target to persist.
export async function locateImage(
  bg: Footage,
  subject: Footage,
  start: number,
  frames: number,
  reference = false,
) {
  if (!subject.image || !bg.info.width) throw Error('需要主体图片和背景画面')
  const w = Math.min(320, Math.max(120, Math.round((320 * bg.info.width) / bg.info.height)))
  const h = Math.round((w * bg.info.height) / bg.info.width)
  if (h > 1400 || h < 24) throw Error('请先裁剪过窄的参考画面')
  const find = template(raster(subject.image, 90, 90), subject.info.height / subject.info.width)
  const path: Key[] = []
  let misses = 0
  const count = bg.image ? 1 : Math.min(48, Math.ceil(frames / 3))
  const offsets = Array.from({ length: count }, (_, i) =>
    Math.round((i * (frames - 1)) / Math.max(1, count - 1)),
  )
  const iter = bg.video?.canvasesAtTimestamps(offsets.map((n) => bg.start + (start + n) / FPS))
  try {
    for (const offset of offsets) {
      const image = iter ? (await iter.next()).value?.canvas : await still(bg, start)
      const hit = image && find(raster(image, w, h), offset, reference ? 0.9 : 0.58)
      if (hit) path.push(hit.key)
      else misses++
    }
  } finally {
    await iter?.return()
  }
  if (!path.length || (!bg.image && path.length < Math.min(3, count))) return null
  if (
    !reference &&
    (misses > count * 0.2 ||
      path.at(-1)!.at < frames - 1 - Math.ceil(frames / count) ||
      path.some(
        (p, i) =>
          i > 0 &&
          (Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y) > 0.16 ||
            Math.abs(p.width - path[i - 1].width) > 0.13),
      ))
  )
    return null
  return path
}
