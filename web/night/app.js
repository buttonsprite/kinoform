import { foley } from './foley.js'
import { total, places, demo, draft, clean } from './story.js'
import { painter } from './draw.js'
import { movie, mixSound, screenClip } from './audio.js'
const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s))
const el = (tag, cls = '') => {
  let a = document.createElement(tag)
  a.className = cls
  return a
}
let film = demo(0),
  pics = {},
  samples = {},
  photo = null,
  voice = null,
  frame = 41,
  playing = false,
  dirty = false,
  ctx,
  source,
  stamp = 0,
  abort,
  draw,
  toast
const icons = {
  play: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6 4v16L20 12z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path stroke-width="5" d="M7 4v16M17 4v16"/></svg>',
}
function talk(msg) {
  clearTimeout(toast)
  $('#notice').hidden = false
  $('#notice').textContent = msg
  toast = setTimeout(() => ($('#notice').hidden = true), 4300)
}
function safe(fn) {
  return async (...args) => {
    try {
      await fn(...args)
    } catch (e) {
      document.body.dataset.loaded = 'error'
      talk(e.message || String(e))
      console.error(e)
    }
  }
}
function bytes(s) {
  return Uint8Array.from(atob(s), (v) => v.charCodeAt(0))
}
const pack = JSON.parse($('#plates').textContent)
const image = async (url) => {
  const m = new Image()
  m.src = url
  await m.decode()
  return m
}
function download(data, name, type) {
  const a = el('a')
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
function readUrl(f) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = reject
    r.readAsDataURL(f)
  })
}
const decode = (buf) => new OfflineAudioContext(2, 100, 48000).decodeAudioData(buf)
async function asset(item, mode) {
  if (!item) return null
  if (
    typeof item.name !== 'string' ||
    typeof item.data !== 'string' ||
    !item.data.includes(';base64,') ||
    item.data.length > 46000000
  )
    throw Error('素材记录损坏或过大')
  const raw = bytes(item.data.slice(item.data.indexOf(',') + 1))
  if (mode === 'photo') {
    if (/^data:video\/(mp4|webm|quicktime);base64,/.test(item.data))
      return { ...item, value: await screenClip(raw, item.data.slice(5, item.data.indexOf(';'))) }
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(item.data))
      throw Error('请选 PNG、JPG、WebP 或短录屏')
    return { ...item, value: await image(item.data) }
  }
  const value = await decode(raw.buffer)
  if (value.duration > 135.004) throw Error('口播超过 135 秒，请先选取短段。')
  return { ...item, value }
}
function dirtyLabel(flag = true) {
  dirty = flag
  $('#changes').textContent = flag ? '未保存' : ''
}
function tick(n) {
  if (!draw) return
  frame = Math.max(0, Math.min(total(film) - 1, Math.floor(n)))
  const i = draw(film, frame, photo?.value)
  $('#clock').textContent = (frame / 24).toFixed(1) + ' / ' + (total(film) / 24).toFixed(1) + ' s'
  $('#seek').value = frame
  for (const row of $$('.cut, #rail button')) row.classList.toggle('current', +row.dataset.i === i)
}
function stop() {
  if (source) {
    source.stop()
    source = null
  }
  ++stamp
  playing = false
  $('#play').innerHTML = icons.play
  $('#play').setAttribute('aria-label', '播放')
}
function jump(n) {
  stop()
  tick(n)
}
let startFresh = true,
  muted = false
