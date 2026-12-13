import type { Bundle, Copy } from '../src/model.ts'
import { arrangement } from '../src/arrange.ts'
import type { painter } from './variety.ts'

type Art = ReturnType<typeof painter>
type Kit = Extract<Bundle['style'], { layout: 'variety' }>
const clamp = (p: number) => Math.max(0, Math.min(p, 1))
const settle = (p: number) => 1 - (1 - clamp(p)) ** 3
const spring = (p: number) => 1 + 2.2 * (clamp(p) - 1) ** 3 + 1.2 * (clamp(p) - 1) ** 2

// One short scene, in three shots: the desk, the revision history, the reaction.
export function revision(
  c: CanvasRenderingContext2D,
  b: Bundle,
  style: Kit,
  copy: Copy,
  f: number,
  s: Art,
) {
  const { at, box, path, disk, type, star } = s
  const { spot, ink, paper, accent } = style.colors
  const { mint, lilac } = style
  const { parts } = arrangement(style, b.look)
  const { cue, frames, fps } = b.recipe
  const { strike, reveal } = cue
  const violet = '#6650d9',
    coral = '#ff6b46',
    butter = '#fff4d8'
  function sky(bg: string) {
    box(0, 0, 1280, 720, 0, bg)
    c.save()
    c.globalAlpha = 0.13
    for (let j = 0; j < 55; j++)
      for (let i = 0; i < 97; i++) {
        const d = Math.min(i * 1.1 + j, (96 - i) * 1.1 + 54 - j)
        if (d > 47) continue
        const r = (47 - d) / 19
        box(i * 14 - r, j * 14 - r, r * 2, r * 2, 1, ink)
      }
    c.restore()
  }
  function arrow(x: number, y: number, a: number) {
    at(x, y, a, 1, () => {
      path('M0 0 L10 86 L31 64 L51 97 L69 85 L48 52 L79 48 Z', ink, 6, 'white')
    })
  }
  function file(x: number, y: number, rot: number, scale: number, num: number, tag: boolean) {
    at(x, y, rot, scale, () => {
      box(-86, -85, 188, 151, 15, ink)
      box(-95, -93, 188, 151, 15, paper, 6)
      box(-81, -78, 160, 119, 7, lilac, 5)
      disk(39, -48, 16, spot, 4)
      path('M-80 16L-35 -45L5 -7L27 -28L79 16L79 40H-80Z', ink, 4, mint)
      disk(0, -17, 29, ink)
      path('M-8 -32L13 -17L-8 -2Z', paper, 1, paper)
      if (tag) {
        const text =
          ['初稿', '改了一点', '再改一点', '定稿', '最终版', '最终版_新', '真·最终版', '不改了'][
            num - 1
          ] + '.mp4'
        type(text, 0, 104, 31, 231, paper, 780)
      }
    })
  }
  function desk(t: number) {
    sky(butter)
    at(1122, 137, 0, 1, () => {
      disk(6, 8, 69, ink)
      disk(0, 0, 69, paper, 6)
      for (let i = 0; i < 12; i++) at(0, 0, (i * Math.PI) / 6, 1, () => path('M0 -57v6', ink, 3))
      at(0, 0, 2.58, 1, () => path('M0 0V-30', ink, 6))
      at(0, 0, 0.015, 1, () => path('M0 0V-44', ink, 5))
      disk(0, 0, 6, accent)
    })
    // Incoming note and an animated desk share one horizon.
    const a = settle(t * 4)
    const reply = t > 0.535
    const turn = settle((t - 0.51) * 8)
    if (!reply && parts.caption && parts.caption !== 'caption.line') {
      const asset = style.assets.find((a) => a.id === parts.caption)!
      at(339, 218, -0.06, 0.79 * spring(0.4 + 0.6 * a), () =>
        s.caption(asset.id, asset.id === 'caption.keys' ? asset.text : copy.topic, asset.alt, t),
      )
    } else if (parts.caption || reply) {
      at(
        339,
        237 - 25 * a,
        -0.073 + turn * 0.113,
        spring(0.36 + 0.64 * a) * (1 + 0.075 * Math.sin(turn * Math.PI)),
        () => {
          const message = reply ? copy.guess : copy.topic.replace(/^「|」$/g, '')
          box(-248 + 9, -89 + 11, 495, 177, 49, ink)
          box(-248, -89, 495, 177, 49, '#fff', 8)
          path('M126 84Q175 140 231 121L203 61', ink, 8, '#fff')
          if (reply) box(-197, -8, 394 * settle((t - 0.535) * 7) + 1, 49, 2, spot)
          type(message, 0, -2, reply ? 80 : 66, 430, ink, 900, ink, 1.3)
          path('M-268 -47l-38 -13M-240 -106l-20 -32M-178 -125v-32', coral, 10)
        },
      )
    }
    at(866 - 11 * turn, 357 + 4 * Math.sin(t * 6), -0.02 - 0.106 * turn, 1.54, () =>
      s.portrait(reply ? 'hmm' : 'cheer'),
    )
    const y = 592
    box(0, y, 1280, 155, 0, mint)
    path('M0 592H1280', ink, 9)
    box(218, 622, 854, 18, 10, '#519c904f')
    at(447, 483, 0, 1, () => {
      path(
        'M-197 -128L143 -128Q160 -128 164 -108L214 112H-155L-212 -109Q-214 -128 -197 -128Z',
        ink,
        8,
        lilac,
      )
      path('M-159 112H307Q300 139 274 139H-136Q-151 139-159 112Z', ink, 8, paper)
      star(-11, -9, 38, spot, t * 0.14)
    })
    at(1084, 536, -0.08, 0.6, () => s.sticker('sticker.wait', t, ''))
    at(129, 530, 0.17, 0.78, () => {
      box(-65, -34, 135, 113, 10, coral, 7)
      path('M-47 -34l-20 -114h27l20 114M12 -34l9 -164l14 -20l12 20l-8 164', ink, 7, spot)
      star(0, 19, 28, paper)
    })
  }
  function desktop(t: number) {
    sky('#30286c')
    const zoom = 1 + 0.33 * (1 - settle(t * 3.6))
    at(640, 360, -0.023 * (1 - settle(t * 4)), zoom, () => {
      c.translate(-640, -360)
      box(-10, 0, 1320, 62, 0, paper, 5)
      for (let i = 0; i < 3; i++) disk(50 + i * 35, 31, 10, [coral, spot, mint][i], 3)
      type('交付文件', 640, 32, 28, 276)
      const times = [-0.22, 0.02, 0.145, 0.265, 0.37, 0.46, 0.54, 0.76]
      const count = times.filter((v) => v <= t).length
      type(String(count) + ' 项', 1203, 32, 26, 108)
      for (let i = 0; i < 8; i++) {
        const u = (t - times[i]) * 8.8
        if (u <= 0) continue
        const x = 200 + (i % 4) * 291,
          y = 221 + Math.floor(i / 4) * 304
        if (i === 7) box(x - 124, y - 124, 248, 265, 22, violet, 4, spot)
        file(x, y + 26 * (1 - clamp(u)), (1 - clamp(u)) * 0.14, 0.92 * spring(u), i + 1, true)
      }
      arrow(202 + 970 * settle(t * 0.84), 339 + 175 * settle(t * 0.99), -0.09)
      if (t > 0.78) at(1073, 616, -0.038, 0.48, () => s.fx('fx.ring', clamp((t - 0.78) * 4.1), ''))
    })
  }
  function finale(t: number) {
    sky(style.portraits ? spot : lilac)
    // A fan of revisions blows past the character on the cut.
    const k = settle(t * 4.7),
      time = f - reveal
    for (const [i, [x, y, a, scale]] of [
      [88, 68, 0.39, 0.65],
      [601, 705, -0.26, 0.81],
      [1240, 60, 0.35, 0.78],
      [1267, 629, -0.41, 0.92],
      [52, 602, 0.31, 0.42],
    ].entries()) {
      const u = settle((time - i * 2) / 15)
      file(
        x + (x - 640) * 0.52 * (1 - u),
        y + (y - 360) * 0.65 * (1 - u),
        a + (1 - u) * 0.6 + t * 0.19,
        scale,
        1,
        false,
      )
    }
    if (parts.sticker) {
      const actor = parts.sticker
      const x = 945
      const scale = 1.58 + 0.08 * settle(t) + 0.18 * (1 - k)
      const y = 418 + 11 * Math.sin(t * 6)
      at(x, y, 0.043 * Math.sin(t * 5), scale, () => {
        if (actor === 'sticker.shock') {
          s.portrait('shock')
          at(125, -119, 0.25, spring((time - 3) / 9), () => {
            type('!!', 3, 5, 127, 122, ink, 950, ink, 20)
            type('!!', 0, 0, 127, 122, coral, 950, ink, 13)
          })
        } else s.sticker(actor, t, '待改')
      })
    }
    const x = parts.sticker ? 406 : 640
    const a = clamp((time - 5) / 12)
    if (parts.title === 'title.swap') {
      // The old claim crosses out first; the punchline lands a few frames later.
      at(x, 211, -0.071, 1, () => {
        type(copy.guess, 0, 0, 70, 525, ink, 900, ink, 1.4)
        const w = Math.min(259, [...copy.guess].length * 32)
        c.save()
        c.beginPath()
        c.rect(-w - 35, -64, (2 * w + 70) * settle(time / 7), 128)
        c.clip()
        path('M' + (-w - 22) + ' 1 Q0 -23 ' + (w + 18) + ' 8 L' + (-w + 47) + ' 28', '#f34323', 10)
        c.restore()
      })
      if (a > 0)
        at(x, 394, -0.095, spring(a), () => {
          const size = Math.min(154, 600 / [...copy.answer].length)
          const chars = [...copy.answer]
          const origin = ((chars.length - 1) * size) / 2
          const poses = chars.map((ch, i) => ({
            ch,
            x: i * size - origin,
            y: (i % 2) * 10 - 4 - (1 - settle((time - 5 - i * 1.4) / 5)) * 30,
            a: i % 2 ? 0.035 : -0.031,
          }))
          for (const [color, edge, width, dy] of [
            [ink, ink, 28, 16],
            [paper, paper, 25, 0],
            [ink, ink, 5, 0],
          ] as const) {
            for (const v of poses)
              at(v.x, v.y + dy, v.a, 1, () => type(v.ch, 0, 0, size, size, color, 900, edge, width))
          }
          path('M-207 124Q-32 84 208 114M38 130Q89 117 165 132', accent, 11)
        })
    } else
      at(x, 365, -0.051, 1, () => s.title(parts.title, copy.guess, copy.answer, 1, 1, t * 1.35))
    if (parts.fx) {
      if (parts.fx === 'fx.glint') {
        star(x + 263, 201, 38 + 11 * Math.sin(9 * t), coral, t * 0.86)
        star(x - 284, 290, 29 + 12 * Math.sin(8 * t), paper, -t * 0.5)
      } else {
        c.save()
        c.globalAlpha = 1 - clamp((t - 0.62) * 5)
        at(x, parts.fx === 'fx.rays' ? 369 : 559, 0, parts.fx === 'fx.rays' ? 1.28 : 0.55, () =>
          s.fx(parts.fx!, t, copy.answer),
        )
        c.restore()
      }
    }
  }
  if (f < strike) desk(f / strike)
  else if (f < reveal) desktop((f - strike) / (reveal - strike))
  else finale((f - reveal) / (frames - reveal))
  if (parts.cut) {
    const duration = style.assets.find((a) => a.id === parts.cut)!.duration
    const p = 0.5 + (f - reveal) / (duration * fps)
    if (p > 0 && p < 1) s.cut(parts.cut, p)
  }
}
