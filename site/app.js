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
    $('#attribution').hidden = key !== 'text'
  }
  for (const b of filters)
    b.onclick = () => {
      history.pushState(null, '', location.pathname + '?type=' + b.dataset.kind)
      render()
    }
  addEventListener('popstate', render)
  render()
}
for (const tile of all('.tile')) {
  const thumb = tile.querySelector('video')
  const link = tile.querySelector('a')
  function reset() {
    thumb.pause()
    tile.classList.remove('previewing')
  }
  function preview() {
    if (!thumb.src) thumb.src = url('media/' + thumb.dataset.clip + '.mp4')
    thumb.play().catch(() => reset())
  }
  thumb.onplaying = () => tile.classList.add('previewing')
  const hover = () => matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches
  tile.onmouseenter = () => hover() && preview()
  tile.onmouseleave = reset
  link.onfocus = () => hover() && preview()
  link.onblur = reset
  tile.querySelector('button').onclick = () => (thumb.paused ? preview() : reset())
  new IntersectionObserver(([v]) => {
    if (!v.isIntersecting) reset()
  }).observe(tile)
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
  lesson1: [
    [0, 2, 'Bring your new teammate over to the computer.'],
    [2, 4.8, 'Hand over project files and past work.'],
    [4.8, 6.8, 'It can check the files and make tables.'],
  ],
  lesson2: [
    [0, 3.8, 'Make a dedicated folder for your AI on your computer.'],
    [3.8, 6.1, 'The most useful part is one page.'],
    [6.1, 7.88, 'I call it “Read me first”.'],
  ],
  travel: [[1.3, 5, 'Just listen to the sea.']],
  tokyo: [[1.3, 4.3, 'A bowl of hot ramen.']],
  coffee: [[1.3, 4.3, 'A latte.']],
  comedy: [
    [0, 1.4, 'I didn’t eat it!'],
    [1.4, 2.9, 'The last pudding…'],
    [2.9, 4.35, 'So who did?'],
    [4.35, 6.5, 'Your mouth tells another story.'],
  ],
  case: [
    [0, 2.2, 'A paw print.'],
    [2.2, 4.2, 'The missing pudding.'],
    [4.2, 6.5, 'Cream on the whiskers.'],
    [6.5, 8.5, 'The evidence disappears.'],
  ],
  chapter: [
    [0, 2.7, 'I. The pudding'],
    [2.7, 5.2, 'II. A guest'],
    [5.2, 7.9, 'III. The empty plate'],
    [7.9, 10.5, 'IV. A satisfied customer'],
  ],
  rush: [
    [0, 1.2, 'Target: pudding'],
    [1.2, 2.5, 'Gone!'],
    [2.5, 3.7, 'Suspect located.'],
    [3.7, 5, 'Caught!'],
  ],
  'second-thought': [
    [0, 1.8, 'On a diet.'],
    [2.25, 4, 'Starting tomorrow.'],
  ],
  'second-b': [
    [0, 1.8, 'On a diet.'],
    [2.75, 4, 'Starting tomorrow.'],
  ],
  'audience-first': [[0, 4, 'One rope. Two sports.']],
  'audience-b': [[0, 4, 'A hundred-meter sprint, standing still.']],
  'split-proof': [[1, 4, 'Change only one shot.']],
  'contact-print': [[0, 3, 'Listen to that sound again.']],
}
cues['travel-b'] = cues.travel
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
  const tabs = player.querySelectorAll('.tabs button')
  if (tabs.length === 1) tabs[0].parentElement.hidden = true
  for (const control of tabs)
    control.onclick = () => {
      if (video.dataset.clip !== control.dataset.variant) {
        source(video, control.dataset.variant)
        for (const b of tabs) b.setAttribute('aria-pressed', String(b === control))
        video.removeAttribute('poster')
      }
      video.currentTime = 0
      play(video)
    }
  const seek = player.parentElement.querySelector('.seek')
  if (seek)
    seek.onclick = () => {
      video.currentTime = Number(seek.dataset.at)
      play(video)
    }
}
if ($('.demo')) {
  const frames = $('.frames'),
    video = frames.querySelector('video'),
    bar = $('.scale input'),
    playBtn = $('#play')
  const clips = ['draft', 'chime', 'night']
  const quotes = all('.quote q')
  let active = -1
  const display = (seconds) => {
    const value = Math.min(seconds, 30)
    bar.value = value
    $('.scale').style.setProperty('--progress', (value / 30) * 100 + '%')
    $('output').textContent = '00:' + String(Math.floor(value)).padStart(2, '0') + ' / 00:30'
  }
  const seek = (value, running) => {
    const n = Math.min(2, Math.floor(value / 10))
    if (active !== n) {
      active = n
      video.src = url('media/' + clips[n] + '.mp4')
      frames.classList.toggle('wide', n === 2)
      quotes.forEach((q, j) => (q.hidden = j !== n))
    }
    video.currentTime = Math.min(value % 10, 9.95)
    display(value)
    if (running) play(video)
  }
  video.onloadeddata = () => frames.classList.add('ready')
  video.ontimeupdate = () => {
    if (!video.seeking) display(active * 10 + video.currentTime)
  }
  video.onended = () => {
    if (active === 2) {
      display(30)
      return
    }
    seek((active + 1) * 10, true)
  }
  video.onplay = () => playBtn.classList.add('playing')
  video.onpause = () => playBtn.classList.remove('playing')
  frames.onclick = playBtn.onclick = () => {
    if (active === -1 || video.ended) seek(0, true)
    else if (video.paused) play(video)
    else video.pause()
  }
  $('#prev').onclick = () => seek((active < 0 ? 0 : (active + 2) % 3) * 10, true)
  $('#next').onclick = () => seek((active < 0 ? 2 : (active + 1) % 3) * 10, true)
  $('#sound').onclick = () => {
    $('#sound').classList.toggle('audible', video.muted)
    video.muted = !video.muted
  }
  bar.oninput = () => seek(Math.min(+bar.value, 29.95), !video.paused)
  const modal = $('#trailer'),
    film = modal.querySelector('video')
  $('#watch').onclick = () => {
    modal.showModal()
    if (!film.src) source(film, 'trailer')
    play(film)
  }
  modal.onclose = () => {
    film.pause()
  }
  $('#close').onclick = () => modal.close()
  modal.onclick = (e) => {
    if (e.target === modal) modal.close()
  }
}
locale()