async function toggle() {
  if (!draw) return
  if (playing) {
    stop()
    return
  }
  if (startFresh || frame === total(film) - 1) tick(0)
  startFresh = false
  playing = true
  $('#play').innerHTML = icons.pause
  $('#play').setAttribute('aria-label', '暂停')
  const gen = ++stamp
  if (!ctx) ctx = new AudioContext({ sampleRate: 48000 })
  await ctx.resume()
  if (gen !== stamp) return
  const signal = mixSound(film, samples, voice?.value),
    base = frame,
    initial = ctx.currentTime
  if (signal) {
    source = ctx.createBufferSource()
    source.buffer = signal
    source.connect(ctx.destination)
    if (muted) source.disconnect()
    source.start(initial, base / 24)
  }
  const update = () => {
    if (gen !== stamp) return
    const n = base + Math.floor((ctx.currentTime - initial) * 24)
    if (n >= total(film)) {
      stop()
      tick(total(film) - 1)
      return
    }
    if (n !== frame) tick(n)
    requestAnimationFrame(update)
  }
  update()
}
const btn = (label, fn, tip = '') => {
  const b = el('button')
  b.textContent = label
  b.onclick = safe(fn)
  b.title = tip || label
  b.setAttribute('aria-label', b.title)
  return b
}
function shotStart(i) {
  return film.shots.slice(0, i).reduce((n, s) => n + s.frames, 0)
}
function focusShot(i) {
  startFresh = false
  jump(shotStart(i) + Math.round(film.shots[i].frames * 0.64))
}
function docs() {
  const files = $('#files')
  files.replaceChildren()
  for (const [label, data] of [
    [photo?.value?.frames ? '录屏' : '截图', photo],
    ['口播', voice],
  ])
    if (data) {
      const b = btn(
        label +
          ' · ' +
          data.name +
          (label === '口播' ? '  ' + data.value.duration.toFixed(1) + ' 秒' : '') +
          '  ×',
        () => {
          stop()
          if (label === '口播') voice = null
          else {
            photo?.value?.frames?.forEach((frame) => frame.close())
            photo = null
          }
          dirtyLabel()
          docs()
          tick(frame)
        },
        '移除' + label,
      )
      b.className = 'badge'
      files.append(b)
    }
}
function updated(i, redraw = false) {
  dirtyLabel()
  stop()
  if (redraw) ui()
  focusShot(i)
}
function list() {
  const parent = $('#shots'),
    rail = $('#rail')
  parent.replaceChildren()
  rail.replaceChildren()
  film.shots.forEach((s, i) => {
    const item = el('div', 'cut')
    item.dataset.i = i
    const preview = btn('', () => focusShot(i), '预览第 ' + (i + 1) + ' 镜')
    preview.className = 'thumb'
    const img = el('img')
    img.alt = ''
    img.src = pics[s.place].src
    const tm = el('span', 'mono')
    tm.textContent = (shotStart(i) / 24).toFixed(2) + 's'
    preview.append(img, tm)
    const area = el('div', 'cutmain'),
      top = el('div', 'cutTop'),
      select = el('select')
    for (const [k, v] of Object.entries(places)) select.add(new Option(v, k))
    select.value = s.place
    select.setAttribute('aria-label', '第 ' + (i + 1) + ' 镜地点')
    select.onchange = () => {
      s.place = select.value
      s.prop = s.place === 'city' ? film.time : s.place === 'studio' ? '一条新消息' : '下一站'
      updated(i, true)
    }
    const length = el('label', 'duration'),
      duration = el('input')
    duration.type = 'number'
    duration.min = 1
    duration.max = 15
    duration.step = 'any'
    duration.value = +(s.frames / 24).toFixed(2)
    duration.setAttribute('aria-label', '时长（秒）')
    duration.onchange = () => {
      s.frames = Math.min(360, Math.max(24, Math.round(Number(duration.value) * 24) || 72))
      updated(i, true)
    }
    const second = el('small')
    second.textContent = 's'
    length.append(duration, second)
    const bar = el('div', 'btns')
    const lens = btn(
      s.close ? '近景' : '全景',
      () => {
        s.close = !s.close
        updated(i, true)
      },
      '切换景别 ' + (i + 1),
    )
    lens.style.color = s.close ? 'var(--ice)' : 'var(--dim)'
    bar.append(lens)
    for (const [name, v, k] of [
      ['上移', '↑', -1],
      ['下移', '↓', 1],
      ['移除', '×', 0],
    ]) {
      const b = btn(
        v,
        () => {
          film.shots.splice(i, 1)
          if (k) film.shots.splice(i + k, 0, s)
          updated(Math.min(film.shots.length - 1, i + k), true)
        },
        name + '镜头 ' + (i + 1),
      )
      b.disabled = (k === 0 && film.shots.length < 2) || i + k < 0 || i + k >= film.shots.length
      bar.append(b)
    }
    top.append(select, length, bar)
    area.append(top)
    for (const [k, t] of [
      ['line', '对白'],
      ['prop', s.place === 'city' ? '灯牌' : s.place === 'station' ? '站牌' : '屏幕'],
    ]) {
      const label = el('label', 'field'),
        input = el('input')
      label.textContent = t
      input.maxLength = k === 'line' ? 30 : 10
      input.value = s[k]
      input.oninput = () => {
        s[k] = input.value
        updated(i)
      }
      input.onfocus = () => focusShot(i)
      label.append(input)
      area.append(label)
    }
    item.append(preview, area)
    parent.append(item)
    const part = btn(places[s.place], () => focusShot(i), '跳到镜头 ' + (i + 1))
    part.style.flexGrow = s.frames
    part.dataset.i = i
    rail.append(part)
  })
  $('#add').disabled = film.shots.length >= 9
}
function ui() {
  for (const k of ['time', 'weather', 'screen', 'train', 'brief']) $('#' + k).value = film[k]
  for (const k of ['cat', 'audio', 'caption', 'stationTrain']) $('#' + k).checked = film[k]
  $('#seek').max = total(film) - 1
  list()
  docs()
  tick(frame)
}
function swap(next) {
  stop()
  film = clean(next)
  frame = Math.round(0.66 * film.shots[0].frames)
  startFresh = true
  ui()
  dirtyLabel()
}
$('#generate').onclick = safe(() => {
  const next = draft($('#brief').value)
  swap(next)
  talk('已排好 ' + film.shots.length + ' 个镜头，可逐镜调整。')
})
$('#brief').oninput = () => {
  film.brief = $('#brief').value
  dirtyLabel()
}
$('#brief').onkeydown = (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#generate').click()
}
$('#add').onclick = () => {
  if (film.shots.length < 9) {
    film.shots.push({ place: 'city', frames: 72, line: '', prop: film.time })
    updated(film.shots.length - 1, true)
  }
}
for (const k of ['time', 'weather', 'screen', 'train', 'cat', 'audio', 'caption', 'stationTrain'])
  $('#' + k).onchange = (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    if (k === 'time') {
      if (!/^\d\d:\d\d$/.test(value)) return ui()
      for (const shot of film.shots)
        if (shot.place === 'city' && (shot.prop === film.time || !shot.prop)) shot.prop = value
    }
    film[k] = value
    dirtyLabel()
    stop()
    list()
    const i = film.shots.findIndex(
      (v) => v.place === (k === 'screen' ? 'studio' : k === 'stationTrain' ? 'station' : 'city'),
    )
    if (k === 'stationTrain' && i >= 0) {
      startFresh = false
      jump(shotStart(i) + Math.floor(film.shots[i].frames * 0.48))
    } else if (i >= 0 && ['screen', 'time', 'train', 'cat', 'weather', 'stationTrain'].includes(k))
      focusShot(i)
    else tick(frame)
  }
