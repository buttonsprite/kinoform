const $ = (s) => document.querySelector(s)
const all = (s) => Array.from(document.querySelectorAll(s))
const page = JSON.parse($('#page').textContent)
const params = new URLSearchParams(location.search)
const entry = page.entry || page.items?.find((e) => e.id === params.get('effect'))
const language = () => Number(document.documentElement.lang === 'en')
const txt = (zh, en) => (language() ? en : zh)
const url = (path) => new URL(path, document.baseURI).href
let timer
function note(text) {
  $('#notice').textContent = text
  clearTimeout(timer)
  timer = setTimeout(() => ($('#notice').textContent = ''), 2400)
}
function message(key) {
  if (!entry || key === 'install') return document.getElementById(key).innerText
  if (key === 'edit') return entry.edit[language()]
  const setup =
    entry.kind === 'style'
      ? txt(
          '下载这个风格 JSON 到当前项目，读取节奏和说明，按本次素材调整。',
          'Download this style JSON into the project. Read its rhythm and notes, then adapt to this footage.',
        )
      : txt(
          '先用 effects 查询已安装手法，核实版本、素材和依赖。参数说明',
          'Look up the installed technique with effects and check its version, inputs and requirements. Specification',
        )
  return [
    txt(
      '用 KinoForm 的「' + entry.name[0] + '」剪这批素材。',
      'Use KinoForm’s ' + entry.name[1] + ' on this footage.',
    ),
    entry.ask[language()],
    entry.id + '@' + entry.version,
    setup,
    url(entry.spec || entry.resource),
    txt(
      '给我成片、可编辑工程和下次可用的风格。',
      'Deliver an MP4, editable project and reusable style.',
    ),
  ].join('\n')
}
function locale() {
  const n = language()
  document.title = 'KinoForm · ' + page.title[n]
  for (const item of all('[data-en]')) item.ariaLabel = n ? item.dataset.en : item.dataset.zh
  if (page.items && entry)
    for (const key of ['ask', 'edit']) document.getElementById(key).textContent = message(key)
  for (const video of all('video'))
    for (const track of video.textTracks)
      if (track.language === 'en') track.mode = n ? 'showing' : 'disabled'
}
$('#lang').onclick = () => {
  const lang = language() ? 'zh-CN' : 'en'
  document.documentElement.lang = lang
  try {
    localStorage.setItem('kinoform.lang', lang)
  } catch {}
  locale()
}
for (const button of all('[data-copy]')) {
  button.onclick = async () => {
    const content = message(button.dataset.copy)
    try {
      await navigator.clipboard.writeText(content)
      note(txt('已复制', 'Copied'))
    } catch {
      window.prompt(txt('复制这段内容', 'Copy this text'), content)
    }
  }
}
const filters = all('button[data-kind]')
if (filters.length) {
  const render = () => {
    const target = new URLSearchParams(location.search).get('type')
    const key = filters.some((b) => b.dataset.kind === target) ? target : 'style'
    for (const b of filters) b.setAttribute('aria-pressed', String(b.dataset.kind === key))
    for (const tile of all('article.tile')) tile.hidden = tile.dataset.kind !== key
  }
  for (const b of filters)
    b.onclick = () => {
      history.pushState(null, '', location.pathname + '?type=' + b.dataset.kind)
      render()
    }
  addEventListener('popstate', render)
  render()
}
const cues = {
  trailer: [
    [0, 2.4, 'So much footage to go through.'],
    [2.4, 4.4, 'Hundreds of effects to choose from.'],
    [4.4, 6.4, 'How do I get that look?'],
    [6.4, 10.9, 'Edit with KinoForm and your AI.'],
    [11, 14, 'Let AI watch the clips first.'],
    [14, 17, 'Your selects, on the timeline.'],
    [17, 21, 'Cut as the foot leaves the ground.'],
    [21, 24, 'Bring that timing to new footage.'],
    [24, 29, 'Watch the cut.'],
    [29, 33, 'Replace just shot three with a snowy peak.'],
    [33, 36, 'AI edits. You keep the timeline.'],
  ],
}
function source(v, id) {
  v.dataset.clip = id
  v.src = url('media/' + id + '.mp4')
  const old = v.textTracks[0]
  if (old) {
    old.mode = 'hidden'
    for (const cue of Array.from(old.cues || [])) old.removeCue(cue)
  }
  if (!cues[id] || !window.VTTCue) return
  const track = old || v.addTextTrack('subtitles', 'English', 'en')
  for (const [a, b, text] of cues[id]) track.addCue(new VTTCue(a, b, text))
  track.mode = language() ? 'showing' : 'disabled'
}
const play = (v) =>
  v.play().catch((err) => {
    if (err.name !== 'AbortError') note(txt('请点播放重试', 'Press play to try again'))
  })
