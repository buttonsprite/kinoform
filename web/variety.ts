import { revision } from './revision.ts'
import type { Bundle, Copy } from '../src/model.ts'
import type { Kit } from '../src/variety.ts'
import { arrangement } from '../src/arrange.ts'

type Style = Extract<Bundle['style'], { layout: 'variety' }>
type Paint = CanvasRenderingContext2D
const clamp = (u: number) => Math.max(0, Math.min(1, u))
const out = (u: number) => 1 - (1 - clamp(u)) ** 3
const pop = (u: number) => 1 + 2.55 * (clamp(u) - 1) ** 3 + 1.55 * (clamp(u) - 1) ** 2
const tau = 2 * Math.PI
const face = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
const W = 1280,
  H = 720

export function painter(c: Paint, style: Style) {
  const { ink, paper, accent: red, spot: yellow } = style.colors
  const { mint, lilac } = style
  function at(x: number, y: number, angle: number, scale: number, fn: () => void) {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.scale(scale, scale)
    fn()
    c.restore()
  }
  function finish(fill: string, stroke = '', width = 0) {
    if (fill) {
      c.fillStyle = fill
      c.fill()
    }
    if (stroke && width) {
      c.strokeStyle = stroke
      c.lineWidth = width
      c.stroke()
    }
  }
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string,
    border = 0,
    edge = ink,
  ) {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    finish(color, edge, border)
  }
  function disk(x: number, y: number, r: number, color: string, border = 0, edge = ink) {
    c.beginPath()
    c.arc(x, y, Math.max(0.01, r), 0, tau)
    finish(color, edge, border)
  }
  function path(d: string, color = ink, stroke = 8, fill = '') {
    const p = new Path2D(d)
    if (fill && fill !== 'none') {
      c.fillStyle = fill
      c.fill(p)
    }
    if (stroke && color !== 'none') {
      c.lineWidth = stroke
      c.strokeStyle = color
      c.stroke(p)
    }
  }
  function type(
    txt: string,
    x: number,
    y: number,
    size: number,
    maxWidth: number,
    color = ink,
    weight = 900,
    edge = '',
    line = 0,
  ) {
    c.font = weight + ' ' + size + 'px ' + face
    const actual = Math.min(size, (size * maxWidth) / Math.max(1, c.measureText(txt).width))
    c.font = weight + ' ' + actual + 'px ' + face
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (edge) {
      c.lineWidth = line
      c.strokeStyle = edge
      c.strokeText(txt, x, y)
    }
    c.fillStyle = color
    c.fillText(txt, x, y)
  }
  function star(x: number, y: number, r: number, color: string, angle = 0) {
    at(x, y, angle, r / 50, () =>
      path('M0 -53 Q5 -8 46 0 Q6 6 0 54 Q-6 6 -46 0 Q-6 -7 0 -53Z', ink, 5, color),
    )
  }
  function burst(n: number, rx: number, ry: number, fill: string, width: number, inner = 0.76) {
    c.beginPath()
    for (let i = 0; i < 2 * n; i++) {
      const a = (i * Math.PI) / n,
        r = i % 2 ? inner : 1 - 0.036 * (i % 4)
      c.lineTo(Math.cos(a) * rx * r, Math.sin(a) * ry * r)
    }
    c.closePath()
    finish(fill, ink, width)
  }
  function paperCard(w: number, h: number, color: string, r = 20) {
    box(-w / 2 + 10, -h / 2 + 13, w, h, r, ink)
    box(-w / 2, -h / 2, w, h, r, color, 7)
  }
  function backdrop(second: boolean) {
    box(0, 0, W, H, 0, second ? mint : paper)
    c.save()
    c.globalAlpha = 0.064
    for (let i = 0; i <= W; i += 32) for (let j = 0; j <= H; j += 32) disk(i, j, 2, ink)
    c.restore()
  }
  function title(id: string | null, a: string, b: string, t: number, mark: number, show: number) {
    const after = show >= 0,
      text = after ? b : a
    const u = after ? show : t
    const q = out(mark),
      sp = pop(u * 4)
    if (!id) {
      type(text, 0, 0, 110, 640)
      return
    }
    if (id === 'title.swap') {
      const leave = after ? out(show * 5) : 0
      at(0, -87 * leave, -0.045 + 0.03 * leave, 1 - 0.48 * leave, () => {
        type(a, 0, 0, 115, 628, ink, 900, ink, 2)
        const w = Math.min(312, Math.max(80, [...a].length * 54))
        c.save()
        c.beginPath()
        c.rect(-w - 22, -90, (2 * w + 46) * q, 180)
        c.clip()
        path('M' + (-w - 16) + ' 16Q-30 -29 ' + (w + 14) + ' -10L' + -w + ' 31', red, 13)
        c.restore()
      })
      if (after)
        at(0, 43, -0.045, pop(show * 3.6), () => {
          box(-329, -36, 658, 101, 9, yellow)
          type(b, 0, -5, 141, 641, ink, 900, ink, 3)
          path('M151 94 Q243 73 314 86M241 103L316 97', red, 8)
        })
      return
    }
    if (id === 'title.versus') {
      for (const sign of [-1, 1])
        at(sign * (185 + 70 * (1 - out(t * 3))), 0, sign * 0.057, 1, () => {
          paperCard(297, 162, sign === 1 ? yellow : red)
          type(sign === 1 ? b : a, 0, -3, 72, 260)
        })
      at(0, -10, -0.08, pop(t * 4), () => type('VS', 0, 0, 63, 105, '#fff', 950, ink, 11))
      return
    }
    if (id === 'title.flip') {
      c.save()
      c.scale(1, after ? pop(show * 4) : 1 - clamp(mark) ** 3)
      paperCard(600, 227, after ? yellow : lilac)
      for (const x of [-205, 205]) box(x - 10, -145, 20, 71, 8, ink)
      type(text, 0, 6, 109, 542)
      c.restore()
      return
    }
    at(0, 0, -0.04, Math.max(0.025, sp), () => {
      if (id === 'title.hit') {
        const chars = [...text],
          size = Math.min(132, 620 / Math.max(chars.length, 1))
        chars.forEach((s, i) =>
          at(
            (i - (chars.length - 1) / 2) * size,
            -80 * (1 - out(u * 6 - i * 0.14)) + (i % 2) * 8,
            (i % 2 ? 1 : -1) * 0.052,
            1,
            () => {
              type(s, 6, 9, size, size, ink, 900, ink, 12)
              type(s, 0, 0, size, size, i % 2 ? paper : yellow, 900, ink, 11)
            },
          ),
        )
      } else if (id === 'title.marker') {
        box(-330, -24, 660 * out(u * 3.4) + 1, 101, 9, yellow)
        type(text, 0, 0, 119, 632, ink, 900, ink, 2)
      } else if (id === 'title.bubble') {
        paperCard(632, 193, '#fff', 68)
        path('M219 96l60 53 -13 -56', ink, 7, '#fff')
        type(text, 0, 0, 102, 562)
      } else if (id === 'title.seal') {
        at(0, 0, -0.13, 1 + 0.52 * (1 - out(u * 5)), () => {
          box(-264, -103, 528, 206, 12, '', 13, '#c63420')
          box(-248, -87, 496, 174, 6, '', 4, '#c63420')
          type(text, 0, -3, 106, 460, '#c63420', 900, '#c63420', 3)
        })
      } else if (id === 'title.burst') {
        burst(15, 362, 168, yellow, 7)
        type(text, 0, -2, 112, 536, ink, 900, '#fff', 14)
      } else if (id === 'title.typing') {
        paperCard(662, 160, ink)
        const arr = [...text],
          n = Math.ceil(out(u * 1.6) * arr.length)
        const s = Math.min(81, 490 / Math.max(1, arr.length))
        type('›', -288, 0, 90, 57, yellow)
        type(arr.slice(0, n).join(''), -231 + (s * n) / 2, 0, s, 490, '#fff')
        if (u < 0.63 || Math.floor(u * 9) % 2) box(-224 + s * n, -38, 7, 77, 1, yellow)
      }
    })
  }
  function portrait(mood: string) {
    const art = style.portraits?.[mood as keyof NonNullable<Kit['portraits']>]
    if (art) {
      at(-185, -171, 0, 0.35, () => {
        for (const [d, fill, stroke, w] of art) path(d, stroke, w, fill)
      })
      return
    }
    // A generic speech-bubble character for the shareable kit.
    const head =
      'M-119 1C-129 -75 -81 -122 4 -122C91 -125 135 -74 129 3Q124 87 47 105L-19 149L-15 109Q-109 99 -119 1Z'
    path(head, '#fff', 28, '#fff')
    path(head, ink, 10, yellow)
    for (const sign of [-1, 1])
      at(sign * 46, -12, sign * 0.05, 1, () => {
        const smile = mood === 'cheer' || mood === 'idea'
        if (smile) path('M-20 4 Q0 -35 20 4')
        else if (mood === 'freeze' || mood === 'sleep') path('M-20 -2 Q0 9 20 -2')
        else {
          disk(0, 0, mood === 'shock' ? 26 : 17, ink)
          disk(-5, -5, 5, paper)
        }
        if (mood === 'hmm' || mood === 'inspect')
          path(sign === -1 ? 'M-23 -44l40 9' : 'M-16 -41l40 -13')
        path('M-18 34l5 -13 M-3 34l5 -13 M12 34l5 -13', red, 6)
      })
    if (mood === 'shock' || mood === 'sleep') disk(0, 55, mood === 'sleep' ? 9 : 24, ink)
    else if (mood === 'cheer' || mood === 'idea')
      path('M-33 33Q0 45 33 33Q4 95 -33 33Z', ink, 7, red)
    else path('M-17 54L17 52')
  }
  function sticker(id: string, t: number, text: string) {
    const mood = id.slice(8)
    if (mood === 'note') {
      at(0, 0, -0.11, 1, () => {
        paperCard(250, 213, yellow, 7)
        box(-15, -127, 32, 45, 14, red, 6)
        type(text, 0, 8, 62, 220)
      })
    } else if (mood === 'click') {
      at(0, 20 * Math.sin(Math.PI * clamp(t * 4)), 0, 1, () => {
        path(
          'M-64 82Q-127 1 -98 -11Q-83 -24 -56 8L-56 -81Q-43 -121 -18 -89L-9 -29Q5 -51 31 -28Q58 -43 78 -17Q125 -28 83 90Z',
          ink,
          9,
          paper,
        )
        box(-61, 78, 148, 42, 9, yellow, 9)
        path('M-89 -87l-37 -20M-42 -119l-10 -32M2 -108l29 -23', red, 11)
      })
    } else if (mood === 'wait') {
      disk(84, 29, 51, paper, 9)
      disk(84, 29, 22, lilac, 6)
      path('M-116 -32L70 -32Q76 132 -23 132Q-115 129 -116 -32Z', ink, 9, yellow)
      box(-118, -46, 190, 39, 19, ink, 7)
      for (let n = 0; n < 3; n++)
        at(n * 51 - 67, -71 - 24 * Math.sin(t * 9 + n), 0, 1, () =>
          path('M0 0C-26 -38 24 -30 -3 -75', ink, 9),
        )
      type('···', -18, 41, 74, 136)
    } else if (mood === 'folder') {
      box(-136, -83, 270, 175, 16, yellow, 9)
      box(-119, -107, 129, 65, 11, yellow, 8)
      at(0, -102 + 94 * out(t * 2), 0.16, 1, () => {
        box(-82, -71, 164, 160, 3, paper, 8)
        path('M-58 -36h111 M-58 -3h80')
      })
      path('M-149 -24H148L122 114H-117Z', ink, 9, mint)
      star(0, 40, 37, yellow)
    } else {
      const reaction = mood === 'reaction'
      if (reaction) {
        disk(0, 13, 164, ink)
        disk(0, 0, 161, '#fff')
        disk(0, 0, 148, lilac, 10)
        c.save()
        c.beginPath()
        c.arc(0, 0, 142, 0, tau)
        c.clip()
      }
      at(
        0,
        reaction ? 15 : 4,
        (mood === 'sleep' ? 0.16 : -0.07) * Math.sin(5 * t),
        reaction ? 0.89 : 1,
        () => portrait(reaction ? 'hmm' : mood),
      )
      if (reaction) c.restore()
      if (mood === 'freeze') {
        box(-38, -182, 192, 71, 24, paper, 7)
        for (let i = 0; i < 3; i++) disk(i * 46 + 8, -146, 11 * pop((t - i * 0.09) * 5), ink)
      } else if (mood === 'sleep') {
        for (let i = 0; i < 3; i++)
          type(
            'Z',
            65 + i * 37,
            -91 - i * 30 - 16 * Math.sin(5 * t),
            39 + i * 9,
            56,
            lilac,
            950,
            ink,
            6,
          )
      } else if (mood === 'idea') {
        disk(119, -122, 43, yellow, 8)
        path('M100 -66h37M107 -51h20')
        star(-125, -93, 37, red)
      } else if (mood === 'inspect') {
        at(-147 + 70 * out(t * 3), -3, 0, 1, () => {
          path('M-39 45l-62 75', ink, 28)
          disk(0, 0, 65, '#90e5fc66', 11)
          star(-18, -31, 15, 'white')
        })
      } else if (mood === 'cheer') {
        star(-134, -110, 39, red, 1 - t)
        star(128, -89, 56, yellow, t)
      } else if (mood === 'shock' || mood === 'hmm') {
        at(125, -113, 0.22, pop(t * 6), () =>
          type(mood === 'shock' ? '!!' : '?', 0, 0, 125, 119, red, 950, ink, 11),
        )
      }
    }
  }
  function fx(id: string, t: number, text: string) {
    const p = out(t * 2.8)
    if (id === 'fx.ring' || id === 'fx.focus' || id === 'fx.rays') {
      if (id === 'fx.ring') {
        c.beginPath()
        c.ellipse(0, 0, 288, 130, -0.11, 0, tau * 1.07 * p)
        finish('', red, 15)
        if (t > 0.32) path('M170 132l104 -47', red, 12)
      } else if (id === 'fx.focus') {
        for (const x of [-1, 1])
          for (const y of [-1, 1])
            at(0, 0, 0, 1.2 - 0.2 * p, () => {
              c.scale(x, y)
              path('M232 132h74v-70', ink, 21)
              path('M232 132h74v-70', yellow, 9)
            })
      } else
        for (let j = 0; j < 22; j++)
          at(0, 0, (tau * j) / 22 + t * 0.11, 1.16 - 0.16 * p, () => {
            path('M-11 -222L0 ' + (-148 - (j % 4) * 12) + 'L11 -222Z', ink, 0, j % 3 ? ink : red)
          })
    } else if (id === 'fx.glint') {
      for (let i = 0; i < 5; i++) {
        const u = clamp((t - (i % 3) * 0.08) / 0.79)
        star(
          [-202, 212, 168, -180, 132][i],
          [-77, -72, -131, 106, 123][i],
          (i % 2 ? 52 : 33) * Math.sin(Math.PI * u) + 0.2,
          i % 3 ? yellow : red,
          t * 0.46,
        )
      }
    } else if (id === 'fx.drag') {
      for (let j = 0; j < 10; j++) box(-199 + j * 42, -9, 22, 12, 5, j < t * 14 ? ink : lilac)
      box(213, -50, 94, 94, 15, yellow, 7)
      at(-250 + 490 * out(t * 1.38), 0, 0, 1, () =>
        path('M0 0L32 141L62 93L98 135L122 117L85 72L136 61Z', ink, 8, '#fff'),
      )
    } else if (id === 'fx.tap') {
      for (let n = 0; n < 2; n++) {
        const v = clamp((t - n * 0.18) * 1.35)
        c.save()
        c.globalAlpha *= 1 - v
        disk(0, 0, 14 + 139 * v, '', 16, n ? red : ink)
        c.restore()
      }
      disk(0, 0, 24, yellow, 9)
    } else if (id === 'fx.selection') {
      for (let i = -2; i <= 2; i++) box(i * 140 - 62, -75, 126, 150, 9, i === 0 ? mint : lilac, 6)
      box(-97, -96, 194, 192, 12, '', 17)
      box(-97, -96, 194, 192, 12, '', 8, yellow)
      for (const n of [-1, 1]) box((305 - 201 * p) * n - 21, -31, 42, 62, 10, yellow, 6)
      box(-79 + 155 * clamp((t - 0.25) * 1.5), -105, 7, 210, 2, red)
    } else if (id === 'fx.callout') {
      path('M120 16L239 132M196 126L239 132L235 85')
      at(-29, -22, 0, pop(t * 4), () => {
        paperCard(514, 128, yellow)
        type(text, 0, 0, 76, 457)
      })
    } else {
      const paths: Record<string, string[]> = {
        'fx.reject': ['M-112 -109L112 109', 'M102 -104L-107 111'],
        'fx.check': ['M-133 -9Q-80 31 -43 93Q43 -42 133 -103'],
        'fx.pointer': [
          'M-263 88C-93 175 -119 -30 -201 42C-257 99 17 178 103 14S189 -107 263 -85M195 -51L263 -85L241 -148',
        ],
        'fx.underline': ['M-267 0Q-49 -53 268 -14', 'M54 26Q141 2 251 23'],
      }
      for (const [j, d] of paths[id].entries()) {
        const check = id === 'fx.reject' || id === 'fx.check'
        const v = clamp((t - j * 0.19) * 3.2)
        c.setLineDash([v * 1400, 2000])
        if (v > 0) {
          if (check) path(d, ink, 56)
          path(d, id === 'fx.check' ? '#6ee8ac' : id === 'fx.pointer' ? ink : red, check ? 34 : 17)
        }
      }
      c.setLineDash([])
    }
  }
  function caption(id: string, text: string, alt: string, t: number) {
    const w = Math.max(225, Math.min(872, [...text].length * 55 + 100))
    if (id === 'caption.line') {
      box(-w / 2, -51, w, 102, 19, ink)
      type(text, 0, -1, 51, w - 45, '#fff', 750)
    } else if (id === 'caption.tag') {
      paperCard(w + 80, 108, yellow)
      star(-w / 2 + 22, 0, 35, paper)
      type(text, 47, 0, 52, w - 52)
    } else if (id === 'caption.step') {
      paperCard(w + 115, 104, '#fff')
      box(-w / 2 - 58, -52, 118, 104, 12, yellow, 6)
      type(alt, -w / 2, 0, 46, 97)
      type(text, 61, 0, 49, w - 35)
    } else if (id === 'caption.comment') {
      paperCard(w, 101, '#fff')
      at(-w / 2 + 48, -53, -0.11, pop(t * 5), () => {
        box(-82, -31, 164, 62, 12, red, 5)
        type(alt, 0, 0, 34, 144)
      })
      type(text, 0, 3, 46, w - 30)
    } else {
      const words = text
        .split(/[+＋]/)
        .filter((x) => x.trim())
        .slice(0, 3)
      words.forEach((s, i) =>
        at((i - (words.length - 1) / 2) * 219, -23 * (1 - out(t * 4 - i * 0.14)), 0, 1, () => {
          paperCard(161, 100, i === words.length - 1 ? yellow : '#fff')
          type(s, 0, 0, 48, 142)
          if (i) type('+', -109, 0, 50, 44)
        }),
      )
    }
  }
  function cut(id: string, t: number) {
    const p = out(Math.min(t, 1 - t) * 2.45)
    if (id === 'cut.ink') disk(640, 360, 787 * p, ink)
    if (id === 'cut.tear') {
      c.save()
      c.translate(1440 * (1 - p), 0)
      c.beginPath()
      c.moveTo(1370, 0)
      for (let j = 0; j <= 36; j++) c.lineTo(-17 - 52 * Math.sin(13 * j) ** 2, j * 20)
      c.lineTo(1370, H)
      finish(lilac, ink, 8)
      c.restore()
    }
    if (id === 'cut.star') star(640, 360, 2070 * p, yellow, t * 0.63)
    if (id === 'cut.tabs') {
      for (let j = 0; j < 3; j++) {
        const u = out((t < 0.5 ? t - j * 0.045 : 1 - t - j * 0.045) * 3)
        at(640, 360 + (t < 0.5 ? 1 : -1) * 980 * (1 - u), 0, 1, () => {
          box(-570 + j * 345, -453, 363, 165, 33, [mint, lilac, yellow][j], 9)
          box(-665, -371, 1330, 800, 32, [mint, lilac, yellow][j], 9)
        })
      }
    }
    if (id === 'cut.swipe') {
      for (let j = 0; j < 3; j++)
        at(
          (t < 0.5 ? -1 : 1) * 1580 * (1 - out((Math.min(t, 1 - t) - j * 0.04) * 2.8)),
          234 * j - 98,
          -0.025,
          1,
          () => {
            box(-40, 0, 1410, 422, 3, [yellow, mint, lilac][j])
          },
        )
    }
    if (id === 'cut.key' || id === 'cut.strip') {
      for (const s of [-1, 1]) {
        const y = s === 1 ? 720 - 382 * p : -382 + 382 * p
        box(-10, y, 1300, 382, 0, id === 'cut.key' ? ink : s > 0 ? mint : yellow, 6)
        if (id === 'cut.strip')
          for (let j = 0; j < 22; j++)
            at(j * 62, y + (s > 0 ? 48 : 331), -0.32, 1, () => box(0, 0, 29, 43, 1, ink))
      }
    }
    if (id === 'cut.key' || id === 'cut.ink' || id === 'cut.tear') {
      at(640, 360, -0.12, pop((p - 0.77) * 4.5), () => {
        paperCard(310, 159, paper)
        star(-64, 0, 63, red)
        star(63, 0, 63, yellow)
      })
    }
  }
  return { backdrop, at, title, sticker, fx, caption, cut, portrait, box, path, disk, type, star }
}

