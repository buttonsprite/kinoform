import { type Key } from './scene.ts'

export type Raster = { width: number; height: number; data: Uint8ClampedArray }
// Average comparable neighborhoods so that halftone dots and fine textures survive rescaling.
function average(image: Raster) {
  const { width: w, height: h, data } = image
  const stride = (w + 1) * 4
  const sum = new Uint32Array(stride * (h + 1))
  for (let y = 1; y <= h; y++)
    for (let x = 1; x <= w; x++)
      for (let c = 0; c < 4; c++) {
        const n = y * stride + x * 4 + c
        sum[n] =
          data[4 * ((y - 1) * w + x - 1) + c] + sum[n - stride] + sum[n - 4] - sum[n - stride - 4]
      }
  const cache = new Map<number, Uint8ClampedArray>()
  return (radius: number) => {
    if (!radius) return data
    const entry = cache.get(radius)
    if (entry) return entry
    const out = new Uint8ClampedArray(data.length)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const l = Math.max(0, x - radius),
          r = Math.min(w, x + radius + 1)
        const top = Math.max(0, y - radius),
          bottom = Math.min(h, y + radius + 1)
        for (let c = 0; c < 4; c++) {
          const a = top * stride + c,
            b = bottom * stride + c
          out[(y * w + x) * 4 + c] =
            (sum[b + r * 4] - sum[b + l * 4] - sum[a + r * 4] + sum[a + l * 4]) /
            ((r - l) * (bottom - top))
        }
      }
    cache.set(radius, out)
    return out
  }
}
// Multi-scale template search. Transparent pixels and matches with indistinct alternatives
// do not supply evidence. All distances are per-channel errors in 8-bit RGB.
export function template(image: Raster, ratio = image.height / image.width) {
  const blurred = average(image)(Math.round(image.width * 0.024))
  const samples: { x: number; y: number; r: number; g: number; b: number }[] = []
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 9; j++) {
      const x = (i + 0.5) / 9,
        y = (j + 0.5) / 9
      const k = 4 * (Math.floor(y * image.height) * image.width + Math.floor(x * image.width))
      if (blurred[k + 3] < 230) continue
      const [r, g, b] = blurred.subarray(k, k + 3)
      samples.push({ x, y, r, g, b })
    }
  const contrast = samples.reduce(
    (n, v) =>
      n +
      Math.abs(v.r - samples[0].r) +
      Math.abs(v.g - samples[0].g) +
      Math.abs(v.b - samples[0].b),
    0,
  )
  if (samples.length < 10 || contrast < samples.length * 36)
    throw Error('主体缺少可区分的纹理，请手动标记落点')
  return (screen: Raster, at: number, maxWidth = 0.8) => {
    const { width: w, height: h } = screen
    const filtered = average(screen)
    const best: { x: number; y: number; width: number; error: number }[] = []

    for (
      let width = Math.max(12, Math.round(w * 0.05));
      width <= w * maxWidth && width * ratio <= h;
      width = Math.ceil(width * 1.07)
    ) {
      const height = Math.max(1, Math.round(width * ratio))
      const data = filtered(Math.min(5, Math.round(width * 0.024)))
      const points = samples.map((s) => ({
        ...s,
        k: 4 * (Math.floor(s.x * width) + w * Math.floor(s.y * height)),
      }))
      function distance(x: number, y: number, limit: number) {
        const base = 4 * (x + y * w)
        let err = 0
        for (const p of points) {
          const j = base + p.k
          err += Math.abs(data[j] - p.r) + Math.abs(data[j + 1] - p.g) + Math.abs(data[j + 2] - p.b)
          if (err > limit * points.length * 3) return Infinity
        }
        return err / (points.length * 3)
      }
      const step = Math.max(2, Math.floor(width / 16))
      const candidates: { x: number; y: number; error: number }[] = []
      for (let y = 0; y <= h - height; y += step)
        for (let x = 0; x <= w - width; x += step) {
          const error = distance(x, y, Math.min(48, candidates[7]?.error ?? 48))
          if (!isFinite(error)) continue
          candidates.push({ x, y, error })
          candidates.sort((a, b) => a.error - b.error)
          candidates.length = Math.min(8, candidates.length)
        }
      for (const c of candidates) {
        let e = c.error,
          left = c.x,
          top = c.y
        for (let y = Math.max(0, c.y - step); y <= Math.min(c.y + step, h - height); y++)
          for (let x = Math.max(0, c.x - step); x <= Math.min(c.x + step, w - width); x++) {
            const d = distance(x, y, e)
            if (d < e) {
              e = d
              left = x
              top = y
            }
          }
        best.push({ x: left + width / 2, y: top + height / 2, width, error: e })
      }
    }
    best.sort((a, b) => a.error - b.error)
    const a = best[0]
    if (!a || a.error > 27) return null
    const second = best.find((b) => Math.hypot(b.x - a.x, b.y - a.y) > a.width * 0.6)
    if (second && second.error < a.error + 6) return null
    const key: Key = { x: a.x / w, y: a.y / h, width: a.width / w, angle: 0, at }
    return { key, error: a.error }
  }
}
