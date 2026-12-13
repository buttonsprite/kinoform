import { sample } from '../src/scene.ts'
import { FPS, message, type FilmStyle } from '../src/film.ts'
import {
  eventSpec,
  lanes,
  origins,
  styleFromTracks,
  tracksSpec,
  type TrackEvent,
  type Tracks,
  type Lane,
} from '../src/tracks.ts'
import type { Asset } from '../src/variety.ts'
import { download } from './film-api.ts'

const el = (key: string) => document.getElementById('rt-' + key)!
const field = (key: string) => el(key) as HTMLInputElement
const pick = (key: string) => el(key) as HTMLSelectElement
const txt = (tag: string, str: string) => {
  const n = document.createElement(tag)
  n.textContent = str
  return n
}
const fmt = (frame: number) => {
  const t = Math.floor(frame / FPS)
  return (
    String(Math.floor(t / 60)).padStart(2, '0') +
    ':' +
    String(t % 60).padStart(2, '0') +
    '.' +
    String(Math.round(((frame % FPS) * 1000) / FPS)).padStart(3, '0')
  )
}
const seconds = (f: number) => String(+(f / FPS).toFixed(3))
const colors = {
  picture: '#99bde3',
  caption: '#c4db9d',
  title: '#ffcc7b',
  sticker: '#d4b1ff',
  fx: '#7bd4c6',
  cut: '#ff9d88',
  audio: '#9fa8b9',
}