$('#seek').oninput = (e) => {
  startFresh = false
  jump(Number(e.target.value))
}
$('#play').onclick = $('#canvas').onclick = safe(toggle)
$('#sound').onclick = () => {
  muted = !muted
  $('#sound').setAttribute('aria-pressed', !muted)
  if (source) {
    source.disconnect()
    if (!muted) source.connect(ctx.destination)
  }
}
$('#save').onclick = safe(() => {
  const file = (x) => (x ? { name: x.name, data: x.data } : null)
  const obj = { ...film, photo: file(photo), voice: file(voice) }
  download(JSON.stringify(obj), film.label + '.night.json', 'application/json')
  dirtyLabel(false)
  talk('项目已保存，可在此片场重新打开。')
})
async function restoreProject(obj) {
  if (obj?.format !== 'nightline/1') throw Error('请打开 .night.json 文件')
  stop()
  const next = clean(obj)
  if (dirty && !confirm('打开这个项目会切换当前内容。继续吗？')) return
  const [p, a] = await Promise.all([asset(obj.photo, 'photo'), asset(obj.voice, 'audio')])
  if (photo?.value?.frames) photo.value.frames.forEach((frame) => frame.close())
  photo = p
  voice = a
  swap(next)
  dirtyLabel(false)
}
$('#open').onclick = () => $('#projectInput').click()
for (const [k, id] of [
  ['photo', 'choosePhoto'],
  ['audio', 'chooseAudio'],
])
  $('#' + id).onclick = () => $('#' + k + 'Input').click()
