import { options, cutNames, joinPlan } from '../src/joins.ts'
import { railStyle, railFilm } from './pudding.ts'
import { sampleCopy, originals, bundled, drawChoices } from './pudding.ts'
import {
  roles,
  roleNames,
  sounds,
  soundNames,
  modes,
  recipes,
  beatSpec,
  roleAt,
  type Beat,
  type Direction,
  type Mode,
} from '../src/direction.ts'
import { stage, canStage, preset } from '../src/stage.ts'
import { templates } from './samples.ts'
import { applyRoutine, routineSpec } from '../src/graphics.ts'
import { rememberRoutine } from '../src/graphics.ts'
import { sequenceTakes } from '../src/film.ts'
import { bindClip, unbake, setScene } from '../src/film.ts'
import { type Key, type CueName, events, formSpec } from '../src/scene.ts'
import { locateImage } from './find.ts'
import { addMatch } from '../src/tracks.ts'
import { fromFilm } from '../src/film.ts'
import { reviewer } from './review.ts'
import { projectTracks, styleFromTracks, tracksSpec, type Tracks } from '../src/tracks.ts'
import type { Bundle } from '../src/model.ts'
import {
  rememberPattern,
  applyPattern,
  type Film,
  type FilmStyle,
  blankStyle,
  filmSpec,
  styleSpec,
  newFilm,
  newClip,
  revise,
  durationFrames,
  locate,
  timeline,
  parseSrt,
  message,
  FPS,
  toFrames,
} from '../src/film.ts'
import { type Footage, type Media, closeMedia, inspect, still, analyse } from './media.ts'
import { agent, download, importFiles, speech, rough } from './film-api.ts'
import { exportFilm, checkSources } from './export-film.ts'
import { Player } from './playback.ts'
import { stylePreview, compositor } from './composite.ts'

