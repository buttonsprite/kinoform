import type { Bundle } from '../src/model.ts'
import { draw } from './draw.ts'
type Template = 'punchline' | 'night'
type Project = { format?: string; project?: string }
type SampleFrame = Window & {
  sampleAPI?: {
    restore?: (state: unknown) => Promise<void> | void
    stop: () => void
    capture: () => Promise<{ blob: Blob; cuts: number[]; name: string }>
    busy: () => boolean
    ready: Promise<unknown>
  }
}

// Only documents generated from the two bundled samples ever become srcdoc.
// User files are passed as data to the matching editor after validation.
export function templates(
  kit: Bundle,
  receive: (file: File, cuts: number[]) => Promise<void>,
  say: (e: unknown) => void,
) {
  const bank = document.getElementById('sample-docs')
  if (!bank) return
  const docs = JSON.parse(bank.textContent!) as Record<Template, string>
  const dialog = document.getElementById('sample-window') as HTMLDialogElement
  const toFilm = document.getElementById('use-sample') as HTMLButtonElement
  const close = document.getElementById('exit-sample') as HTMLButtonElement
  const error = document.getElementById('sample-error')!
  const frames = new Map<Template, HTMLIFrameElement>()
  let focus: Template = 'night',
    working = false
  const active = () => (frames.get(focus)?.contentWindow as SampleFrame | null)?.sampleAPI
  function leave() {
    if (working || active()?.busy()) return
    active()?.stop()
    dialog.close()
  }
  close.onclick = leave
  dialog.oncancel = (e) => {
    e.preventDefault()
    leave()
  }
  async function visit(name: Template, project?: Project) {
    error.textContent = ''
    focus = name
    const title = name === 'night' ? '末班车之后' : '接个梗'
    dialog.setAttribute('aria-label', title)
    if (!dialog.open) dialog.showModal()
    for (const [key, frame] of frames) frame.hidden = key !== name
    toFilm.disabled = true
    let frame = frames.get(name)
    if (!frame) {
      frame = document.createElement('iframe')
      frame.title = title
      frame.allow = 'fullscreen'
      frames.set(name, frame)
      const ready = new Promise<void>((ok, fail) => {
        frame!.onload = () => ok()
        frame!.onerror = () => fail(Error('打开样片失败'))
      })
      frame.srcdoc = docs[name]
      dialog.append(frame)
      await ready
    }
    if (!dialog.open || focus !== name) return
    const api = active()
    if (!api) throw Error('样片尚未就绪，请重新打开')
    await api.ready
    if (!dialog.open || focus !== name) return
    try {
      if (project) await api.restore?.(project)
    } finally {
      toFilm.disabled = false
    }
  }
  toFilm.onclick = async () => {
    const api = active()
    if (!api || working || api.busy()) return
    working = true
    toFilm.disabled = close.disabled = true
    const before = toFilm.textContent
    toFilm.textContent = '正在准备…'
    error.textContent = ''
    try {
      const { blob, cuts, name } = await api.capture()
      await receive(new File([blob], name, { type: 'video/mp4' }), cuts)
      dialog.close()
    } catch (e) {
      error.textContent = (e as Error).message
    } finally {
      working = false
      toFilm.disabled = close.disabled = false
      toFilm.textContent = before
    }
  }
  const art = docs.night.match(/id="plates">([^<]+)<\/script>/)
  if (art)
    (document.getElementById('night-cover') as HTMLImageElement).src =
      'data:image/webp;base64,' + JSON.parse(art[1]).city
  const thumb = document.getElementById('punch-cover') as HTMLCanvasElement
  draw(thumb, kit, kit.project.defaults, Math.floor(kit.recipe.frames * 0.14))
  function show(which: Template) {
    visit(which).catch((e) => {
      error.textContent = e.message
      say(e)
    })
  }
  document.getElementById('demo')!.onclick = () => show('punchline')
  document.getElementById('pixel-demo')!.onclick = () => show('night')
  return async (project: Project) => {
    const kind =
      project.format === 'nightline/1'
        ? 'night'
        : project.project === 'punchline@1.1.0'
          ? 'punchline'
          : null
    if (!kind) return false
    try {
      await visit(kind, project)
    } catch (e) {
      error.textContent = (e as Error).message
      throw e
    }
    return true
  }
}
