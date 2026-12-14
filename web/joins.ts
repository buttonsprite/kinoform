import type { JoinPlan } from '../src/joins.ts'
type C = CanvasRenderingContext2D
const clamp = (t: number) => Math.max(0, Math.min(1, t))
const smooth = (t: number) => {
  const v = clamp(t)
  return v * v * (3 - 2 * v)
}
const pi = Math.PI

// A cut takes two full compositions. The first is pinned to its editorial
// out-frame so a random seek, preview, and offline export see the same plate.
export function transition(
  ctx: C,
  prev: HTMLCanvasElement,
  scratch: HTMLCanvasElement,
  plan: JoinPlan,
  n: number,
) {
  const now = ctx.canvas,
    W = now.width,
    H = now.height
  if (scratch.width !== W || scratch.height !== H) {
    scratch.width = W
    scratch.height = H
  }
  scratch.getContext('2d')!.drawImage(now, 0, 0)
  const t = clamp((n - plan.start + 1) / (plan.frames + 1)),
    u = smooth(t),
    x = W / 2,
    y = H / 2
  const unit = Math.min(W, H) / 720
  const paper = '#fff2cb',
    black = '#101317',
    rust = '#bb4931',
    jade = '#286458',
    gold = '#ffb245'
  const draw = (src: HTMLCanvasElement, dx = 0, dy = 0, w = W, h = H) =>
    ctx.drawImage(src, dx, dy, w, h)
  const rect = (a: number, b: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(a, b, w, h)
  }
  const circle = (x: number, y: number, r: number) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * pi)
  }
  const move = (angle: number, z: number, dx: number, dy: number, fn: () => void) => {
    ctx.save()
    ctx.translate(x + dx, y + dy)
    ctx.rotate(angle)
    ctx.scale(z, z)
    ctx.translate(-x, -y)
    fn()
    ctx.restore()
  }
  ctx.save()
  if (plan.kind === 'lens') {
    const cx = plan.x * W + (x - plan.x * W) * u,
      cy = plan.y * H + (y - plan.y * H) * u
    const r =
      Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) *
      (0.13 * smooth(t * 4) + 0.87 * smooth((t - 0.24) / 0.76))
    move(-u * 0.07, 1 + 0.29 * u, 0, 0, () => draw(prev))
    rect(0, 0, W, H, 'rgba(1,9,15,' + 0.72 * u + ')')
    ctx.save()
    circle(cx, cy, r + 33 * unit)
    ctx.fillStyle = black
    ctx.fill()
    circle(cx, cy, r + 4 * unit)
    ctx.lineWidth = 4 * unit
    ctx.strokeStyle = gold
    ctx.stroke()
    ctx.translate(cx, cy)
    ctx.rotate(-1.7 * u)
    for (let j = 0; j < 100; j++) {
      ctx.rotate(pi / 50)
      rect(r + 10 * unit, -unit, (j % 5 === 0 ? 16 : 7) * unit, 2 * unit, j % 5 ? paper : gold)
    }
    ctx.restore()
    ctx.save()
    circle(cx, cy, r)
    ctx.clip()
    move(0.095 * (1 - u), 1 + 0.65 * (1 - u), 0, 0, () => draw(scratch))
    const fl = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
    fl.addColorStop(0, '#95d9ec80')
    fl.addColorStop(0.39, '#badfff00')
    fl.addColorStop(1, '#163e6e48')
    ctx.globalAlpha = 1 - u
    ctx.fillStyle = fl
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  } else if (plan.kind === 'strip') {
    const v = smooth((t - 0.08) / 0.84),
      a = Math.sin(t * pi)
    rect(0, 0, W, H, '#130f0b')
    move(0.14 * a, 1 - 0.27 * a, 0, 0, () => {
      for (let i = -1; i <= 4; i++) {
        const left = (i - v * 3) * (W + 27 * unit)
        const src = i < 2 ? prev : scratch
        if (i === 1 || i === 2) ctx.filter = 'sepia(85%) contrast(145%)'
        draw(src, left)
        ctx.filter = 'none'
        for (let j = 0; j < 19; j++)
          for (const pos of [-49 * unit, H + 15 * unit]) {
            rect(left + ((j + 0.12) * W) / 19, pos, W / 30, 32 * unit, '#fff3cc')
          }
      }
    })
    ctx.globalAlpha = Math.sin(pi * t) * 0.4
    rect(0, 0, W, H, t < 0.5 ? '#e45517' : '#e9a93c')
  } else if (plan.kind === 'print') {
    draw(scratch)
    const shrink = smooth(t * 2.6),
      s = 1 - 0.47 * shrink
    const slide = smooth((t - 0.45) / 0.55)
    move(
      -0.14 * shrink + 0.5 * slide,
      s,
      -W * 0.13 * shrink - W * 0.85 * slide,
      -H * slide * 0.6,
      () => {
        ctx.shadowColor = '#0c0808a8'
        ctx.shadowBlur = 38 * unit
        ctx.shadowOffsetY = 19 * unit
        rect(-24 * unit, -24 * unit, W + 48 * unit, H + 116 * unit, '#fff2d9')
        ctx.shadowColor = 'transparent'
        draw(prev)
        rect(W * 0.33, -47 * unit, W * 0.34, 76 * unit, '#c9be9ebd')
        rect(38 * unit, H + 36 * unit, W * 0.38, 6 * unit, black)
        for (let j = 0; j < 45; j++)
          rect(W - (24 + 6 * j) * unit, H + 22 * unit, ((j % 3) + 1) * unit, 37 * unit, black)
      },
    )
    if (t < 0.35) rect(0, 0, W, H, 'rgba(255,246,217,' + 0.74 * Math.sin((pi * t) / 0.35) + ')')
  } else if (plan.kind === 'flip') {
    // Fold the two halves around a physical horizontal hinge. Stagger columns.
    const cols = W >= H ? 7 : 5,
      cell = W / cols
    rect(0, 0, W, H, '#29181a')
    for (let i = 0; i < cols; i++) {
      const v = clamp((t - (0.23 * i) / (cols - 1)) / 0.77)
      const a = smooth(v) * pi
      const edge = Math.round(cell * i),
        w = Math.round(cell * (i + 1)) - edge
      const flap = (src: HTMLCanvasElement, top: boolean, h: number) => {
        if (h < 0.5) return
        ctx.drawImage(src, edge, top ? 0 : y, w, y, edge, top ? y - h : y, w, h)
      }
      if (v <= 0 || v >= 1) {
        ctx.drawImage(v <= 0 ? prev : scratch, edge, 0, w, H, edge, 0, w, H)
        continue
      }
      flap(scratch, true, y)
      flap(prev, false, y)
      const open = Math.sin(a),
        height = y * Math.abs(Math.cos(a))
      rect(edge, 0, w, H, 'rgba(30,5,0,' + 0.56 * open + ')')
      flap(v < 0.5 ? prev : scratch, v < 0.5, height)
      rect(edge, v < 0.5 ? y - height : y, w, height, 'rgba(255,233,183,' + 0.32 * open + ')')
      rect(edge - unit * 2, 0, unit * 5, H, 'rgba(32,10,9,' + open + ')')
      rect(edge, y - 4 * unit, w, 8 * unit, 'rgba(29,8,8,' + open + ')')
      for (const q of [edge + 8 * unit, edge + w - 8 * unit]) {
        circle(q, y, 7 * unit * open)
        ctx.fillStyle = paper
        ctx.fill()
      }
    }
  } else if (plan.kind === 'spin') {
    const a = Math.sin(t * pi)
    rect(0, 0, W, H, jade)
    const r = Math.hypot(x, y)
    for (let j = 0; j < 48; j++)
      move((j * pi) / 24 + u * 0.55, 1, 0, 0, () => {
        rect(x, y - 1, r, 2 * unit, '#fff6bc44')
      })
    // The incoming card is printed upside down on the other side of the pivot.
    for (const i of [0, 1]) {
      const angle = (u - i) * pi
      if ((i === 0 && t > 0.77) || (i === 1 && t < 0.23)) continue
      ctx.globalAlpha = i === 0 ? 1 - smooth((t - 0.51) / 0.24) : smooth((t - 0.24) / 0.25)
      move(
        angle,
        (0.98 + 0.02 * Math.cos(angle)) * (1 - 0.22 * a),
        Math.sin(angle) * W * 0.226,
        -(Math.sin(angle / 2) ** 2) * H * 0.47,
        () => {
          rect(-23 * unit, -23 * unit, W + 46 * unit, H + 46 * unit, paper)
          rect(-8 * unit, -8 * unit, W + 16 * unit, H + 16 * unit, rust)
          draw(i === 0 ? prev : scratch)
        },
      )
    }
  } else if (plan.kind === 'pan') {
    const t2 = smooth((t - 0.06) / 0.88)
    const vv = W - Math.round(t2 * W)
    const power = Math.sin(t2 * pi)
    draw(prev, vv - W)
    draw(scratch, vv)
    for (let j = -4; j <= 4; j++)
      if (j) {
        const off = j * W * 0.014 * power
        ctx.globalAlpha = power * 0.12
        draw(prev, vv - W + off)
        draw(scratch, vv + off)
      }
    ctx.globalAlpha = 1
    for (const i of [-1, 0, 1]) {
      const X = vv + i * W * 0.36
      const w = (i === 0 ? 0.19 : 0.05) * W * power
      rect(X - w / 2, 0, w, H, jade)
      rect(X - w * 0.41, 0, w * 0.82, H, paper)
      rect(X - w * 0.34, 0, w * 0.68, H, rust)
    }
  }
  ctx.restore()
}