const el = (id: string) => document.getElementById(id)!
const field = (id: string) => el(id) as HTMLInputElement
const sel = (id: string) => el(id) as HTMLSelectElement
const val = (id: string) => field(id).value.trim()
const put = (id: string, v: string | number) => {
  field(id).value = String(v)
}
function saveJSON(name: string, x: unknown) {
  download(new Blob([JSON.stringify(x, null, 2)], { type: 'application/json' }), name + '.json')
}
let timer = 0
function say(info: unknown) {
  el('feedback').textContent = typeof info === 'string' ? info : message(info)
  clearTimeout(timer)
  timer = window.setTimeout(() => (el('feedback').textContent = ''), 5000)
}
function click(id: string, fn: () => unknown) {
  el(id).onclick = () => {
    try {
      Promise.resolve(fn()).catch(say)
    } catch (e) {
      say(e)
    }
  }
}
function button(text: string, action: () => unknown) {
  const btn = document.createElement('button')
  btn.textContent = text
  btn.type = 'button'
  btn.onclick = () => {
    try {
      Promise.resolve(action()).catch(say)
    } catch (e) {
      say(e)
    }
  }
  return btn
}
function tag(kind: string, text: string) {
  const v = document.createElement(kind)
  v.textContent = text
  return v
}
const secs = (frame: number) => +(frame / FPS).toFixed(3)
const clock = (frame: number) => {
  const s = Math.max(0, Math.floor(frame / FPS))
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
}
let shelfKey = 'edit-styles/v1'
function shelf(): FilmStyle[] {
  try {
    return styleSpec.array().parse(JSON.parse(localStorage.getItem(shelfKey) ?? '[]'))
  } catch {
    return []
  }
}
const keys = [
  'ratio',
  'fit',
  'subtitle',
  'accent',
  'ink',
  'size',
  'baseline',
  'font',
  'title',
  'transition',
  'sticker',
  'emphasis',
  'rhythm',
  'notes',
] as const
const assetFilter = 'video/*,image/png,image/webp,image/jpeg,audio/*,.m4a,.mov,.mp4,.wav,.webm'
export function mount(kit: Bundle, release: string) {
  shelfKey = 'edit-styles/v1/' + kit.style.id
  Object.assign(window, { filmAgent: agent(kit, release) })
  const registry = kit.style
  if (registry.layout !== 'variety') throw Error('需要动效组件')
  const assets = registry.assets
  const media: Media = new Map()
  let movie: Film | undefined
  let focus = 0
  let draft = blankStyle(),
    chosenStyle = false,
    dirty = false
  const designs = () => movie?.style ?? draft
  const total = () => (movie ? durationFrames(movie) : 0)
  const clip = () => movie?.clips[focus]
  const past: Film[] = [],
    future: Film[] = []
  let picking = false
  let player: Player
  const controls = [
    'undo',
    'redo',
    'del',
    'copy',
    'split',
    'rough',
    'left',
    'right',
    'export',
    'saveFilm',
    'detach',
    'narrate',
    'srt',
    'unsrt',
  ]
  function enabled() {
    const c = clip(),
      locked = c?.locked
    const states = [
      !past.length,
      !future.length,
      !c || locked || movie!.clips.length === 1,
      !c || locked,
      !c || locked,
      !movie,
      !focus || locked,
      focus === (movie?.clips.length ?? 0) - 1 || locked,
      !movie,
      !movie,
      !movie?.voice,
      !movie,
      !movie,
      !movie?.subtitles.length,
    ]
    controls.forEach((id, i) => {
      field(id).disabled = !!states[i]
    })
    field('new').disabled = !movie
    field('reuse').disabled = !movie
    field('remember').disabled = !c?.layers.length && !c?.scene
    field('applyPattern').disabled = !!locked || !designs().pattern.length
    for (const id of ['from', 'to', 'caption', 'highlight', 'gain', 'cut', 'place'])
      field(id).disabled = !!locked
    field('opening').disabled = field('closing').disabled = !movie
  }
  function tab(id: string) {
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
      const active = id === btn.dataset.tab
      btn.setAttribute('aria-selected', String(active))
      el(btn.dataset.tab!).hidden = !active
    }
    el('tabs').parentElement!.scrollTop = 0
  }
  document
    .querySelectorAll<HTMLButtonElement>('[data-tab]')
    .forEach((b) => (b.onclick = () => tab(b.dataset.tab!)))
  function tick(f: number) {
    if (previewFrame !== f) previewFrame = undefined
    const t = total()
    put('seek', f)
    field('seek').style.setProperty('--progress', (100 * f) / Math.max(t - 1, 1) + '%')
    el('clock').textContent = clock(f === t - 1 ? t : f) + ' / ' + clock(t)
    el('playIcon').setAttribute(
      'd',
      player.running ? 'M6 5H10V19H6ZM14 5H18V19H14Z' : 'M7 4L20 12L7 20Z',
    )
    if (movie && f < t) {
      const idx = locate(movie, f).i
      if (idx !== focus) {
        focus = idx
        updateClip()
        el('clips').children[idx]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
    }
  }
  player = new Player(el('view') as HTMLCanvasElement, kit, media, tick, say)
  async function task<T>(
    title: string,
    fn: (report: (value: number) => void, signal: AbortSignal) => Promise<T>,
    cancelable = false,
  ) {
    const progress = el('progress') as HTMLProgressElement
    const controller = new AbortController()
    player.stop()
    el('task').textContent = title
    progress.removeAttribute('value')
    el('status').hidden = false
    el('cancel').hidden = !cancelable
    el('cancel').onclick = () => controller.abort(new Error('导出已取消'))
    try {
      return await fn((v) => (progress.value = v), controller.signal)
    } finally {
      el('status').hidden = true
    }
  }
  function choose(accept: string, fn: (files: File[]) => Promise<unknown>, multiple = false) {
    const input = field('files')
    input.multiple = multiple
    input.accept = accept
    input.value = ''
    input.onchange = () => {
      if (input.files?.length) fn([...input.files]).catch(say)
    }
    input.click()
  }
  function remember(old: Film) {
    if (past.length >= 50) past.shift()
    past.push(old)
    future.length = 0
  }
  function replace(data: Film, index = focus, position?: number) {
    const next = filmSpec.parse(data)
    player.stop()
    if (movie) remember(movie)
    movie = next
    dirty = true
    focus = Math.min(index, next.clips.length - 1)
    update(position)
  }
  function modify(fn: (m: Film) => void, position = player.frame) {
    if (!movie) return
    const old = movie,
      copy = structuredClone(old)
    fn(copy)
    const next = filmSpec.parse(copy)
    player.stop()
    remember(old)
    movie = next
    dirty = true
    enabled()
    void player.seek(next, position)
  }
  function undo(back: boolean) {
    const stack = back ? past : future
    if (!movie || !stack.length) return
    player.stop()
    ;(back ? future : past).push(movie)
    movie = stack.pop()!
    dirty = true
    focus = Math.min(focus, movie.clips.length - 1)
    update()
  }
  function operation(op: Parameters<typeof revise>[2]) {
    if (!movie) return
    const a = timeline(movie)[focus]
    const next = revise(
      movie,
      focus,
      op,
      op === 'trim' ? toFrames(+val('from')) : a.c.in + player.frame - a.start,
      toFrames(+val('to')),
    )
    replace(
      next,
      focus + (['right', 'duplicate', 'split'].includes(op) ? 1 : op === 'left' ? -1 : 0),
    )
  }
  click('undo', () => undo(true))
  click('redo', () => undo(false))
  click('split', () => operation('split'))
  click('copy', () => operation('duplicate'))
  click('del', () => operation('remove'))
  click('left', () => operation('left'))
  click('right', () => operation('right'))
  click('lock', () => {
    modify((m) => (m.clips[focus].locked = !m.clips[focus].locked))
    updateClip()
  })
  function showScene() {
    const c = clip()!,
      scene = c.scene
    picking = false
    el('view').style.cursor = ''
    el('pickLand').textContent = '画面选点'
    const images = maybeFilm().sources.filter(
      (s) => s.kind === 'image' && s.file !== (scene?.plate?.background ?? c.source),
    )
    sel('sceneImage').replaceChildren(...images.map((i) => new Option(i.file, i.file)))
    if (scene) put('sceneImage', scene.image)
    if (!images.length) sel('sceneImage').add(new Option('先选一张图片', ''))
    const t = scene?.target[0],
      form = scene?.form ?? designs().scene
    for (const [key, val] of Object.entries({
      landX: t?.x ?? 0.5,
      landY: t?.y ?? 0.5,
      landWidth: t?.width ?? 0.18,
      landTime: form?.land ?? 0.6,
    }))
      put(key, +(val * 100).toFixed(2))
    put('material', form?.finish ?? 'plain')
    el('sceneActions').hidden = !scene
    el('fxBinding').hidden = !scene
    put('follow', '')
    put('trigger', '')
    el('sceneInfo').textContent = scene
      ? (scene.plate ? 'Metal 底片 · ' : '') +
        scene.target.length +
        ' 个位置 · ' +
        (events(scene).land - c.in < 0
          ? '已经落地'
          : events(scene).land >= c.out
            ? '此段尚未落地'
            : secs(events(scene).land - c.in) + ' 秒落地')
      : '让图片缩回录屏中对应的位置。'
    for (const item of el('scenePanel').querySelectorAll('button,input,select'))
      (item as HTMLInputElement).disabled = c.locked
  }
  const defaults = routineSpec.parse({
    component: 'reveal@1',
    steps: [
      { role: 'focus', start: 0, end: 0.9, motion: 'draw' },
      { role: 'reaction', start: 0.23, end: 1, motion: 'slide' },
      { role: 'punch', start: 0.45, end: 1, motion: 'stamp' },
    ],
  })
  function showRoutine() {
    const c = clip()!,
      routine = designs().routine ?? defaults
    const binding = (name: string) => c.graphics?.find((v) => v.role === name)
    const names = routine.steps.map((v) => v.role)
    el('beatFocus').hidden = el('beatCenter').hidden = !names.includes('focus')
    el('beatPhoto').hidden = !names.includes('reaction')
    el('beatTitle').hidden = !names.includes('punch')
    el('beatsHint').textContent =
      (designs().routine ? '当前风格' : '默认组合') +
      ' · ' +
      routine.steps
        .map((v) => ({ focus: '重点', reaction: '反应', punch: '花字' })[v.role])
        .join(' → ')
    const images = maybeFilm().sources.filter((v) => v.kind === 'image' && v.file !== c.source)
    sel('beatImage').replaceChildren(
      new Option('不加小窗', ''),
      ...images.map((v) => new Option(v.file, v.file)),
    )
    put('beatImage', binding('reaction')?.image ?? '')
    put('beatText', binding('punch')?.text ?? '')
    field('beatMark').checked = !!binding('focus')
    put('beatX', Math.round((binding('focus')?.x ?? 0.5) * 1000) / 10)
    put('beatY', Math.round((binding('focus')?.y ?? 0.5) * 1000) / 10)
    for (const input of el('beats').querySelectorAll('input,select,button'))
      (input as HTMLInputElement).disabled = c.locked
  }
  click('beatApply', () => {
    const m = structuredClone(maybeFilm()),
      c = m.clips[focus]
    if (c.locked) throw Error('请先解锁')
    const routine = m.style.routine ?? { ...defaults, accent: m.style.accent, rim: m.style.ink }
    const pos = (role: string, x: number, y: number, w: number, h: number) => {
      const v = c.graphics?.find((v) => v.role === role)
      return v ? { x: v.x, y: v.y, w: v.w, h: v.h } : { x, y, w, h }
    }
    const wide = m.style.ratio === '16:9'
    const items = applyRoutine(
      routine,
      {
        focus: field('beatMark').checked
          ? {
              ...pos('focus', 0.5, 0.5, 0.27, wide ? 0.2 : 0.095),
              x: +val('beatX') / 100,
              y: +val('beatY') / 100,
            }
          : undefined,
        reaction: val('beatImage')
          ? { ...pos('reaction', 0.76, 0.27, wide ? 0.16 : 0.26, 0.16), image: val('beatImage') }
          : undefined,
        punch: val('beatText')
          ? { ...pos('punch', 0.342, 0.22, 0.48, wide ? 0.1 : 0.056), text: val('beatText') }
          : undefined,
      },
      c.out - c.in,
    )
    if (!items.length) throw Error('请指定至少一个要用的元素')
    c.graphics = [...(c.graphics ?? []).filter((v) => !v.role), ...items]
    replace(m, focus, timeline(m)[focus].start + Math.min(c.out - c.in - 1, items.at(-1)!.from + 9))
    ;(el('cuePanel') as HTMLDetailsElement).open = true
    say('可在「图层与分段声音」调整每个元素。')
  })
  const pickImage = (target: string) =>
    choose('image/png,image/jpeg,image/webp', async (files) => {
      const controls = [
        'beatX',
        'beatY',
        'beatText',
        'landX',
        'landY',
        'landWidth',
        'landTime',
        'material',
      ].map((id) => [id, val(id)])
      const marked = field('beatMark').checked
      const m = maybeFilm(),
        file = files[0],
        img = await inspect(file)
      const old = media.get(file.name)
      if (
        !img.image ||
        file.name === clip()?.source ||
        (old && old.info.fingerprint !== img.info.fingerprint)
      ) {
        closeMedia(img)
        throw Error('请换一张图片或区分同名文件')
      }
      if (old) closeMedia(img)
      else media.set(file.name, img)
      if (!m.sources.some((s) => s.file === file.name)) {
        const next = structuredClone(m)
        next.sources.push(img.info)
        replace(next, focus, player.frame)
      }
      for (const [id, value] of controls) put(id, value)
      field('beatMark').checked = marked
      put(target, file.name)
    })
  click('pickSubject', () => pickImage('sceneImage'))
  click('beatImport', () => pickImage('beatImage'))
  function applyScene(path?: Key[]) {
    const current = clip()!,
      old = current.scene,
      previous = old?.form ?? designs().scene ?? formSpec.parse({})
    const land = +val('landTime') / 100
    if (!val('sceneImage')) throw Error('请先选择主体图片')
    const timing =
      Math.abs(land - previous.land) < 0.0001
        ? previous
        : {
            ...previous,
            enter: Math.min(land / 2, previous.enter),
            land,
            takeover: Math.min(1, land + previous.takeover - previous.land),
          }
    const form = formSpec.parse({ ...timing, finish: val('material') })
    const point = {
      x: +val('landX') / 100,
      y: +val('landY') / 100,
      width: +val('landWidth') / 100,
      angle: 0,
      at: 0,
    }
    const keep =
      old &&
      ['x', 'y', 'width'].every(
        (k) => Math.abs(point[k as keyof typeof point] - old.target[0][k as keyof Key]) < 0.0001,
      )
    const target = path ?? (keep ? old.target : [point])
    const m = structuredClone(maybeFilm()),
      c = m.clips[focus]
    if (keep && !path && old) {
      unbake(c)
      setScene(c, { ...c.scene!, form, image: val('sceneImage') })
    } else
      bindClip(
        c,
        { image: val('sceneImage'), origin: old?.origin, form, target },
        m.style,
        !c.layers.length && !old,
      )
    const offset = timeline(m)[focus].start
    replace(
      m,
      focus,
      offset + Math.max(0, Math.min(c.out - c.in - 1, events(c.scene!).land - c.in)),
    )
  }
  click('makeScene', () => applyScene())
  click('matchScene', async () => {
    const c = clip()!,
      image = media.get(val('sceneImage'))
    if (!image) throw Error('请选取主体图片')
    const bg = media.get(c.scene?.plate?.background ?? c.source)!
    const path = await task('正在查找位置', () =>
      locateImage(bg, image, c.in + (c.scene?.plate?.offset ?? 0), c.out - c.in),
    )
    if (!path) throw Error('没有找到唯一且稳定的目标。请在画面上点选落点。')
    if (c !== clip()) throw Error('当前镜头已改变')
    applyScene(path)
    say('找到 ' + path.length + ' 个位置，请预览核对。')
  })
  click('dropScene', () => {
    const m = structuredClone(maybeFilm()),
      c = m.clips[focus]
    unbake(c)
    setScene(c, undefined)
    replace(m, focus, player.frame)
  })
  click('pickLand', () => {
    player.stop()
    picking = !picking
    el('view').style.cursor = picking ? 'crosshair' : ''
    el('pickLand').textContent = picking ? '取消选点' : '画面选点'
    if (picking) say('点击画面里的目标中心。')
  })
  function learnScene() {
    const c = clip()!
    if (!c.layers.length && !c.scene) throw Error('请先添加元素或镜头')
    chooseStyle({ ...designs(), scene: c.scene?.form, pattern: rememberPattern(c) })
    say('已记住手法。保存风格后可在下一条片中使用。')
  }
  click('learnScene', learnScene)
  function currentEntry() {
    const c = clip()!,
      i = Number(val('cueList')),
      n = c.graphics?.length ?? 0
    return { i, g: c.graphics?.[i], take: c.takes?.[i - n], audioIndex: i - n }
  }
  function showEntry() {
    const { g, take } = currentEntry(),
      v = g ?? take
    if (!v) return
    el('cueWords').hidden = !g?.text
    el('cueVisual').hidden = !g
    el('cueVolume').hidden = !take
    put('cueText', g?.text ?? '')
    put('cueGain', take?.gain ?? 0)
    put('cueIn', secs(v.from))
    put('cueOut', secs(v.to))
    for (const [id, value] of [
      ['cueX', g?.x],
      ['cueY', g?.y],
      ['cueW', g?.w],
    ] as const) {
      put(id, +((value ?? 0) * 100).toFixed(4))
      field(id).disabled = !!g?.path || !!clip()?.locked
    }
    for (const id of ['cueText', 'cueGain', 'cueIn', 'cueOut', 'cueSave', 'cueDelete'])
      field(id).disabled = !!clip()?.locked
    field('cueRemember').disabled = !clip()?.graphics?.some((v) => v.role)
  }
  function showEntries() {
    const c = clip()!,
      list = sel('cueList')
    const roles = { focus: '重点标记', reaction: '反应窗', punch: '揭晓' }
    const kinds = {
      paper: '背景',
      panel: '底板',
      image: '图片',
      circle: '小窗',
      crop: '裁切',
      rule: '划线',
      burst: '强调底图',
      rail: '轨道演示',
      focus: '圈选',
      text: '文字',
      pill: '标记',
    }
    const labels = [
      ...(c.graphics ?? []).map((v) => ({
        from: v.from,
        label: v.text || (v.role ? roles[v.role] : kinds[v.kind]),
      })),
      ...(c.takes ?? []).map((t) => ({ from: t.from, label: '声音 · ' + t.file })),
    ]
    el('cuePanel').hidden = !labels.length
    list.replaceChildren(
      ...labels.map((v, i) => new Option(secs(v.from) + 's  ' + v.label, String(i))),
    )
    list.value = String(Math.max(0, c.graphics?.findIndex((g) => g.role || g.text) ?? 0))
    showEntry()
  }
  sel('cueList').onchange = showEntry
  click('cueJump', () => {
    const { g, take } = currentEntry(),
      item = g ?? take!
    return player.seek(maybeFilm(), timeline(maybeFilm())[focus].start + item.from)
  })
  click('cueRemember', () => {
    const c = clip()!
    const routine = rememberRoutine(c.graphics ?? [], c.out - c.in)
    if (!routine) throw Error('此镜头没有指定动作角色')
    chooseStyle({ ...designs(), routine })
    say('已记住动作顺序，不含本片文字和图片。')
  })
  function editEntry(remove: boolean) {
    const { g, i, audioIndex } = currentEntry(),
      m = structuredClone(maybeFilm()),
      c = m.clips[focus]
    if (c.locked) throw Error('请先解锁')
    const from = toFrames(+val('cueIn')),
      to = toFrames(+val('cueOut'))
    if (remove) {
      if (g) c.graphics!.splice(i, 1)
      else c.takes!.splice(audioIndex, 1)
    } else if (g) {
      const item = c.graphics![i]
      if (item.text) item.text = val('cueText')
      if (item.from !== from || item.to !== to) {
        delete item.offset
        delete item.duration
      }
      item.from = from
      item.to = to
      if (!item.path) {
        item.x = +val('cueX') / 100
        item.y = +val('cueY') / 100
        const width = +val('cueW') / 100
        item.h *= width / item.w
        item.w = width
      }
    } else Object.assign(c.takes![audioIndex], { from, to, gain: +val('cueGain') })
    const at = timeline(m)[focus].start
    replace(m, focus, remove ? player.frame : at + Math.min(to - 1, from + 8))
    if (!remove) {
      put('cueList', i)
      showEntry()
    }
  }
  click('cueSave', () => editEntry(false))
  click('cueDelete', () => editEntry(true))
  function updateClip() {
    syncBeat()
    const c = clip()
    enabled()
    el('need').hidden = !!c
    el('clipform').hidden = !c
    if (!c) return
    for (const [i, b] of Array.from(el('clips').children).entries())
      b.setAttribute('aria-current', String(focus === i))
    el('clipinfo').textContent = focus + 1 + ' · ' + c.source
    el('lock').textContent = c.locked ? '解锁' : '锁定'
    put('from', secs(c.in))
    put('to', secs(c.out))
    put('caption', c.caption)
    put('highlight', c.highlight)
    put('gain', c.gain)
    put('cut', c.transition === undefined ? 'inherit' : (c.transition ?? ''))
    field('gain').disabled = c.locked || !media.get(c.source)?.audio
    showScene()
    showEntries()
    showRoutine()
    put('fxStart', 0)
    put('fxDuration', Math.min(1, secs(c.out - c.in)))
    el('layersList').replaceChildren()
    for (const [i, v] of c.layers.entries()) {
      const btn = button(
        (assets.find((a) => a.id === v.asset)?.name ?? v.asset) + ' · ' + secs(v.from) + 's  ×',
        () => {
          if (clip()?.locked) return
          modify((m) => m.clips[focus].layers.splice(i, 1))
          updateClip()
        },
      )
      btn.disabled = c.locked
      btn.title = '移除此元素'
      el('layersList').append(btn)
    }
  }
  let previewFrame: number | undefined
  function playFromPreview() {
    const m = maybeFilm()
    if (!player.running && previewFrame === player.frame) player.frame = 0
    previewFrame = undefined
    return player.play(m)
  }
  const poster = (m: Film) => Math.min(m.clips[0].out - m.clips[0].in - 1, railFilm(m) ? 42 : 18)
  const featured = (m: Film) => m.sources.every(bundled)
  function chooseDirection(mode: Mode) {
    try {
      const before = maybeFilm()
      const m = structuredClone(before)
      const arrange = featured(m) && canStage(m)
      if (arrange || !railFilm(m)) sampleCopy(m, mode)
      const style = railStyle(m, mode)
      if (!featured(m)) style.fit = m.style.fit
      const next = stage(m, style, arrange)
      replace(next, arrange ? 0 : focus, arrange ? poster(next) : player.frame)
      if (arrange) previewFrame = poster(next)
      if (!arrange) say('已保留镜头顺序和时长。可在剪辑节奏里单独重排。')
    } catch (e) {
      say(e)
    }
  }
  drawChoices(chooseDirection)
  sel('beatCut').add(new Option('随风格', ''))
  for (const key of options) {
    sel('editCut').add(new Option(cutNames[key], key))
    if (key !== 'detective' && key !== 'matinee') sel('beatCut').add(new Option(cutNames[key], key))
  }
  async function previewCut(index: number) {
    const m = maybeFilm(),
      start = timeline(m)[index].start
    previewFrame = undefined
    await player.seek(m, Math.max(0, start - 12))
    if (movie === m && !player.running) await player.play(m)
  }
  click('playEdge', () => previewCut(focus))
  for (const key of ['beatCut', 'beatLength'])
    field(key).onchange = () => {
      const m = structuredClone(maybeFilm()),
        b = m.clips[focus].beat
      if (!b || m.clips[focus].locked) return
      if (key === 'beatCut') b.cut = (val(key) || undefined) as Beat['cut']
      else b.frames = val(key) ? Math.round(Math.min(30, Math.max(4, +val(key)))) : undefined
      const p = joinPlan(m, focus)
      replace(m, focus, timeline(m)[focus].start + (p ? Math.floor(p.frames / 2) : 0))
    }
  for (const mode of modes) {
    const name = recipes[mode].story.order.map((r) => roleNames[r]).join(' → ')
    sel('editOrder').add(new Option(name, mode))
  }
  sel('beatSound').add(new Option('随风格', ''))
  for (const key of sounds) sel('beatSound').add(new Option(soundNames[key], key))
  function syncDirection(s: FilmStyle) {
    const d = s.direction
    el('directionPanel').hidden = !movie
    el('plain').hidden = el('stageOptions').hidden = !d
    el('styleCard').hidden = !!d
    for (const btn of el('directions').querySelectorAll('button')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.direction === d?.visual))
    }
    const script = el('script')
    script.replaceChildren()
    if (!movie || !d) return
    el('intent').textContent = d.story.intent
    put('motionLevel', d.motion.amount)
    put('soundLevel', d.audio.gain)
    put('editCut', d.edit.cut)
    put('joinLength', d.edit.frames ?? 16)
    const previews = el('previewJoins')
    previews.replaceChildren()
    if (movie.clips.length <= 8)
      movie.clips.forEach((c, i) => {
        const j = joinPlan(movie!, i)
        if (!j) return
        const btn = button('▷ ' + cutNames[j.kind], () => previewCut(i))
        btn.title = '从切点前半秒播放 · ' + j.frames + ' 帧'
        previews.append(btn)
      })
    const order = sel('editOrder')
    order.querySelector('[value="custom"]')?.remove()
    const match = modes.find((mode) => recipes[mode].story.order.join() === d.story.order.join())
    if (!match) order.add(new Option(d.story.order.map((r) => roleNames[r]).join(' → '), 'custom'))
    put('editOrder', match ?? 'custom')
    const speed = sel('editSpeed')
    speed.querySelector('[value="custom"]')?.remove()
    const factor = [1, 0.75, 1.3].find((f) =>
      roles.every(
        (r) =>
          Math.round(f * railStyle(movie!, d.visual).direction!.edit.lengths[r]) ===
          d.edit.lengths[r],
      ),
    )
    if (!factor) speed.add(new Option('保留自定时长', 'custom'))
    put('editSpeed', factor ?? 'custom')
    if (movie.clips.length <= 8)
      for (const { i, c, start, end } of timeline(movie)) {
        if (!c.beat) continue
        const row = document.createElement('div')
        const label = roleNames[c.beat.role]
        const frame = start + Math.floor((end - start) * 0.65)
        const show = button(label, () => {
          void player.seek(maybeFilm(), frame)
          tab('clip')
        })
        show.title = '调整这个镜头'
        const input = document.createElement('input')
        input.value = c.beat.text
        input.placeholder = '输入花字'
        input.setAttribute('aria-label', label + '花字')
        input.maxLength = 24
        input.disabled = c.locked
        input.onchange = () => {
          editBeat(i, (b) => (b.text = input.value.trim()), frame)
        }
        const replaceSource = button('换片', () =>
          choose('video/*,image/jpeg,image/png,image/webp', (files) => swapMedia(i, files[0])),
        )
        replaceSource.title = '替换这一镜的画面'
        replaceSource.disabled = c.locked
        row.append(show, input, replaceSource)
        script.append(row)
      }
  }
  function editBeat(i: number, fn: (beat: Beat) => void, frame: number) {
    const m = maybeFilm()
    if (!m.clips[i].beat || m.clips[i].locked) return
    modify((f) => fn(f.clips[i].beat!), frame)
    updateClip()
    const cur = maybeFilm(),
      item = cur.clips[i]
    const prev = el('clips').children[i]?.querySelector('canvas')
    if (prev)
      prev.replaceWith(
        thumb(media.get(item.source)!, item.in + Math.floor((item.out - item.in) * 0.62), {
          m: cur,
          i,
          offset: timeline(cur)[i].start,
        }),
      )
  }
  function syncBeat() {
    const c = clip(),
      d = designs().direction,
      b = c?.beat
    el('beatPanel').hidden = !d || !b
    if (!d || !c || !b) return
    put('beatRole', b.role)
    put('beatCut', b.cut ?? '')
    put('beatLength', b.frames ?? '')
    el('playEdge').hidden = focus === 0
    el('beatCut').closest('div')!.hidden = focus === 0
    put('beatLine', b.text)
    put('beatFocusX', b.x)
    put('beatFocusY', b.y)
    put('beatHit', b.hit ?? d.audio.hits[b.role].at)
    put('beatSound', b.sound ?? '')
    for (const input of el('beatPanel').querySelectorAll<HTMLInputElement | HTMLSelectElement>(
      'input,select',
    ))
      input.disabled = c.locked
  }
  async function swapMedia(i: number, file: File) {
    const prev = maybeFilm(),
      c = prev.clips[i]
    if (c.locked || c.scene || c.graphics?.length || c.layers.length || c.takes?.length)
      throw Error('请先处理锁定和已有图层或分段声音')
    if (media.has(file.name)) throw Error('素材重名，请换一个文件名')
    await task('正在替换镜头', async () => {
      const item = await inspect(file)
      try {
        if (
          item.info.kind === 'voice' ||
          (item.info.kind === 'video' && item.info.frames < c.out - c.in)
        )
          throw Error('请选择不短于本镜的画面')
        const m = structuredClone(prev),
          slot = m.clips[i]
        const used = m.clips.some(
          (v, j) =>
            j !== i &&
            (v.source === c.source ||
              v.scene?.image === c.source ||
              v.scene?.plate?.background === c.source ||
              v.graphics?.some((g) => g.image === c.source)),
        )
        if (!used) m.sources = m.sources.filter((s) => s.file !== c.source)
        m.sources.push(item.info)
        slot.source = file.name
        slot.out -= slot.in
        slot.in = 0
        if (slot.beat) {
          slot.beat.x = slot.beat.y = 0.5
          delete slot.beat.path
          if (prev.sources.some((s) => s.file === c.source && bundled(s))) slot.beat.text = ''
        }
        const next = filmSpec.parse(m)
        media.set(file.name, item)
        replace(next, i)
      } catch (e) {
        closeMedia(item)
        throw e
      }
    })
  }
  for (const key of ['beatRole', 'beatLine', 'beatFocusX', 'beatFocusY', 'beatSound', 'beatHit'])
    field(key).onchange = () => {
      const span = timeline(maybeFilm())[focus]
      editBeat(
        focus,
        (b) => {
          if (key === 'beatLine') b.text = val(key)
          if (key === 'beatRole') b.role = val(key) as Beat['role']
          if (key === 'beatFocusX' || key === 'beatFocusY') delete b.path
          if (key === 'beatFocusX') b.x = +val(key)
          if (key === 'beatFocusY') b.y = +val(key)
          if (key === 'beatSound') b.sound = (val(key) || undefined) as Beat['sound']
          if (key === 'beatHit') b.hit = +val(key)
        },
        span.start + Math.floor((span.end - span.start) * 0.65),
      )
      syncDirection(designs())
    }
  click('plain', () => {
    const m = maybeFilm()
    replace(
      stage(m, { ...blankStyle(), ratio: m.style.ratio, fit: m.style.fit }),
      focus,
      player.frame,
    )
  })
  for (const key of ['motionLevel', 'soundLevel', 'editCut', 'joinLength'])
    field(key).onchange = () => {
      const s = structuredClone(designs())
      if (!s.direction) return
      s.direction.motion.amount = +val('motionLevel')
      s.direction.audio.gain = +val('soundLevel')
      s.direction.edit.frames = Math.round(Math.min(30, Math.max(4, +val('joinLength'))))
      s.direction.edit.cut = val('editCut') as Direction['edit']['cut']
      replace(stage(maybeFilm(), s), focus, player.frame)
    }
  click('restage', () => {
    const m = maybeFilm(),
      s = structuredClone(m.style),
      d = s.direction!
    if (val('editOrder') !== 'custom')
      d.story = structuredClone(recipes[val('editOrder') as Mode].story)
    if (val('editSpeed') !== 'custom')
      for (const r of roles)
        d.edit.lengths[r] = Math.min(
          720,
          Math.max(
            6,
            Math.round(railStyle(movie!, d.visual).direction!.edit.lengths[r] * +val('editSpeed')),
          ),
        )
    s.rhythm = d.story.order.map((r) => d.edit.lengths[r] / 24)
    s.notes = d.story.intent
    if (railFilm(m) && canStage(m))
      for (const c of m.clips)
        if (c.in === 0) c.out = m.sources.find((v) => v.file === c.source)!.frames
    const next = stage(m, s, true)
    replace(next, 0, poster(next))
    previewFrame = poster(next)
  })
  async function sample(mode: Mode, rail = false) {
    await task('正在打开样片', async () => {
      const pool = await importFiles(await originals(rail))
      const m = newFilm([...pool.values()].map((x) => x.info))
      m.name = rail ? '开反的列车' : '谁动了布丁'
      sampleCopy(m, mode, true)
      const next = stage(m, railStyle(m, mode), true)
      open(next, pool)
      tab('style')
      await player.seek(next, poster(next))
      previewFrame = poster(next)
    })
  }

  function setStyleUI() {
    syncDirection(designs())
    const s = designs()
    el('patternCount').textContent = s.scene
      ? '主体归位 · ' + s.pattern.length + ' 个动效'
      : s.pattern.length
        ? '已记住 ' + s.pattern.length + ' 个动效的时机与位置'
        : ''
    if (s.routine)
      el('patternCount').textContent =
        '动作顺序 · ' +
        s.routine.steps
          .map((s) => ({ focus: '重点', reaction: '反应', punch: '花字' })[s.role])
          .join(' → ')
    put('styleName', s.name)
    for (const k of keys) put(k, k === 'rhythm' ? s.rhythm.join(', ') : (s[k] ?? ''))
    stylePreview(el('styleCard') as HTMLCanvasElement, s)
  }
  click('remember', learnScene)
  click('applyPattern', () => {
    if (clip()?.layers.length && !confirm('替换当前镜头上的单独动效？')) return
    modify((m) => {
      if (!applyPattern(m.clips[focus], m.style)) throw Error('请先为本镜头绑定主体和目标')
    })
    updateClip()
  })
  function chooseStyle(s: FilmStyle) {
    const next = styleSpec.parse(s)
    chosenStyle = true
    if (movie) replace(stage(movie, next), focus, player.frame)
    else draft = next
    setStyleUI()
    if (clip()) showRoutine()
  }
  for (const [control, kind] of Object.entries({
    title: 'title',
    emphasis: 'fx',
    transition: 'cut',
    sticker: 'sticker',
    cut: 'cut',
    fx: 'all',
  })) {
    const node = sel(control)
    if (control === 'cut') node.add(new Option('随风格', 'inherit'))
    if (control !== 'fx') node.add(new Option('关闭', ''))
    for (const a of assets)
      if (kind === 'all' || (a.id.startsWith(kind + '.') && !(kind === 'title' && a.alt)))
        node.add(new Option((control === 'fx' ? a.type + ' · ' : '') + a.name, a.id))
  }
  function refreshShelf() {
    const pick = document.createElement('select')
    pick.setAttribute('aria-label', '切换我的风格')
    pick.add(new Option('切换我的风格…', ''))
    const saved = shelf()
    for (const [i, s] of saved.entries()) pick.add(new Option(s.name, String(i)))
    pick.onchange = () => {
      if (pick.value) {
        chooseStyle(saved[Number(pick.value)])
        el('reference').hidden = true
      }
    }
    el('shelf').replaceChildren(pick)
    el('shelf').hidden = !saved.length
  }
  for (const k of keys) {
    const input = field(k)
    function change() {
      const value =
        k === 'rhythm'
          ? val(k)
              .split(/[,，\s]+/)
              .filter(Boolean)
              .map(Number)
          : ['size', 'baseline'].includes(k)
            ? +val(k)
            : k === 'notes'
              ? input.value
              : val(k) || null
      try {
        chooseStyle({ ...designs(), [k]: value })
      } catch (e) {
        setStyleUI()
        say(e)
      }
    }
    input.onchange = change
    if (input.type === 'range' || input.type === 'color')
      input.oninput = () => {
        const style = {
          ...designs(),
          [k]: input.type === 'range' ? Number(input.value) : input.value,
        }
        stylePreview(el('styleCard') as HTMLCanvasElement, style)
      }
  }
  field('styleName').onchange = () => {
    if (val('styleName')) chooseStyle({ ...designs(), name: val('styleName') })
    else setStyleUI()
  }
  click('reuse', () => {
    const m = maybeFilm()
    chooseStyle(fromFilm(m))
    say('已记住镜头时长。保存风格后可在下一条使用。')
  })
  click('saveStyle', () => {
    let saved = shelf()
    const s = styleSpec.parse(designs())
    if (saved.some((v) => v.name === s.name) && !confirm('更新已保存的「' + s.name + '」？')) return
    saved = [s, ...saved.filter((v) => v.name !== s.name)]
    try {
      localStorage.setItem(shelfKey, JSON.stringify(saved))
      refreshShelf()
      say('已保存，下个项目可直接选用')
    } catch {
      saveJSON(s.name + '.style', s)
      say('浏览器无法存储，已下载风格文件')
    }
  })
  click('sendStyle', () => saveJSON(designs().name + '.style', designs()))
  click('loadStyle', () =>
    choose('.json', async (f) => {
      chooseStyle(JSON.parse(await f[0].text()))
      el('reference').hidden = true
      say('已应用风格')
    }),
  )
  const review = reviewer(assets, applyReference)
  function applyReference(s: FilmStyle) {
    chooseStyle(s)
    say('已应用。可保存风格，或在「自动粗剪」里按节奏选段。')
  }
  function offerReference(data: Tracks, file?: File) {
    const info = el('reference')
    review.clear()
    info.hidden = false
    const candidates = data.events.filter((e) => e.origin === 'estimate').length
    const summary = [
      data.style.ratio,
      '约 ' + (data.frames / FPS).toFixed(1) + ' 秒',
      candidates ? '含推测，请核对' : '可核对轨道与时序',
    ]
    const view = button('查看轨道', () => {
      player.stop()
      review.open(data, file)
    })
    view.className = 'secondary'
    const apply = button('应用风格', () => applyReference(styleFromTracks(data)))
    const clear = button('移除', () => {
      review.clear()
      info.replaceChildren()
      info.hidden = true
    })
    info.replaceChildren(tag('p', summary.join(' · ')), view, apply, clear)
  }
  click('learn', () =>
    choose(
      'video/*,image/*,.mov,.mp4,.json',
      async (files) => {
        const json = files.find((f) => f.name.toLowerCase().endsWith('.json'))
        const source =
          files.find((f) => f.type.startsWith('video/')) ?? files.find((f) => f !== json)
        if (json) {
          const x = JSON.parse(await json.text())
          if (x?.format === 'edit-tracks/1') offerReference(tracksSpec.parse(x), source)
          else offerReference(projectTracks(filmSpec.parse(x), assets), source)
          return
        }
        const data = await task('正在拆解参考轨道', async (report) => {
          const src = await inspect(source!)
          try {
            const { tracks, report: summary } = await analyse(src, report, true)
            if (!tracks) throw Error('没有可用的参考画面')
            tracks.style = {
              ...summary.style,
              accent: summary.accent ?? designs().accent,
              baseline: summary.band ?? designs().baseline,
              name: '参考风格 ' + (shelf().length + 1),
            }
            const subject = files.find((f) => f !== source && f.type.startsWith('image/'))
            if (subject && src.video) {
              const img = await inspect(subject)
              try {
                const path = await locateImage(src, img, 0, src.info.frames, true)
                if (path)
                  return addMatch(
                    tracks,
                    path,
                    (src.info.width * img.info.height) / (src.info.height * img.info.width),
                  )
              } finally {
                closeMedia(img)
              }
            }
            return tracks
          } finally {
            closeMedia(src)
          }
        })
        offerReference(data, source)
      },
      true,
    ),
  )
  function updateFilm() {
    const m = movie
    put('opening', m?.opening ?? '')
    put('closing', m?.closing ?? '')
    put('voiceGain', m?.voice?.gain ?? 1)
    el('narrate').textContent = m?.voice ? '替换口播' : '添加口播'
    el('voiceLine').hidden = !m?.voice
    el('timed').replaceChildren()
    for (const [i, c] of (m?.subtitles ?? []).entries()) {
      const btn = button(clock(c.from) + '  ' + c.text, () => {
        if (movie) void player.seek(movie, c.from)
        const text = prompt('修改第 ' + (i + 1) + ' 句字幕', c.text)?.trim()
        if (text) {
          modify((n) => (n.subtitles[i].text = text), c.from)
          updateFilm()
        }
      })
      el('timed').append(btn)
    }
  }
  const thumbCanvas = document.createElement('canvas')
  const paintThumb = compositor(thumbCanvas, kit, media)
  function thumb(a: Footage, frame: number, shot?: { m: Film; i: number; offset: number }) {
    const cv = document.createElement('canvas')
    cv.width = 300
    cv.height = 169
    void still(a, frame)
      .then((img) => {
        if (shot) {
          const { m, i, offset } = shot
          paintThumb(
            m,
            i,
            offset + frame - m.clips[i].in,
            offset,
            durationFrames(m),
            img,
            a.info.width,
            a.info.height,
          )
          const k = Math.min(cv.width / thumbCanvas.width, cv.height / thumbCanvas.height)
          const w = thumbCanvas.width * k,
            h = thumbCanvas.height * k
          cv.getContext('2d')!.drawImage(thumbCanvas, (300 - w) / 2, (169 - h) / 2, w, h)
          return
        }
        const k = Math.min(cv.width / a.info.width, cv.height / a.info.height)
        const w = a.info.width * k,
          h = a.info.height * k
        cv.getContext('2d')!.drawImage(img, (300 - w) / 2, (169 - h) / 2, w, h)
      })
      .catch(() => {})
    return cv
  }
  const sampleNames = new Set(['最后一版.mp4', '接个梗.mp4', '末班车之后.mp4'])
  function update(position?: number) {
    const m = movie
    previewFrame = undefined
    el('empty').hidden = !!m
    el('viewer').hidden = el('transport').hidden = !m
    el('bin').replaceChildren()
    el('mobileSources').replaceChildren()
    el('clips').replaceChildren()
    el('binEmpty').hidden = !!m
    put('name', m?.name ?? '未命名影片')
    el('total').textContent = m
      ? m.clips.length + ' 段 · ' + secs(total()).toFixed(2) + ' 秒'
      : '0 段'
    field('seek').max = String(total() - 1)
    for (const src of m?.sources ?? []) {
      const item = media.get(src.file)!
      if (src.kind === 'voice') {
        el('bin').append(tag('small', '声音 · ' + src.file))
        continue
      }
      const btn = button('', () => {
        if (!movie) return
        const n = structuredClone(movie)
        n.clips.push(newClip(src))
        replace(n, n.clips.length - 1)
      })
      btn.title = '再次加入时间线 · ' + src.file
      btn.append(
        thumb(item, Math.floor(src.frames * 0.15)),
        tag('span', src.file),
        tag('small', secs(src.frames).toFixed(1) + 's'),
        tag('b', '＋'),
      )
      el('bin').append(btn)
      if (sampleNames.has(src.file)) {
        for (const panel of ['bin', 'mobileSources']) {
          const save = button('保存样片原文件', () => download(item.file, item.info.file))
          save.className = 'tiny'
          save.title = src.file
          el(panel).append(save)
        }
      }
    }
    if (m)
      for (const { i, c, start } of timeline(m)) {
        const btn = button('', () => {
          const shot = timeline(maybeFilm())[i]
          void player.seek(
            maybeFilm(),
            shot.start + (c.beat ? Math.floor((shot.end - shot.start) * 0.6) : 0),
          )
          tab('clip')
        })
        btn.title = c.source
        btn.append(
          thumb(
            media.get(c.source)!,
            Math.floor(c.in + (c.out - c.in) * (c.graphics?.length || c.beat?.text ? 0.62 : 0.12)),
            { m, i, offset: start },
          ),
          tag('small', secs(c.out - c.in).toFixed(2) + 's'),
          tag('span', (c.locked ? '▣ ' : '') + (i + 1) + '  ' + c.source),
        )
        el('clips').append(btn)
      }
    updateClip()
    setStyleUI()
    updateFilm()
    if (m) void player.seek(m, position ?? timeline(m)[focus].start)
  }
  function maybeFilm() {
    if (!movie) throw Error('请先导入素材')
    return movie
  }
  function open(m: Film, pool: Media) {
    if (
      m.kit &&
      m.kit.release !== release &&
      !confirm('此工程来自另一套元素库。使用当前库替换同名动效？原工程文件会保留。')
    )
      throw Error('已取消打开工程')
    m.kit = { project: kit.project.id, release }
    checkSources(m, pool)
    player.stop()
    for (const a of media.values()) if (![...pool.values()].includes(a)) closeMedia(a)
    media.clear()
    for (const [name, a] of pool) media.set(name, a)
    past.length = future.length = 0
    movie = m
    dirty = false
    focus = 0
    update()
  }
  const okNew = () => !dirty || confirm('当前工程有未保存的改动，继续会关闭它。')
  click('new', () => {
    if (!okNew()) return
    player.stop()
    for (const item of media.values()) closeMedia(item)
    media.clear()
    past.length = future.length = 0
    movie = undefined
    focus = 0
    dirty = false
    draft = blankStyle()
    chosenStyle = false
    review.clear()
    el('reference').hidden = true
    update()
    tab('style')
  })
  let openSample: ReturnType<typeof templates>
  async function loadProject(files: File[]) {
    const manifest = files.find((f) => f.name.toLowerCase().endsWith('.json'))
    if (!manifest) throw Error('请同时选中工程 JSON 和原始素材')
    const data = JSON.parse(await manifest.text())
    if (!data || typeof data !== 'object') throw Error('请选择有效的工程文件')
    if (openSample && (data.format === 'nightline/1' || data.project === 'punchline@1.1.0')) {
      if (movie) throw Error('请先保存当前工程并新建，再打开样片项目')
      await openSample(data)
      return
    }
    if (data.format === 'edit-tracks/1') {
      const tracks = tracksSpec.parse(data)
      const original = files.find((f) => f !== manifest)
      tab('style')
      offerReference(tracks, original)
      player.stop()
      review.open(tracks, original)
      return
    }
    if (data.format === 'edit-style/1') {
      chooseStyle(data)
      tab('style')
      return
    }
    const m = filmSpec.parse(data)
    if (!okNew()) return
    const restore = async (selected: File[]) => {
      const pool: Media = new Map()
      for (const s of m.sources)
        if (
          !selected.some((x) => x.name === s.file) &&
          media.get(s.file)?.info.fingerprint === s.fingerprint
        )
          pool.set(s.file, media.get(s.file)!)
      const unique = Array.from(new Map(selected.map((f) => [f.name, f])).values())
      const incoming = await importFiles(
        unique.filter((f) => m.sources.some((s) => s.file === f.name)),
      )
      for (const [id, a] of incoming) pool.set(id, a)
      try {
        open(m, pool)
      } catch (e) {
        for (const a of incoming.values()) closeMedia(a)
        throw e
      }
      review.clear()
      el('reference').hidden = true
    }
    const all = files.filter((f) => f !== manifest)
    if (m.sources.some(bundled)) {
      for (const file of await originals(m.sources))
        if (
          m.sources.some((s) => s.file === file.name && bundled(s)) &&
          !all.some((x) => x.name === file.name)
        )
          all.push(file)
    }
    if (
      m.sources.every(
        (s) =>
          all.some((v) => v.name === s.file) ||
          media.get(s.file)?.info.fingerprint === s.fingerprint,
      )
    )
      await restore(all)
    else {
      const modal = el('relink') as HTMLDialogElement
      const missing = m.sources.filter(
        (s) =>
          !all.some((x) => x.name === s.file) &&
          media.get(s.file)?.info.fingerprint !== s.fingerprint,
      )
      el('neededFiles').textContent = missing.map((x) => x.file).join('、')
      click('relinkCancel', () => modal.close())
      click('relinkFiles', () =>
        choose(
          assetFilter,
          async (chosen) => {
            modal.close()
            await task('正在恢复工程', async () => restore([...all, ...chosen]))
          },
          true,
        ),
      )
      modal.showModal()
    }
  }
  async function add(files: File[]) {
    if (files.some((f) => f.name.toLowerCase().endsWith('.json'))) return loadProject(files)
    const srt = files.find((f) => f.name.toLowerCase().endsWith('.srt'))
    await task('正在读取素材', async () => {
      const available = new Map(
        [...media].filter(([id]) => movie?.sources.some((s) => s.file === id)),
      )
      const incoming = await importFiles(
        files.filter((f) => f !== srt),
        available,
      )
      for (const [file, a] of incoming) {
        const old = media.get(file)
        if (old && old.info.fingerprint !== a.info.fingerprint) {
          for (const v of incoming.values()) closeMedia(v)
          throw Error('重名文件来自上一版本，请先改名')
        }
      }
      try {
        const sources = Array.from(incoming.values(), (x) => x.info)
        const m = movie ? structuredClone(movie) : newFilm(sources, chosenStyle ? draft : undefined)
        if (movie) {
          const voice = sources.filter((s) => s.kind === 'voice')

          if (voice.length === 1) {
            m.voice = { source: voice[0].file, gain: 1 }
            m.sources = m.sources.filter(
              (x) =>
                x.kind !== 'voice' || m.clips.some((c) => c.takes?.some((t) => t.file === x.file)),
            )
          }
          m.sources.push(...sources)
          m.clips.push(...sources.filter((s) => s.kind !== 'voice').map(newClip))
          if (m.style.direction)
            m.clips.forEach((c, i) => {
              c.beat ??= beatSpec.parse({ role: roleAt(i, m.clips.length) })
            })
          if (voice.length > 1) sequenceTakes(m.clips, m.sources, voice)
        }
        if (srt) m.subtitles = parseSrt(await srt.text())
        const verified = filmSpec.parse(m)
        if (movie) {
          for (const [id, a] of incoming) {
            const old = media.get(id)
            if (old) closeMedia(old)
            media.set(id, a)
          }
          replace(verified, sources.some((s) => s.kind !== 'voice') ? movie.clips.length : focus)
        } else {
          open(verified, incoming)
          dirty = true
        }
      } catch (e) {
        for (const a of incoming.values()) closeMedia(a)
        throw e
      }
    })
  }
  for (const id of ['add', 'load', 'more'])
    click(id, () => choose(assetFilter + ',.srt', add, true))
  click('open', () => choose('.json,' + assetFilter, loadProject, true))
  click('saveFilm', () => {
    const m = filmSpec.parse(maybeFilm())
    saveJSON(m.name + '.film', m)
    dirty = false
    say(
      m.sources.every(bundled)
        ? '样片工程已保存，下次直接打开 JSON 即可'
        : m.sources.some((s) => sampleNames.has(s.file))
          ? '工程已保存。重开时请同时选中工程和样片原文件。'
          : '已保存工程参数，请一并保留原始素材',
    )
  })
  openSample = templates(async (file, cuts) => {
    const pool = await importFiles([file])
    try {
      const info = pool.get(file.name)!.info
      const m = newFilm([info], chosenStyle ? draft : undefined)
      const bounds = [0, ...cuts.filter((t) => t > 0 && t < info.frames), info.frames]
      m.clips = bounds.slice(1).map((out, i) => ({ ...newClip(info), in: bounds[i], out }))
      open(filmSpec.parse(m), pool)
      dirty = true
      tab('clip')
      say('已按镜头加入。保存工程时，请一并保存样片原文件。')
    } catch (e) {
      for (const entry of pool.values()) closeMedia(entry)
      throw e
    }
  }, say)
  if (openSample) {
    el('demo').onclick = (e) => {
      e.preventDefault()
      void sample('comedy').catch(say)
    }
    click('rail-demo', () => sample('case', true))
  }
  click('narrate', () => choose('audio/*,.wav,.m4a', add))
  click('detach', () => {
    const m = structuredClone(maybeFilm())
    delete m.voice
    m.sources = m.sources.filter(
      (s) => s.kind !== 'voice' || m.clips.some((c) => c.takes?.some((t) => t.file === s.file)),
    )
    replace(m)
  })
  click('srt', () => choose('.srt', add))
  click('unsrt', () => {
    modify((m) => (m.subtitles = []))
    updateFilm()
  })
  click('play', () => playFromPreview())
  el('view').onclick = (ev) => {
    if (!picking) return void playFromPreview()
    const canvas = el('view') as HTMLCanvasElement,
      r = canvas.getBoundingClientRect()
    const source = media.get(clip()!.source)!.info
    const factor = Math.min(r.width / canvas.width, r.height / canvas.height)
    const fit =
      (designs().fit === 'contain' ? Math.min : Math.max)(
        canvas.width / source.width,
        canvas.height / source.height,
      ) * factor
    const x = (ev.clientX - r.left - r.width / 2) / (source.width * fit) + 0.5
    const y = (ev.clientY - r.top - r.height / 2) / (source.height * fit) + 0.5
    if (x < 0 || x > 1 || y < 0 || y > 1) return say('请点击素材范围内的位置')
    put('landX', +(100 * x).toFixed(2))
    put('landY', +(100 * y).toFixed(2))
    el('pickLand').click()
    say('已选落点，点击「应用镜头」预览。')
  }
  click('full', () => el('view').requestFullscreen())
  field('seek').oninput = () => {
    if (movie) void player.seek(movie, +field('seek').value)
  }
  field('name').onchange = () => {
    if (movie) modify((m) => (m.name = val('name') || '未命名影片'))
  }
  for (const id of ['from', 'to'])
    field(id).onchange = () => {
      try {
        operation('trim')
      } catch (e) {
        say(e)
        updateClip()
      }
    }
  for (const id of ['gain', 'highlight', 'caption', 'cut', 'opening', 'closing', 'voiceGain']) {
    const input = field(id)
    const change = () => {
      try {
        const n = focus
        const start = timeline(maybeFilm())[n].start
        modify(
          (m) => {
            if (id === 'opening' || id === 'closing') m[id] = val(id)
            else if (id === 'voiceGain') {
              if (m.voice) m.voice.gain = Number(val(id))
            } else {
              const c = m.clips[n]
              if (c.locked) throw Error('请先解锁')
              if (id === 'gain') c.gain = Number(val(id))
              if (id === 'caption' || id === 'highlight') c[id] = val(id)
              if (id === 'cut') c.transition = val(id) === 'inherit' ? undefined : val(id) || null
            }
          },
          id === 'opening'
            ? 0
            : id === 'closing'
              ? total() - 1
              : id === 'highlight'
                ? Math.min(timeline(maybeFilm())[n].end - 1, start + 18)
                : player.frame,
        )
      } catch (e) {
        say(e)
      }
    }
    if (input.type === 'text' || id === 'caption') input.oninput = change
    else input.onchange = change
  }
  field('fx').onchange = () => {
    const a = assets.find((a) => a.id === val('fx'))!
    put('fxDuration', a.duration)
    field('fxText').disabled = !a.max
    field('fxAlt').hidden = !a.alt
    put('fxAlt', '')
    put('fxText', '')
  }
  click('place', () => {
    const item = assets.find((a) => a.id === val('fx'))!
    const c = clip()!
    const cue = c.scene && val('trigger') ? (val('trigger') as CueName) : undefined
    const follow = c.scene && val('follow') ? (val('follow') as 'target' | 'subject') : undefined
    const from = cue ? events(c.scene!)[cue] - c.in : toFrames(+val('fxStart')),
      to = Math.min(c.out - c.in, from + toFrames(+val('fxDuration')))
    const text = val('fxText'),
      alt = val('fxAlt')
    if (Math.max([...text].length, [...alt].length) > item.max)
      throw Error('文字最多 ' + item.max + ' 字')
    modify(
      (m) =>
        m.clips[focus].layers.push({
          asset: item.id,
          follow,
          cue,
          from,
          to,
          text: text || undefined,
          alt: alt || undefined,
          x: +val('x'),
          y: +val('y'),
          scale: +val('fxScale'),
        }),
      timeline(maybeFilm())[focus].start + Math.floor((from + to) / 2),
    )
    updateClip()
  })
  field('mode').onchange = () => {
    const speaking = val('mode') === 'speech'
    el('byVoice').hidden = !speaking
    el('byShot').hidden = el('length').hidden = speaking
  }
  click('rough', () => {
    const m = maybeFilm()
    if (
      m.voice ||
      m.subtitles.length ||
      m.clips.some(
        (c) => c.locked || c.layers.length || c.scene || c.takes?.length || c.graphics?.length,
      )
    )
      throw Error('请在加入口播、字幕、定时元素和锁定镜头之前粗剪')
    put('target', Math.min(60, Math.max(0.1, Math.floor((total() / FPS) * 6) / 10)))
    ;(el('ask') as HTMLDialogElement).showModal()
  })
  click('back', () => (el('ask') as HTMLDialogElement).close())
  click('go', async () => {
    const m = maybeFilm()
    ;(el('ask') as HTMLDialogElement).close()
    const speaking = val('mode') === 'speech'
    const result = await task(speaking ? '正在分析原声' : '正在按节奏选段', (report) =>
      speaking ? speech(m, media, report) : rough(m, media, +val('target'), report),
    )
    const delta = total() - durationFrames(result)
    if (!delta && speaking) {
      say('没有检测到适合移除的长停顿，保留原片')
      return
    }
    replace(result, 0)
    say('粗剪完成，保留 ' + secs(total()) + ' 秒，可撤销')
  })
  click('export', async () => {
    const m = maybeFilm()
    const data = await task(
      '正在导出 MP4',
      (report, signal) => exportFilm(m, media, kit, report, signal),
      true,
    )
    download(data, m.name + '.mp4')
  })
  window.addEventListener('dragover', (e) => {
    e.preventDefault()
    if (!document.querySelector('dialog[open]')) el('dropmask').hidden = false
  })
  window.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) el('dropmask').hidden = true
  })
  window.addEventListener('drop', (e) => {
    e.preventDefault()
    el('dropmask').hidden = true
    if (
      el('status').hidden &&
      !document.querySelector('dialog[open]') &&
      e.dataTransfer?.files.length
    )
      void add([...e.dataTransfer.files]).catch(say)
  })
  document.addEventListener('keydown', (e) => {
    if (
      !movie ||
      !el('status').hidden ||
      document.querySelector('dialog[open]') ||
      ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName ?? '')
    )
      return
    if (e.code === 'Space') {
      e.preventDefault()
      void playFromPreview()
    }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault()
      void player.seek(movie, player.frame + (e.code === 'ArrowRight' ? 1 : -1))
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      undo(!e.shiftKey)
    }
  })
  refreshShelf()
  update()
  const requested = new URLSearchParams(location.search).get('demo')
  if (openSample && modes.some((s) => s === requested)) {
    const variant = new URLSearchParams(location.search).get('sample')
    const rail =
      variant === 'rail' ||
      (variant !== 'pudding' && (requested === 'case' || requested === 'chapter'))
    void sample(requested as Mode, rail).catch(say)
  }
  return {
    restore: async (manifest: unknown, files: File[]) => {
      await loadProject([
        new File([JSON.stringify(manifest)], 'project.film.json', { type: 'application/json' }),
        ...files,
      ])
      tab('clip')
    },
    inspectTracks: (input: unknown) => {
      const t = tracksSpec.parse(input)
      offerReference(t)
      review.open(t)
    },
  }
}