document.addEventListener(
  'play',
  (e) => {
    if (!(e.target instanceof HTMLVideoElement) || e.target.closest('.tile')) return
    for (const v of all('video')) if (v !== e.target) v.pause()
  },
  true,
)
for (const player of all('.player')) {
  const video = player.querySelector('video')
  source(video, video.dataset.clip)
  const seek = player.parentElement.querySelector('.seek')
  if (seek)
    seek.onclick = () => {
      video.currentTime = Number(seek.dataset.at)
      play(video)
    }
}
if ($('.hero')) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const modal = $('#trailer'),
    film = modal.querySelector('video')
  const strip = $('.strip')
  const stage = $('.stage')
  const hero = $('.hero')
  const takes = $('.takes')
  const reveal = new IntersectionObserver(
    (entries) => {
      for (const item of entries)
        if (item.isIntersecting) {
          item.target.classList.add('arrived')
          reveal.unobserve(item.target)
        }
    },
    { threshold: 0.015 },
  )
  if (!motion.matches) document.body.classList.add('kinetic')
  reveal.observe(takes)
  let active
  function timeline(container, buttons, seconds) {
    const video = container.querySelector('video')
    const toggle = container.querySelector('.toggle')
    const sound = container.querySelector('.volume')
    const isReel = container === hero
    // The full reel peaks at 6.2 Mbps. Pick a single rendition before playback,
    // including on wide screens with a slow connection to the Pages origin.
    const connection = navigator.connection
    const navigation = performance.getEntriesByType('navigation')[0]
    if (
      isReel &&
      (connection?.saveData || connection?.downlink < 6.5 || navigation?.responseStart > 1200)
    ) {
      video.src = url('media/matchcut-small.mp4')
    }
    const state = { video, allowed: !motion.matches && !navigator.connection?.saveData }
    let frame = 0,
      last = -1,
      scrubTime = null
    function show(time) {
      const progress = Math.min(1, Math.max(0, time / seconds))
      const scaled = progress * buttons.length
      const n = Math.min(buttons.length - 1, Math.floor(scaled))
      if (n !== last) {
        if (isReel) strip.style.setProperty('--index', n)
        buttons.forEach((b, j) => b.setAttribute('aria-current', String(n === j)))
        last = n
      }
      if (isReel) {
        strip.style.setProperty('--time', progress * 100 + '%')
        const stamp = $('.stamp time')
        const value = '00:' + String(Math.floor(time)).padStart(2, '0')
        if (stamp.textContent !== value) stamp.textContent = value
      } else {
        container.style.setProperty('--advance', String(scaled - n))
      }
    }
    function clock() {
      show(scrubTime ?? video.currentTime)
      if (!video.paused) frame = requestAnimationFrame(clock)
    }
    video.onplaying = () => {
      toggle.classList.add('playing')
      cancelAnimationFrame(frame)
      clock()
    }
    video.onpause = () => {
      toggle.classList.remove('playing')
      cancelAnimationFrame(frame)
    }
    video.onseeked = () => show(scrubTime ?? video.currentTime)
    const start = () => {
      active = state
      video.play().catch((e) => {
        if (e.name !== 'AbortError') {
          state.allowed = false
          if (e.name !== 'NotAllowedError') note(txt('请点播放重试', 'Press play to try again'))
        }
      })
    }
    state.start = start
    function jump(time) {
      if (video.readyState === 0 && video.paused && video.preload === 'none') {
        video.preload = 'auto'
        video.load()
      }
      video.currentTime = Math.min(time, seconds - 0.045)
      show(time)
    }
    toggle.onclick = () => {
      state.allowed = video.paused
      if (state.allowed) start()
      else video.pause()
    }
    sound.onclick = () => {
      video.muted = !video.muted
      sound.setAttribute('aria-pressed', String(!video.muted))
      if (video.paused && !video.muted) {
        state.allowed = true
        start()
      }
    }
    for (const [index, button] of buttons.entries()) {
      button.onclick = (e) => {
        if (e.detail && dragged) return
        state.allowed = true
        jump((seconds * index) / buttons.length)
        start()
      }
    }
    let dragged = false
    if (isReel) {
      let origin = null
      strip.onpointerdown = (e) => {
        if (!e.isPrimary || e.button !== 0) return
        origin = e.clientX
        dragged = false
      }
      strip.onpointermove = (e) => {
        if (origin === null || !e.isPrimary || !e.buttons) return
        if (!dragged && Math.abs(e.clientX - origin) < 6) return
        if (!dragged) {
          strip.setPointerCapture(e.pointerId)
          video.pause()
          dragged = true
        }
        const rect = strip.getBoundingClientRect()
        scrubTime = Math.min(
          seconds - 0.045,
          Math.max(0, (e.clientX - rect.left) / rect.width) * seconds,
        )
        show(scrubTime)
        // A range request per pointer event can starve the player on a cold cache.
        const ranges = video.buffered
        for (let n = 0; n < ranges.length; n++) {
          if (scrubTime >= ranges.start(n) && scrubTime < ranges.end(n)) {
            video.currentTime = scrubTime
            break
          }
        }
      }
      const finish = () => {
        if (scrubTime !== null) {
          const target = scrubTime
          scrubTime = null
          if (Math.abs(video.currentTime - target) > 0.001) jump(target)
          if (state.allowed) start()
        }
        origin = null
      }
      strip.onpointercancel = strip.onpointerup = finish
      strip.onlostpointercapture = (e) => {
        if (!e.buttons) finish()
      }
      strip.onpointerleave = () => {
        if (!dragged) origin = null
      }
    }
    return state
  }
  const main = timeline(hero, all('.strip button'), 12)
  const sequence = timeline(takes, all('.directions button'), 13.5)
  let raf
  function scroll() {
    raf = 0
    const rect = hero.getBoundingClientRect()
    const next = takes.getBoundingClientRect()
    const height = innerHeight
    const travel = Math.min(1, Math.max(0, -rect.top / rect.height))
    if (rect.bottom > 0 && !motion.matches) {
      stage.style.transform =
        'translate3d(0,' + travel * 11 + '%,0) scale(' + (1 + travel * 0.056) + ')'
      stage.style.opacity = 1 - travel * 0.52
    }
    const inView = travel > 0.12 && next.bottom > height * 0.16 && next.top < height * 0.65
    const visible = inView ? sequence : rect.bottom > 0 ? main : null
    if (active !== visible) {
      active?.video.pause()
      active = visible
      if (active?.allowed && !modal.open && !document.hidden) active.start()
    }
  }
  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(scroll)
  }
  addEventListener('scroll', schedule, { passive: true })
  addEventListener('resize', schedule)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) active?.video.pause()
    else if (active?.allowed && !modal.open) active.start()
  })
  motion.onchange = () => {
    main.allowed = sequence.allowed = !motion.matches
    document.body.classList.toggle('kinetic', !motion.matches)
    if (motion.matches) {
      active?.video.pause()
      stage.removeAttribute('style')
    } else if (active && !modal.open) active.start()
  }
  $('#watch').onclick = () => {
    active?.video.pause()
    modal.showModal()
    if (!film.src) source(film, 'trailer')
    play(film)
  }
  modal.onclose = () => {
    film.pause()
    if (active?.allowed && !document.hidden) active.start()
  }
  $('#close').onclick = () => modal.close()
  modal.onclick = (e) => {
    if (e.target === modal) modal.close()
  }
  scroll()
}
locale()