for (const key of ['photo', 'audio', 'project'])
  $('#' + key + 'Input').onchange = safe(async (e) => {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    await ready
    stop()
    if (f.size > (key === 'project' ? 72 : 24) * 1024 * 1024) throw Error('文件过大，请先裁短。')
    if (key === 'project') {
      const obj = JSON.parse(await f.text())
      await restoreProject(obj)
    } else {
      const x = await asset({ name: f.name, data: await readUrl(f) }, key)
      if (key === 'photo') {
        if (photo?.value?.frames) photo.value.frames.forEach((b) => b.close())
        photo = x
        let i = film.shots.findIndex((s) => s.place === 'studio')
        if (i < 0 && film.shots.length < 9) {
          i = film.shots.length
          film.shots.push({ place: 'studio', line: '', frames: 72, prop: '' })
          ui()
        }
        if (i >= 0) focusShot(i)
        else talk('请把一个镜头的地点设为工作室。')
      } else {
        voice = x
        if (x.value.duration > total(film) / 24) talk('口播长于画面，请加长分镜后再导出。')
      }
      docs()
      dirtyLabel()
    }
    document.body.dataset.loaded = '1'
  })
$('#cancel').onclick = () => abort?.abort(Error('已取消导出'))
async function capture() {
  stop()
  if (voice && voice.value.duration > total(film) / 24 + 0.004)
    throw Error(
      '口播比画面长 ' + (voice.value.duration - total(film) / 24).toFixed(2) + ' 秒，请加长镜头。',
    )
  if (!draw) throw Error('画面还在准备，请稍后重试')
  if (photo && !film.shots.some((s) => s.place === 'studio')) throw Error('截图需要工作室镜头。')
  abort = new AbortController()
  $('#busy').hidden = false
  $('#export').disabled = true
  function progress(f) {
    $('progress').value = f
    $('#pct').textContent = '导出中  ' + Math.round(f * 100) + '%'
  }
  progress(0)
  try {
    const take = clean(film),
      insert = photo?.value
    const sound = mixSound(take, samples, voice?.value)
    const blob = await movie(
      take,
      (cv) => {
        const show = painter(cv, pics)
        return (f) => show(take, f, insert)
      },
      sound,
      progress,
      abort.signal,
    )
    let end = 0
    const cuts = take.shots.slice(0, -1).map((s) => (end += s.frames))
    return { blob, cuts, name: '末班车之后.mp4' }
  } finally {
    $('#export').disabled = false
    $('#busy').hidden = true
  }
}
$('#export').onclick = safe(async () => {
  const { blob } = await capture()
  download(blob, film.label + '.mp4')
  talk('已导出 ' + (total(film) / 24).toFixed(2) + ' 秒的影片。')
})
document.addEventListener('keydown', (e) => {
  if (
    !draw ||
    !$('#busy').hidden ||
    ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(e.target.tagName)
  )
    return
  if (e.code === 'Space') {
    e.preventDefault()
    safe(toggle)()
  }
  if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
    e.preventDefault()
    startFresh = false
    jump(frame + (e.code === 'ArrowRight' ? 1 : -1))
  }
})
async function init() {
  samples = foley()
  await Promise.all(
    Object.keys(places).map(
      async (k) => (pics[k] = await image('data:image/webp;base64,' + pack[k])),
    ),
  )
  draw = painter($('#canvas'), pics)
  stop()
  ui()
  $('#wait').hidden = true
}
const ready = init()
ready.catch((e) => ($('#wait').textContent = String(e)))
window.sampleAPI = { ready, stop, busy: () => !$('#busy').hidden, capture, restore: restoreProject }
