// A portable, deterministic 24 fps scene renderer. All locations share one city clock.
export function painter(canvas, plates) {
  const W = canvas.width,
    H = canvas.height,
    PI = Math.PI,
    TAU = 2 * PI
  const c = canvas.getContext('2d', { alpha: false })
  let seed = 29282
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const mix = (a, b, t) => a + (b - a) * t,
    clamp = (t) => Math.max(0, Math.min(1, t))
  function ease(t) {
    return 1 - (1 - clamp(t)) ** 3
  }
  function smooth(t) {
    t = clamp(t)
    return t * t * (3 - 2 * t)
  }
  function kick(t) {
    t = clamp(t)
    return 1 + 2.51 * (t - 1) ** 3 + 1.51 * (t - 1) ** 2
  }
  function transform(x, y, a, k, fn) {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.scale(k, k)
    fn()
    c.restore()
  }
  function rect(x, y, w, h, col) {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  function blob(x, y, r, col, h = r) {
    c.fillStyle = col
    c.beginPath()
    c.ellipse(x, y, r, h, 0, 0, TAU)
    c.fill()
  }
  function line(pts, col, w = 3) {
    c.strokeStyle = col
    c.lineWidth = w
    c.beginPath()
    for (const [x, y] of pts) c.lineTo(x, y)
    c.stroke()
  }
  function glow(x, y, r, col) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, col)
    g.addColorStop(1, col.slice(0, 7) + '00')
    blob(x, y, r, g)
  }
  function reel(x, y, w, h, op) {
    c.save()
    c.beginPath()
    c.rect(x, y, w, h)
    c.clip()
    op()
    c.restore()
  }
  const px = (x, y, w, h, col) =>
    rect(Math.round(x), Math.round(y), Math.round(w), Math.round(h), col)
  const blue = '#0c1834',
    night = '#071129',
    ice = '#7AF8EE',
    amber = '#feb468'
  function spark(x, y, l = 3, col = '#FFCEA0') {
    px(x - l, y, l * 2 + 1, 2, col)
    px(x, y - l, 2, l * 2 + 2, col)
    px(x - 1, y - 1, 4, 4, '#fffbe5')
  }
  function cluster(x, y, txt, pal, step = 3) {
    txt.split('/').forEach((s, i) =>
      [...s].forEach((v, j) => {
        if (pal[v]) px(x + step * j, y + step * i, step, step, pal[v])
      }),
    )
  }
  function lit(x, y, col, r) {
    c.save()
    c.globalCompositeOperation = 'screen'
    glow(x, y, r, col)
    c.restore()
  }
  function passenger(x, y, j) {
    c.save()
    const p = ['#342749', '#463452', '#31304D', '#663D54', '#393457'][(j * 2 + 2) % 5]
    const rim = '#ffc079'
    c.translate(x, y + (j % 4) * 6)
    if (j % 3 === 1) c.scale(-1, 1)
    px(-3, 35, 13, 22, p)
    px(-17, 4, 33, 35, p)
    px(-15, 35, 26, 8, p)
    px(-14, -1, 26, 6, p)
    px(-22, 7, 15, 27, p)
    px(-9, -4, 15, 3, p)
    px(13, 12, 8, 8, p)
    px(15, 22, 6, 6, p)
    if (j % 4 === 0) {
      px(-21, 3, 28, 32, p)
      px(-23, 11, 8, 42, p)
      px(-25, 51, 12, 17, p)
      px(-29, 6, 13, 16, p)
      px(-16, 7, 14, 3, '#836057')
    } else if (j % 4 === 1) {
      px(-18, 1, 42, 6, p)
      px(-16, -6, 25, 5, p)
      px(-22, 4, 7, 29, p)
    } else if (j % 4 === 2) {
      px(-27, 2, 20, 18, p)
      px(-21, -7, 23, 16, p)
      px(-5, -7, 18, 12, p)
      px(-24, 13, 22, 3, '#97625E')
      px(13, 15, 10, 2, '#805060')
    }
    px(-20, 49, 31, 15, p)
    px(-25, 55, 42, 26, p)
    px(-32, 60, 54, 49, p)
    px(-34, 61, 5, 29, '#392742')
    px(6, 56, 5, 31, '#61415e')
    px(21, 68, 10, 30, p)
    if (j % 2) {
      px(24, 79, 17, 12, p)
      px(35, 61, 8, 30, p)
      px(28, 57, 13, 5, p)
      px(33, 54, 10, 13, '#b48d8c')
    } else {
      for (let a = 0; a < 5; a++) px(20 + 4 * a, 79 - 9 * a, 10, 18, p)
      px(40, 31, 8, 17, p)
      px(37, 22, 10, 16, '#4e4967')
      px(37, 23, 3, 12, '#FFD298')
    }
    px(7, 16, 3, 6, '#2c2942')
    px(-29, 58, 7, 2, rim)
    px(-14, -2, 10, 2, rim)
    c.restore()
  }
  function train(f) {
    const tail = -2045 + f * 100
    if (tail > 1080) return
    const y = 1021 + Math.round(Math.sin(f * 1.47) * 2)
    c.save()
    c.translate(tail, y)
    const skin = grad(0, 0, 0, 410, '#16233e', '#1b4660', '#294462', '#182448', '#0b1026')
    const windowLight = grad(0, 52, 0, 249, '#b84d47', '#ffb462', '#ffcd71', '#fe9745', '#7b3852')
    for (let n = 0; n < 3; n++) {
      const X = n * 1048
      if (tail + X > 1000 || tail + X + 1080 < 0) continue
      px(X + 5, 18, 1048, 350, '#061328')
      px(X, 27, 1030, 345, skin)
      px(X + 20, 10, 996, 23, '#1A344C')
      px(X + 26, 9, 979, 4, '#5A9AAB')
      for (let j = 0; j < 5; j++) {
        px(X + 44 + j * 202, 4, 136, 8, '#20455E')
        for (let k = 0; k < 7; k++) px(X + 69 + 13 * k + j * 202, 6, 9, 5, night)
      }
      px(X + 10, 22, 1011, 5, '#2D6174')
      px(X + 3, 34, 1021, 8, '#09132f')
      px(X + 13, 43, 1013, 212, '#162436')
      for (let j = 0; j < 5; j++) {
        let x = X + 32 + j * 201
        const door = j === 2,
          w = door ? 167 : 167
        px(x - 6, 53, w + 11, 182, '#0a1730')
        px(x - 3, 59, w + 6, 175, '#387786')
        px(x - 1, 61, w + 2, 169, '#0E162A')
        rect(x + 5, 66, w - 10, 158, windowLight)
        reel(x + 5, 66, w - 10, 158, () => {
          px(x, 66, w, 16, '#c06c57')
          px(x, 79, w, 4, '#713953')
          px(x + 18, 85, w - 31, 8, '#FFF0BA')
          px(x + 15, 164, 143, 42, '#7C476978')
          px(x + 8, 185, w, 35, '#54295560')
          for (let k = 0; k < 3; k++) {
            px(x + 23 + 53 * k, 91, 3, 15, '#663948')
            px(x + 17 + 53 * k, 106, 14, 3, '#863b45')
            px(x + 17 + 53 * k, 109, 3, 8, '#723747')
            px(x + 29 + 53 * k, 109, 3, 9, '#723747')
            px(x + 19 + 53 * k, 118, 12, 3, '#7a3447')
          }
          px(x + 4, 132, w, 5, '#b76159')
          px(x + 6, 181, w, 3, '#7f424a')
          if (!door) {
            if ((j + n) % 4 !== 2) passenger(x + 41, 117, j + n * 3)
            if ((j + n) % 3) passenger(x + 125, 118, j + 4 + n)
          }
          px(x + 84, 70, 5, 160, '#643557')
          if (door) {
            for (let d of [8, 79, 150]) px(x + d, 57, 13, 222, '#132536')
            px(x, 166, w, 9, night)
          }
          for (let d = 0; d < 3; d++) {
            const o = ((j * 57 + n * 43 + d * 19 + f * 14) % 313) - 139
            for (let k = 0; k < 17; k++)
              px(x + o + 4 * k, 67 + k * 10, d === 1 ? 19 : 4, 11, '#fff2cc22')
          }
          px(x, 210, w, 5, '#ff93644c')
        })
        px(x + 19, 231, 94, 3, '#7DB6A9')
        lit(x + 47, 133, '#FCA45235', 103)
        for (let j = 0; j < 3; j++) px(x + 173 + j * 4, 129, 2, 75, '#264258')
        if (door) {
          for (let h of [0, 160, 82]) px(x + h, 219, 5, 134, night)
          px(x + 2, 311, 164, 6, '#2c5775')
        } else for (let w = 0; w < 4; w++) px(x + 23, 294 + w * 8, 113, 5, '#0d2133')
        for (let v = 0; v < 6; v++) px(x + 6 + 25 * v, 281, 4, 3, '#338695')
      }
      px(X + 2, 250, 1024, 4, '#fda478')
      px(X + 2, 256, 1024, 11, '#E15749')
      px(X + 2, 272, 1024, 3, '#854062')
      px(X + 6, 328, 1015, 6, '#103556')
      px(X + 12, 342, 1011, 3, '#468195')
      px(X + 70, 366, 920, 29, night)
      for (let k = 0; k < 22; k++) px(X + 74 + 39 * k, 375, 33, 7, '#1c364c')
      for (let l of [43, 666]) {
        px(X + l, 384, 305, 49, night)
        for (let p of [40, 250]) {
          blob(X + p + l, 415, 37, '#090f20')
          blob(X + p + l, 415, 25, '#243956')
          blob(X + p + l, 415, 14, '#081934')
          px(X + p + l - 6, 410, 12, 11, '#37506d')
        }
        for (let q = 0; q < 3; q++) px(X + l + 91, 404 + 8 * q, 84, 5, '#375577')
      }
      if (!n) {
        px(X, 68, 27, 265, '#193453')
        px(X + 10, 298, 26, 16, '#ff5049')
        lit(X + 21, 307, '#ff1f46dc', 105)
      }
    }
    c.restore()
  }
  const inkPixel = '#0c1532'
  function roofCat(f) {
    const t = clamp((f - 12) / 35),
      x = Math.round(282 + 129 * smooth(t)),
      y = 395 + (f < 46 ? Math.round(1.7 * Math.sin(f * 0.98)) : 0)
    const jump = f > 44 ? Math.round(11 * Math.sin(PI * clamp((f - 44) / 7))) : 0
    const pal = { b: '#0f1228', l: '#8896c7', f: '#ffcc68', e: '#ffe27a' }
    for (let i = 0; i < 10; i++)
      px(
        x - 5 - 2.8 * i,
        y + 23 - i * i * 0.174 + 3 * Math.sin(f * 0.27 + i * 0.3),
        7,
        6,
        i === 9 ? pal.f : pal.b,
      )
    cluster(
      x,
      y - jump,
      '........b....b./........bb..bb./........blbbbl./.......lbbbbbbb/....lllbbbbbbbb/..llbbbbbbeebeb/.lbbbbbbbbbbbbb/lbbbbbbbbbbbbbb/bbbbbbbbbbbbbb./bbbbbbbbbbbbb../.bbbbbbbbbbbb../..bbb...bbb..../..bb.....bb....',
      pal,
      3,
    )
    if (f > 11 && f < 48) {
      const step = Math.round(Math.sin(f * 0.7) * 5)
      px(x + 7 + step, y + 35, 9, 5, pal.b)
      px(x + 27 - step, y + 35, 9, 5, pal.b)
    }
    if (f > 46 && f < 79) {
      let u = Math.round(Math.sin(f * 0.51) * 2 + 331)
      px(x + 29, u, 10, 31, inkPixel)
      px(x + 31, u + 2, 6, 22, '#ffdc68')
      px(x + 31, u + 30, 7, 7, '#ffdc64')
    }
  }
  function grad(x, y, X, Y, ...cols) {
    const g = c.createLinearGradient(x, y, X, Y)
    cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col))
    return g
  }
  const pointAt = (t, pts) => pts.map(([x, y]) => [x * t, y * t])
  // Pixel font and diegetic signs
  const nums = [
    '01110/11011/11011/11011/11011/11011/01110',
    '00110/01110/00110/00110/00110/00110/11111',
    '11110/00011/00011/01110/11000/11000/11111',
    '11110/00011/00011/01110/00011/00011/11110',
    '10011/10011/10011/11111/00011/00011/00011',
    '11111/11000/11000/11110/00011/00011/11110',
    '01110/11000/11000/11110/11011/11011/01110',
    '11111/00011/00110/00110/01100/01100/01100',
    '01110/11011/11011/01110/11011/11011/01110',
    '01110/11011/11011/01111/00011/00011/01110',
  ]
  const bits = {
    heart: 'bb...bb/bbb.bbb/bbbbbbb/bbbbbbb/.bbbbb./..bbb../...b...',
    letter:
      'bbbbbbbbbbbb/b..........b/bb........bb/b.bb....bb.b/b...bbbb...b/b..........b/b..........b/bbbbbbbbbbbb',
    ok: '........bb/.......bbb/......bbb./b....bbb../bb..bbb.../.bbbbb..../..bbb...../...b......',
    moon: '...bb../..bb.../.bb..../.bb..../.bbb.../..bbbb./...bbb.',
    cat: 'b......b/bb....bb/bbbbbbbb/b.bbb.bb/bbbbbbbb/.bbbbbb.',
  }
  const signs = new Map()
  function pixelType(str, x, y, size, color, max) {
    if (!str) return
    const m = Math.round(Math.min(size, Math.max(20, max / [...str].length)))
    const k = str + '|' + color + '|' + m
    if (!signs.has(k)) {
      const b = document.createElement('canvas'),
        cc = b.getContext('2d')
      const small = m >= 52 ? 24 : 19
      b.width = Math.round(small * ([...str].length + 2))
      b.height = small * 2
      cc.font = '800 ' + small + 'px "PingFang SC","Microsoft YaHei",sans-serif'
      cc.textBaseline = 'middle'
      cc.textAlign = 'center'
      cc.fillStyle = color
      cc.fillText(str, b.width / 2, small + 1)
      let im = cc.getImageData(0, 0, b.width, b.height)
      for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 106 ? 255 : 0
      cc.putImageData(im, 0, 0)
      if (signs.size > 150) signs.clear()
      signs.set(k, { b, small })
    }
    const { b, small } = signs.get(k),
      w = (b.width * m) / small
    c.drawImage(b, x - w / 2, y - m, w, m * 2)
  }
  function darkPanel(x, y, w, h, st = '#73e9e2', fill = '#071326f3') {
    for (let [m, col] of [
      [10, night],
      [6, st],
      [2, fill],
    ]) {
      px(x - m, y, w + m * 2, h, col)
      px(x, y - m, w, h + m * 2, col)
    }
  }
  const particles = Array.from({ length: 700 }, () => [
    rand() * 1160,
    rand() * 2000,
    rand() * 25 + 6,
    0.16 + rand() * 0.84,
  ])
  function weather(f, kind, strength = 1, city = false) {
    if (kind === '晴夜') return
    if (kind === '流萤') {
      for (const [x, y, k, s] of particles.slice(0, 55)) {
        let dx = x + Math.sin(f * 0.023 + k) * 27,
          dy = (y - f * s * 1.12 + 1900) % 1640
        if (city && dy > 838 && dy < 1030) continue
        const a = (Math.sin(f * 0.11 + k) + 1) / 2
        c.save()
        c.globalAlpha = a
        lit(dx, dy, '#edff78ca', 14 * s + 7)
        px(dx, dy, 4, 4, '#fffeab')
        c.restore()
      }
      return
    }
    for (
      let n = 0;
      n < Math.min(particles.length, particles.length * strength * (kind === '雪' ? 1.55 : 1));
      n++
    ) {
      const [X, Y, l, s] = particles[n],
        snow = kind === '雪'
      const x = snow
        ? ((X + 27 * Math.sin(f * 0.049 + s * 7) + 1157 - f * 0.67 * s) % 1160) - 70
        : ((2320 + X - f * s * 6.2) % 1160) - 65
      const y = snow ? ((Y + f * (2 + 6.3 * s)) % 1840) - 92 : ((Y + f * (18 + 33 * s)) % 1810) - 70
      if (city && x > 103 && x < 850 && y > 857 && y < 1040) continue
      if (city && y > 540 && y < 827 && x > 57 && x < 869 && s < 0.88) continue
      if (snow) {
        const d = 3 + Math.floor(s * 7)
        px(x, y, d, d, s > 0.73 ? '#f6ffffc7' : '#d4e1ff82')
        if (s > 0.95) px(x + 1, y - 2, d - 2, d + 4, '#fffad9a5')
      } else
        for (let j = 0; j < l * s; j += 4)
          px(
            x - Math.floor(j / 10) * 2,
            y + j,
            s > 0.84 ? 2.6 : 1.6,
            3.8,
            s > 0.8 ? '#a5dbff76' : '#66bdff4f',
          )
    }
  }
  function signage(f, txt, x, y, tint, time) {
    const h = 105,
      w = 694
    reel(x - w / 2, y - h / 2 - 4, w, h + 9, () => {
      rect(x - w / 2, y - h / 2 - 4, w, h + 9, '#050c1b')
      for (let X = x - w / 2; X < x + w / 2; X += 7)
        for (let Y = y - h / 2; Y < y + h / 2; Y += 7) rect(X, Y, 3, 3, '#132033')
      if (f < 9) {
        for (let i = 0; i < 4; i++)
          rect(x - 121 + i * 64, y - 6, 39, 12, (i + Math.floor(f / 3)) % 4 ? '#244c5a' : ice)
        return
      }
      if (time) {
        const digits = txt.replace(':', '')
        for (let i = 0; i < 4; i++) {
          const xx = x + [-224, -132, 57, 149][i],
            phase = ease((f - 8 - i * 3) / 6),
            col = i < 2 ? ice : tint
          cluster(xx, y - 50 + (1 - phase) * 122, nums[Number(digits[i])], { 1: col }, 14.4)
          if (phase > 0.8) lit(xx + 38, y, col + '38', 94)
        }
        if (f >= 14 && f % 23 < 20) for (let y0 of [-23, 25]) px(x - 8, y + y0 - 7, 15, 15, ice)
        for (let side of [-1, 1])
          for (let i = 0; i < 3; i++) px(x + side * (298 - i * 14), y - 3, 6, 6, tint)
      } else {
        const bits = [...txt]
        const unit = Math.min(86, 615 / bits.length)
        bits.forEach((char, j) => {
          const xx = x + (j - (bits.length - 1) / 2) * unit
          let q = ease((f - 9 - j * 1.5) / 6)
          pixelType(char, xx, y + 122 * (1 - q), unit * 0.88, j < 2 ? tint : ice, unit)
        })
      }
      for (let j = -53; j <= 56; j += 4) rect(x - 347, y + j, 696, 1.2, '#0a142648')
      const sweep = (f - 19) * 46
      if (sweep > 0 && sweep < 708) rect(x - 350 + sweep, y - 55, 11, 114, '#fff7b43a')
    })
    if (f >= 16) lit(x + 95, y + 40, '#54ebdf14', 296)
  }
  function sky(f, art) {
    for (const [x, y, i] of art === 'city'
      ? [
          [245, 61, 0],
          [112, 216, 7],
          [793, 218, 12],
          [864, 119, 14],
          [617, 149, 22],
        ]
      : art === 'station'
        ? [
            [330, 587, 2],
            [462, 668, 13],
            [806, 556, 9],
            [272, 538, 17],
          ]
        : [
            [403, 158, 0],
            [781, 218, 8],
            [527, 162, 15],
          ]) {
      if ((f + i) % 33 < 11) {
        lit(x, y, '#FF5B778e', 17)
        spark(x, y, 3, '#FF8494')
      }
    }
  }
  function bubble(x, y, icon, t) {
    if (t < 0) return
    const s = kick(t / 6)
    transform(x, y - 4 * Math.sin(t * 0.15), 0, s, () => {
      for (const [d, col] of [
        [6, night],
        [0, '#FFF5D7'],
      ]) {
        px(-45 - d, -35, 90 + 2 * d, 70, col)
        px(-37, -42 - d, 74, 84 + 2 * d, col)
        for (let i = 0; i < 6; i++) px(-25 - d + i * 2, 39 + i * 4, 25 + 2 * d - i * 4, 4, col)
      }
      const shape = bits[icon] || bits.heart,
        unit = icon === 'letter' ? 5 : 7
      cluster(
        (-unit * shape.split('/')[0].length) / 2,
        (-unit * shape.split('/').length) / 2,
        shape,
        { b: icon === 'heart' ? '#fc5c4a' : '#1a4675' },
        unit,
      )
    })
  }
  function street(f, u, d, shot) {
    const left = d.train === '反向'
    sky(f, 'city')
    const t = (f * 1.12) % 366
    for (let i = 0; i < 8; i++) {
      const x = ((i * 23 + t) % 355) + 335
      if (x > 520 && x < 650) {
        px(x, 314, 11, 5, amber)
        px(x, 321, 9, 1, '#eb9677')
      }
    }
    for (let [x, y] of [
      [393, 1204],
      [842, 1116],
    ]) {
      for (let j = 0; j < 4; j++) {
        const a = j * PI * 0.5 + f * 0.268
        for (let k = 3; k < 22; k += 2)
          px(x + Math.cos(a) * k, y + Math.sin(a) * k, 3, 3, '#47779188')
      }
    }
    if (d.cat) roofCat(f)
    if (d.train !== '无列车') {
      c.save()
      if (left) {
        c.translate(941, 0)
        c.scale(-1, 1)
      }
      train(f * 0.9)
      c.restore()
    }
    lit(522, 678, '#fe732422', 234)
    lit(666, 724, '#55F9EF59', 109 + 15 * Math.cos(f * 0.24))
    if (u > 0.58 && u < 0.93)
      bubble(563, 602, d.screen === '进度' ? 'ok' : 'letter', (u - 0.58) * 66)
    const msg = shot.prop || d.time
    signage(f, msg, 472, 951, d.accent, /^\d\d:\d\d$/.test(msg))
    weather(f, d.weather, 0.89, true)
    if (d.weather === '雨')
      for (let i = 0; i < 25; i++) {
        const n = (f + i * 17) % 20,
          x = (137 * i + Math.floor((f + i * 17) / 20) * 113) % 930,
          y = [440, 816, 866, 1401, 1480][i % 5]
        if (n < 5) {
          px(x - n * 2, y - 2, n * 4, 2, '#B4EFFF85')
          for (let sign of [-1, 1]) px(x + n * 2 * sign, y - n * 1.7, 2, 2, '#93EFFFAA')
        }
      }
  }
  function screen(f, u, d, shot, insert) {
    const q = smooth((u - 0.08) / 0.62)
    if (insert?.frames)
      insert = insert.frames[Math.min(insert.frames.length - 1, Math.floor(f / 2))]
    const phrase = shot.prop || '收到新消息'
    c.save()
    c.beginPath()
    c.roundRect(365, 639, 401, 284, 35)
    c.clip()
    rect(353, 624, 421, 335, '#031126')
    const x = 565
    if (insert) {
      const k = Math.min(391 / insert.width, 269 / insert.height)
      c.drawImage(
        insert,
        x - insert.width * k * 0.5,
        778 - insert.height * k * 0.5,
        insert.width * k,
        insert.height * k,
      )
      if (shot.prop) {
        rect(358, 853, 418, 72, '#021226bd')
        pixelType(phrase, x, 884, 30, ice, 363)
      }
    } else if (d.screen === '进度') {
      if (u < 0.715) {
        for (let i = 0; i < 3; i++) {
          const y = 721 + i * 31,
            dx = [0, 33, 94][i]
          px(401, y, 322, 22, '#26334a')
          px(401 + dx, y, (((i + 7) * 32) % 161) + 120, 21, [ice, d.accent, '#829efa'][i])
        }
        px(402 + 313 * q, 696, 4, 127, '#ff755a')
        pixelType(Math.floor(q * 100) + '%', x, 863, 43, ice, 273)
      } else {
        cluster(516, 685, bits.ok, { b: ice }, 10)
        pixelType(phrase, x, 836, 47, d.accent, 365)
      }
      pixelType('CUT   /   01', x, 669, 21, '#72bebd', 311)
    } else if (d.screen === '文件') {
      for (let j = 0; j < 3; j++) {
        const Y = 690 + 55 * j
        px(409, Y, 28, 32, ice)
        px(452, Y + 6, 131 + 21 * j, 8, '#6e8fab')
        px(452, Y + 19, 93, 5, '#47657b')
        if (u > 0.12 + j * 0.142) cluster(664, Y, bits.ok, { b: d.accent }, 4)
      }
      pixelType(phrase, x, 868, 38, ice, 360)
    } else {
      const side = 6 * ease(u * 7)
      if (u > 0.01)
        cluster(x - 6 * side, 679 + Math.sin(f * 0.25) * 4, bits.letter, { b: d.accent }, side)
      const part = [...phrase]
        .slice(0, Math.max(0, Math.floor((u - 0.13) * [...phrase].length * 2.2)))
        .join('')
      pixelType(part, x, 801, 48, ice, 359)
      if (f % 25 < 15) px(x - 15, 857, 30, 5, ice)
    }
    for (let y = 632; y < 938; y += 5) px(348, y, 461, 1.38, '#01092165')
    px(346, 616 + ((2 * f) % 342), 451, 4, '#aadad124')
    c.restore()
  }
  function interior(f, u, d, shot, insert) {
    c.save()
    c.beginPath()
    c.rect(235, 89, 375, 252)
    c.rect(382, 339, 227, 162)
    c.rect(635, 90, 280, 350)
    c.clip()
    sky(f, 'studio')
    weather(f, d.weather, 0.96)
    if (d.train !== '无列车') {
      const x = 436 + ((f * 3.1) % 436)
      for (let j = 0; j < 13; j++) {
        let z = x - j * 18
        if (z > 463 && z < 712) {
          px(z, 408, 12, 8, amber)
          px(z, 415, 12, 2, '#ef8184')
        }
      }
    }
    c.restore()
    screen(f, u, d, shot, insert)
    lit(556, 787, '#36e2f421', 375)
    lit(293, 517, '#f58b2e25', 278)
    for (let i = 0; i < 4; i++) {
      const a = (i * 25 + f * 1.95) % 100
      c.save()
      c.globalAlpha = Math.sin(a * 0.01 * PI) * 0.41
      for (let j = 0; j < 14; j++) {
        let x = 724 + 8 * Math.sin((a + j) * 0.13) + 4 * i
        px(x, 1131 - a * 1.42 + j, 5, 5, '#c3deed')
      }
      c.restore()
    }
    for (let n = 0; n < 30; n++) {
      const x = 234 + ((83 * n + f * 0.55) % 445),
        y = 508 + ((61 * n + f * 0.37) % 759)
      if (x < 340 || y > 970) spark(x, y, 1, '#ffb6777a')
    }
  }
  function platform(f, u, d, shot) {
    sky(f, 'station')
    const dir = d.train === '反向' ? -1 : 1
    if (d.stationTrain && d.train !== '无列车') {
      c.save()
      c.beginPath()
      c.moveTo(78, 621)
      c.lineTo(941, 621)
      c.lineTo(941, 855)
      c.lineTo(391, 855)
      c.lineTo(354, 833)
      c.lineTo(308, 835)
      c.lineTo(287, 855)
      c.lineTo(73, 855)
      c.closePath()
      c.clip()
      c.translate(dir === 1 ? 1 : 941, 631)
      c.scale(0.48 * dir, 0.48)
      train((u - 0.21) * 60)
      c.restore()
    }
    c.save()
    c.beginPath()
    c.rect(73, 414, 868, 425)
    c.rect(0, 1371, 941, 301)
    c.clip()
    weather(f, d.weather, 0.82)
    c.restore()
    const name = shot.prop || '下一站'
    signage(Math.round(f * 0.83), name, 468, 331, d.accent, /^\d\d:\d\d$/.test(name))
    for (let i = 0; i < 16; i++) {
      let x = [800, 847, 179, 196, 66, 117][i % 6],
        Y = 1367 + ((i * 91) % 305)
      if ((f + 7 * i) % 32 < 11) px(x - 3, Y, 27, 3, '#ffd77f99')
    }
    lit(459, 147, '#ffbc4f4a', 248)
    if (d.cat && u > 0.52) bubble(607, 948, 'heart', (u - 0.52) * 73)
  }
  const names = { city: '楼外', studio: '工作室', station: '站台' }
  function caption(t, y) {
    if (!t) return
    const lines = t.split(/\n/).filter(Boolean)
    const width = Math.max(...lines.map((v) => [...v].length))
    const w = Math.min(828, Math.max(287, width * 49 + 134)),
      x = (941 - w) / 2,
      ht = lines.length * 68 + 23
    darkPanel(x, y - ht / 2, w, ht)
    lines.forEach((line, i) =>
      pixelType(line, 464, y + 68 * (i - (lines.length - 1) / 2), 46, '#fff5cd', w - 91),
    )
    for (let j = 0; j < 4; j++)
      px(x + w - 41 + j * 3, y + ht / 2 - 24 + j * 3, 21 - j * 6, 3, '#ffd363')
  }
  function breakText(s) {
    let arr = [...s]
    if (arr.length <= 15) return s
    const pivot = arr.slice(6, 15).findIndex((v) => /[，。！？；、]/.test(v))
    const n = pivot === -1 ? Math.ceil(arr.length / 2) : pivot + 7
    return arr.slice(0, n).join('') + '\n' + arr.slice(n).join('')
  }
  function draw(d, frame, insert = null) {
    let i = 0,
      t = frame
    while (i < d.shots.length - 1 && t >= d.shots[i].frames) t -= d.shots[i++].frames
    const shot = d.shots[i],
      u = clamp(t / (shot.frames - 1)),
      scene = shot.place
    c.save()
    c.scale(W / 941, H / 1672)
    c.imageSmoothingEnabled = false
    c.save()
    if (shot.close) {
      const [x, y, k] =
        scene === 'studio'
          ? [529, 799, 1.67]
          : scene === 'city'
            ? [466, 757, 1.23]
            : [433, 744, 1.32]
      c.translate(470.5, 836)
      c.scale(k, k)
      c.translate(-x, -y)
    }
    c.drawImage(plates[scene], 0, 0, 941, 1672)
    if (d.weather === '雪') {
      rect(0, 0, 941, 1672, '#82bcff32')
    }
    if (d.weather === '流萤') {
      rect(0, 0, 941, 1672, '#2d753728')
    }
    const f = Math.round((t * 24) / 24)
    if (scene === 'city') street(f, u, d, shot)
    if (scene === 'studio') interior(f, u, d, shot, insert)
    if (scene === 'station') platform(f, u, d, shot)
    c.restore()
    if (d.caption)
      caption(breakText(shot.line), scene === 'city' ? 1303 : scene === 'station' ? 1445 : 1435)
    c.restore()
    return i
  }
  return draw
}