export function variety(
  c: Paint,
  b: Bundle,
  style: Style,
  copy: Copy,
  frame: number,
  transparent = false,
) {
  const { parts, solo } = arrangement(style, b.look)
  const { frames, cue, fps } = b.recipe
  const s = painter(c, style),
    f = Math.min(frames - 1, frame),
    t = f / frames
  c.save()
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  if (solo) {
    const text = b.look?.text ?? solo.text,
      alt = b.look?.alt ?? solo.alt
    if (transparent) c.clearRect(0, 0, W, H)
    else {
      const bg =
        solo.type === '转场'
          ? t > 0.5
            ? style.mint
            : style.lilac
          : solo.type === '贴纸'
            ? '#d6d0fc'
            : solo.type === '花字'
              ? '#fff6dc'
              : solo.type === '字幕'
                ? '#c2ebdf'
                : '#f2f3ee'
      c.fillStyle = bg
      c.fillRect(0, 0, W, H)
    }
    const scale = pop(t * 6)
    if (solo.type === '花字') {
      const dual = !!alt
      s.at(640, 359, 0, 1, () =>
        s.title(solo.id, text, alt || text, t, (t - 0.26) * 5, dual ? (t - 0.48) * 2 : -1),
      )
    }
    if (solo.type === '转场') s.cut(solo.id, t)
    if (solo.type === '字幕')
      s.at(640, 360 - (1 - out(t * 6)) * 50, 0, scale, () => s.caption(solo.id, text, alt, t))
    if (solo.type === '特效') s.at(640, 364, 0, 0.94, () => s.fx(solo.id, t, text))
    if (solo.type === '贴纸') s.at(640, 380, 0, 1.09 * scale, () => s.sticker(solo.id, t, text))
  } else if (b.recipe.kind === 'revision') {
    revision(c, b, style, copy, f, s)
  } else {
    const after = f >= cue.reveal,
      u = (f - cue.reveal) / (frames - cue.reveal)
    s.backdrop(after)
    const center = parts.sticker ? 457 : 640
    const piece = (id: string) => style.assets.find((a) => a.id === id)!
    const art = parts.fx
    if (art && after && u < 0.78) {
      const p = clamp(u / 0.78)
      c.save()
      c.globalAlpha = clamp(p * 8) * clamp((1 - p) * 6)
      const near = ['fx.rays', 'fx.ring', 'fx.focus', 'fx.glint'].includes(art)
      s.at(center, near ? 332 : 498, 0, near ? 0.99 : 0.44, () => s.fx(art, p, copy.answer))
      c.restore()
    }
    s.at(center, 338, 0, 0.92, () =>
      s.title(
        parts.title,
        copy.guess,
        copy.answer,
        f / cue.reveal,
        (f - cue.strike) / (cue.reveal - cue.strike),
        u,
      ),
    )
    if (parts.sticker) {
      const key = after ? parts.sticker : 'sticker.hmm'
      const elapsed = after ? u : f / cue.reveal
      const held = after
        ? pop((f - cue.reveal + 1) / (cue.hold - cue.reveal))
        : 1 - 0.11 * out((f - cue.strike) / 13)
      s.at(977, 338, after ? 0.055 : -0.08, 0.99 * held, () =>
        s.sticker(key, elapsed, piece(parts.sticker!).text),
      )
    }
    if (parts.caption) {
      const a = piece(parts.caption)
      s.at(640, 556 + 26 * (1 - out(f / 9)), 0, 0.83, () =>
        s.caption(a.id, a.id === 'caption.keys' ? a.text : copy.topic, a.alt, t),
      )
    }
    if (parts.cut) {
      const time = 0.5 + (f - cue.reveal) / (piece(parts.cut).duration * fps)
      if (time > 0 && time < 1) s.cut(parts.cut, time)
    }
  }
  c.restore()
}