export function reviewer(assets: Asset[], apply: (style: FilmStyle) => void) {
  const dlg = el('dialog') as HTMLDialogElement
  let data: Tracks,
    index = -1,
    frame = 0,
    url = '',
    unsaved = false
  const video = el('video') as HTMLVideoElement
  function clean() {
    video.pause()
    video.removeAttribute('src')
    video.load()
    if (url) URL.revokeObjectURL(url)
    url = ''
  }
  function attempt(fn: () => void) {
    try {
      el('error').textContent = ''
      fn()
    } catch (e) {
      el('error').textContent = message(e)
    }
  }
  function mark() {
    const e = data?.events[index],
      box = el('bounds')
    box.hidden = true
    if (
      !url ||
      !e ||
      frame < e.from ||
      frame >= (e.to ?? e.from + 1) ||
      e.x === undefined ||
      e.y === undefined ||
      !video.videoWidth
    )
      return
    const ratio = Math.min(
      video.clientWidth / video.videoWidth,
      video.clientHeight / video.videoHeight,
    )
    const w = video.videoWidth * ratio,
      h = video.videoHeight * ratio
    const p = e.path ? sample(e.path, frame) : null
    const sw = p?.width ?? e.area?.[0] ?? 0.04,
      sh = (sw * (e.area?.[1] ?? 0.04)) / Math.max(0.001, e.area?.[0] ?? 0.04)
    Object.assign(box.style, {
      width: w * sw + 'px',
      height: h * sh + 'px',
      left: (video.clientWidth - w) / 2 + ((p?.x ?? e.x) - sw / 2) * w + 'px',
      top: (video.clientHeight - h) / 2 + ((p?.y ?? e.y) - sh / 2) * h + 'px',
      borderColor: colors[e.lane],
      transform: 'rotate(' + (p?.angle ?? 0) + 'rad)',
    })
    box.hidden = false
  }
  new ResizeObserver(mark).observe(video)
  video.onloadedmetadata = () => {
    if (url) {
      video.currentTime = (data.offset + frame) / FPS
      mark()
    }
  }
  function playhead(f: number, seek = true) {
    frame = Math.max(0, Math.min(data.frames - 1, f))
    field('seek').value = String(frame)
    el('stamp').textContent = fmt(frame + data.offset)
    el('lanes').style.setProperty('--where', (100 * frame) / data.frames + '%')
    if (seek && url) video.currentTime = (frame + data.offset) / FPS
    mark()
    const pos = ((el('lanes').offsetWidth - 88) * frame) / data.frames + 88
    const scroller = el('scroll')
    if (pos < scroller.scrollLeft + 88 || pos > scroller.scrollLeft + scroller.clientWidth - 16)
      scroller.scrollLeft = Math.max(0, pos - scroller.clientWidth * 0.44)
    const now = data.events.filter((e) => frame >= e.from && frame < (e.to ?? e.from + 1))
    const chips = now.map((e) => {
      const chip = txt(
        'button',
        e.label +
          (e.origin === 'estimate' && e.y !== undefined ? ' · ' + Math.round(100 * e.y) + '%' : ''),
      )
      chip.style.borderColor = colors[e.lane]
      chip.onclick = () => select(data.events.indexOf(e), false)
      return chip
    })
    el('live').replaceChildren(...chips)
  }
  function options(id?: string) {
    const asset = pick('asset')
    const allowed = assets.filter((a) => a.id.startsWith(pick('lane').value + '.'))
    asset.replaceChildren(
      new Option('仅记录观察', ''),
      ...allowed.map((a) => new Option(a.name, a.id)),
    )
    asset.value = id ?? ''
    asset.disabled = !allowed.length
  }
  function select(i: number, seek = true) {
    if (unsaved && i !== index) {
      try {
        commit()
      } catch (e) {
        el('error').textContent = message(e)
        return
      }
    }
    index = i
    const event = data.events[i]
    el('form').hidden = !event
    if (!event) return
    pick('lane').value = event.lane
    options(event.asset)
    field('label').value = event.label
    field('from').value = seconds(event.from + data.offset)
    field('to').value = event.to === null ? '' : seconds(event.to + data.offset)
    field('motion').value = event.motion
    field('rule').value = event.rule
    pick('role').value = event.role ?? ''
    field('x').value = event.x === undefined ? '' : String(+(event.x * 100).toFixed(1))
    field('y').value = event.y === undefined ? '' : String(+(event.y * 100).toFixed(1))
    field('scale').value = event.scale === undefined ? '' : String(event.scale)
    field('use').checked = event.use
    const span = (event.to ?? 0) - event.from - 1
    el('dock').hidden = !event.form || span < 2
    if (event.form && span >= 2) {
      for (const name of ['land', 'takeover'] as const)
        field(name).value = seconds(event.from + data.offset + Math.round(event.form[name] * span))
    }
    const area = event.area
      ? ' · 宽 ' +
        Math.round(event.area[0] * 100) +
        '%，高 ' +
        Math.round(event.area[1] * 100) +
        '%'
      : ''
    el('evidence').textContent =
      origins[event.origin] + area + (event.evidence ? ' · ' + event.evidence : '')
    el('error').textContent = ''
    for (const btn of el('lanes').querySelectorAll('button'))
      btn.setAttribute('aria-current', String(Number(btn.dataset.idx) === i))
    if (seek) {
      video.pause()
      playhead(event.from)
    } else mark()
  }
  function layout() {
    const list = el('lanes')
    list.replaceChildren()
    const ordered = data.events.map((e, i) => ({ e, i })).sort((a, b) => a.e.from - b.e.from)
    for (const lane of Object.keys(lanes) as Lane[]) {
      const row = document.createElement('div'),
        title = txt('span', lanes[lane])
      const bars = document.createElement('div')
      row.className = 'rt-lane'
      bars.className = 'rt-bars'
      const ends: number[] = []
      for (const { e, i } of ordered) {
        if (lane !== e.lane) continue
        let level = ends.findIndex((end) => end <= e.from)
        if (level < 0) level = ends.length
        ends[level] = e.to ?? e.from + 1
        const b = txt('button', e.label)
        b.dataset.idx = String(i)
        b.title = fmt(e.from + data.offset) + ' · ' + e.label + ' · ' + origins[e.origin]
        b.setAttribute('aria-label', b.title)
        b.style.setProperty('--tint', colors[lane])
        b.dataset.origin = e.origin
        b.style.left = (100 * e.from) / data.frames + '%'
        b.style.width = e.to === null ? '5px' : (100 * (e.to - e.from)) / data.frames + '%'
        b.style.top = level * 28 + 3 + 'px'
        b.onclick = () => select(i)
        bars.append(b)
      }
      bars.style.height = Math.max(1, ends.length) * 28 + 4 + 'px'
      bars.onclick = (event) => {
        if (event.target === bars) {
          video.pause()
          playhead(
            Math.round(
              ((event.clientX - bars.getBoundingClientRect().left) * data.frames) /
                bars.offsetWidth,
            ),
          )
        }
      }
      row.append(title, bars)
      list.append(row)
    }
    el('count').textContent =
      data.events.length + ' 项 · ' + data.events.filter((e) => e.use).length + ' 项选入风格'
    el('end').textContent = fmt(data.frames + data.offset)
    el('start').textContent = fmt(data.offset)
    list.style.minWidth = Math.min(18000, Math.max(640, (data.frames / FPS) * 19)) + 'px'
    field('seek').max = String(data.frames - 1)
    playhead(frame)
  }
  function commit() {
    if (index < 0) return
    if (!field('from').value) throw Error('缺少入点')
    const prev = data.events[index]
    const v = (key: string) => field(key).value.trim()
    const at = (key: string) => Math.round(Number(v(key)) * FPS) - data.offset
    let form = prev.form
    if (form && !el('dock').hidden) {
      const duration = at('to') - at('from') - 1
      if (duration < 2) throw Error('动作至少需要三帧')
      const corrected = (name: 'land' | 'takeover') => {
        const n = at(name) - at('from')
        return n === Math.round(form![name] * duration) ? form![name] : n / duration
      }
      form = { ...form, land: corrected('land'), takeover: corrected('takeover') }
    }
    const edit = eventSpec.parse({
      ...prev,
      form,
      lane: v('lane'),
      label: v('label'),
      motion: v('motion'),
      asset: v('asset') || undefined,
      from: at('from'),
      to: v('to') ? at('to') : null,
      origin: 'review',
      rule: v('rule'),
      role: v('role') || undefined,
      use: field('use').checked,
      x: v('x') ? +v('x') / 100 : undefined,
      y: v('y') ? +v('y') / 100 : undefined,
      scale: v('scale') ? +v('scale') : undefined,
    })
    if (edit.from >= data.frames || (edit.to ?? 0) > data.frames) throw Error('时间超出参考区间')
    data.events[index] = edit
    unsaved = false
    layout()
    select(index, false)
  }
  for (const [id, name] of Object.entries(lanes)) pick('lane').add(new Option(name, id))
  el('form').oninput = () => {
    unsaved = true
  }
  pick('lane').onchange = () => {
    options()
    unsaved = true
  }
  el('add').onclick = () =>
    attempt(() => {
      if (unsaved) commit()
      data.events.push(
        eventSpec.parse({
          from: frame,
          to: Math.min(data.frames, frame + FPS),
          lane: 'title',
          label: '新观察',
          origin: 'observation',
        }),
      )
      layout()
      select(data.events.length - 1)
      field('label').select()
    })
  el('confirm').onclick = () => attempt(commit)
  el('remove').onclick = () => {
    unsaved = false
    data.events.splice(index, 1)
    layout()
    select(Math.min(index, data.events.length - 1))
  }
  el('close').onclick = () =>
    attempt(() => {
      if (unsaved) commit()
      dlg.close()
    })
  dlg.oncancel = (e) => {
    if (unsaved) {
      e.preventDefault()
      attempt(() => {
        commit()
        dlg.close()
      })
    }
  }
  dlg.onclose = () => video.pause()
  el('prev').onclick = () => {
    video.pause()
    playhead(frame - 1)
  }
  el('next').onclick = () => {
    video.pause()
    playhead(frame + 1)
  }
  field('seek').oninput = () => {
    video.pause()
    playhead(+field('seek').value)
  }
  video.ontimeupdate = () => {
    if (!video.paused) playhead(Math.floor(video.currentTime * FPS) - data.offset, false)
  }
  el('export').onclick = () =>
    attempt(() => {
      if (unsaved) commit()
      download(
        new Blob([JSON.stringify(tracksSpec.parse(data), null, 2)], { type: 'application/json' }),
        '参考拆解.tracks.json',
      )
    })
  el('apply').onclick = () =>
    attempt(() => {
      if (unsaved) commit()
      apply(styleFromTracks(data))
      dlg.close()
    })
  return {
    clear() {
      clean()
      unsaved = false
    },
    open(t: Tracks, file?: File) {
      if (data !== t) {
        clean()
        data = t
        index = t.events.length ? 0 : -1
        frame = 0
        unsaved = false
        if (file?.type.startsWith('video/') || file?.name.match(/\.(mov|mp4|webm)$/i)) {
          url = URL.createObjectURL(file)
          video.src = url
        }
      }
      video.hidden = el('frame').hidden = !url
      el('description').textContent = data.step
        ? '每约 ' + data.step + ' 帧取样 · 虚线为推测，须对照原片'
        : data.events.some((e) => e.origin === 'observation')
          ? '观察区间按原记录标注，单点不推测时长。'
          : '工程时序 · 点击条目可修正或选入风格'
      dlg.showModal()
      layout()
      select(index)
    },
  }
}
