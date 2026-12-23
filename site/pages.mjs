const icons = {
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  back: '<path d="M21 12H4m7 7-7-7 7-7"/>',
  up: '<path d="M5 19 19 5M6 5h13v13"/>',
  globe:
    '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5"/><path d="M3 9h18M3 15h18"/>',
  play: '<path d="M6 4 20 12 6 20Z"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3Zm13 0 6 6m0-6-6 6"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3Zm13-1q4 4 0 8m3-11q7 7 0 14"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H3v13h2"/>',
  chat: '<path d="M21 11a9 8 0 0 1-9 8q-1 0-3-.5L4 21l1-5a9 8 0 1 1 16-5Z"/>',
  close: '<path d="m5 5 14 14M5 19 19 5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  film: '<rect x="2" y="5" width="20" height="15" rx="2"/><path d="M2 10h20M7 5l-3 5m10-5-3 5m10-5-3 5"/>',
  photo:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m4 19 6-6 3 3 3-4 5 6"/>',
  adjust:
    '<path d="M2 6h5m5 0h10M2 18h11m5 0h4"/><circle cx="9.5" cy="6" r="2.5"/><circle cx="15.5" cy="18" r="2.5"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6m0-10v.4"/>',
}
const i = (k) =>
  `<svg class="i i-${k}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[k]}</svg>`
const t = (zh, en) =>
  `<span class="zh" lang="zh-CN">${zh}</span><span class="en" lang="en">${en}</span>`
const a = (zh, en) => `aria-label="${zh}" data-en="${en}" data-zh="${zh}"`
const data = (x) => JSON.stringify(x).replaceAll('<', '\\u003c')
const types = {
  style: ['整套剪法', 'Styles'],
  text: ['花字', 'Titles'],
  cut: ['转场', 'Transitions'],
  shot: ['镜头', 'Shots'],
}
const titles = {
  '': ['和 AI 聊几句，剪出你的片子。', 'Edit your video by chatting with AI.'],
  'effects/': ['效果库', 'Effects'],
  'showcase/': ['作品', 'Films'],
  'start/': ['快速开始', 'Quick start'],
}

const repo = 'https://github.com/buttonsprite/kinoform'
const audioCredit = `<p class="credits">${t('弦乐', 'Strings')} · <a href="https://commons.wikimedia.org/wiki/File:The_Modena_Chamber_Orchestra_-_Vivaldi%27s_Winter,_RV_297_-_I._Allegro_non_molto.ogg">Vivaldi · Winter — The Modena Chamber Orchestra</a></p>`
const tug = `<p class="credits"><a href="https://commons.wikimedia.org/wiki/File:Tug_of_War.webm">Tug of War · JyotiPN</a> · ${t('节选、重排、裁切、花字与混音', 'Excerpted, reordered, cropped, captioned and remixed')} · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></p>`
function tile(e, home = false) {
  return `<article class="tile ${home ? 'cover' : ''}" data-kind="${e.kind}">
    <div class="thumb"><img loading="lazy" class="still ${e.video}" alt="" src="${home && e.id === 'comedy' ? 'media/cat.jpg' : e.poster}"><video muted playsinline loop preload="none" data-clip="${e.video}"></video></div>
    <a href="${e.page}"><h3>${t(...e.name)}${home ? '' : i('up')}</h3>${home ? '' : `<p>${t(...e.ask)}</p>`}</a>
    <button class="touch-preview" ${a('预览' + e.name[0], 'Preview ' + e.name[1])}>${i('play') + i('pause')}</button></article>`
}
function home(items) {
  const shots = [
    ['展臂', 'Ballet'],
    ['入水', 'Swimmer'],
    ['追浪', 'Surf'],
    ['雪脊', 'Snow'],
    ['足尖', 'Pointe'],
    ['起跑', 'Sprint'],
  ]
  const changes = [
    ['脚尖离地，就切到舞者展臂。', 'Cut to the outstretched arms as her feet lift.'],
    ['用这个节奏，剪一版运动片。', 'Keep that rhythm for the sports footage.'],
    ['只把第三镜的海浪换成雪山。', 'Swap the waves for snow in shot three. Nothing else.'],
  ]
  const tracks = [
    ['ballet-1', 'travel-1', '第一镜', 'Shot one'],
    ['ballet-2', 'travel-2', '第二镜', 'Shot two'],
    ['ballet-3', 'travel-3', '第三镜', 'Shot three'],
  ]
  const sound = `<button class="volume" ${a('开关声音', 'Toggle sound')} aria-pressed="false">${i('mute') + i('sound')}</button>`
  return `<section class="hero">
    <div class="aperture" aria-hidden="true"><div class="stage">
      <video muted playsinline loop disablepictureinpicture preload="none" poster="media/matchcut.jpg">
        <source media="(max-width: 560px)" src="media/matchcut-portrait.mp4" type="video/mp4">
        <source src="media/matchcut.mp4" type="video/mp4">
      </video>
    </div></div>
    <div class="intro">
      <h1>${t('和 <em>AI</em> 聊几句，<br>剪出你的片子。', 'Edit your video<br>by chatting with <em>AI</em>.')}</h1>
      <div class="actions">
        <a class="primary" href="start/">${t('用 Codex 开始剪', 'Start with Codex')}${i('up')}</a>
        <button id="watch"><span class="circle">${i('play')}</span>${t('观看发布片', 'Watch film')} <time>00:40</time></button>
      </div>
    </div>
    <div class="transport">
      <button class="toggle" id="play" ${a('播放或暂停剪辑短片', 'Play or pause reel')}>${i('play') + i('pause')}</button>
      <div class="strip" role="group" ${a('跳到指定镜头', 'Jump to shot')}>
        ${shots.map(([name, en], n) => `<button type="button" ${a('跳到' + name, 'Jump to ' + en)} aria-current="${!n}"><img alt="" src="media/reel-${n + 1}.jpg"></button>`).join('')}
        <span class="playhead"></span>
      </div>
      <div class="stamp"><time>00:00</time> / 00:12</div>${sound}
    </div>
  </section>
  <section class="takes" ${a('浪与雪的三次剪辑', 'Three edits of Waves & Snow')}>
    <div class="assembly">
      <div class="landing">
        <div class="take-film">
          <video poster="media/take-ballet.jpg" src="media/edits.mp4" loop muted playsinline preload="none"></video>
          <span class="splice" aria-hidden="true"></span>
          <button class="toggle" ${a('播放或暂停三版对比', 'Play or pause comparison')}>${i('play') + i('pause')}</button>
          ${sound}
        </div>
      </div>
      <div class="tracks" role="group" ${a('按剪点回看', 'Replay a shot')}>
        ${tracks
          .map(
            ([ref, sport, zh, en], n) => `<button ${a(zh, en)} aria-current="${n === 0}">
          <img alt="" src="media/${ref}.jpg" loading="lazy"><img alt="" src="media/${sport}.jpg" loading="lazy">
          ${n === 2 ? '<img alt="" src="media/replacement-3.jpg" loading="lazy">' : ''}
        </button>`,
          )
          .join('')}
        <div class="wave" aria-hidden="true"><img alt="" src="media/ballet-wave.svg"><img alt="" src="media/sport-wave.svg"></div>
        <span class="playhead" aria-hidden="true"></span>
      </div>
    </div>
    <div class="directions">
      ${changes.map(([zh, en], n) => `<button aria-current="${!n}"><small>0${n + 1}</small>${t(zh, en)}${i('play')}</button>`).join('')}
    </div>
  </section>
  <section class="featured"><div class="section-head"><h2>${t('精选风格', 'Featured styles')}</h2><a href="effects/">${t('查看全部效果', 'All effects')} ${i('arrow')}</a></div>
  <div class="grid">${items
    .slice(0, 3)
    .map((e) => tile(e, true))
    .join('')}</div></section>
  <dialog id="trailer" ${a('浪与雪', 'Waves & Snow')}><button id="close" ${a('关闭', 'Close')}>${i('close')}</button><video controls playsinline preload="none" data-clip="trailer"></video>${audioCredit}</dialog>`
}
function gallery(items) {
  return `<section class="library"><h1>${t(...titles['effects/'])}</h1><div class="tabs">${Object.entries(
    types,
  )
    .map(([k, v]) => `<button data-kind="${k}" aria-pressed="${k === 'style'}">${t(...v)}</button>`)
    .join('')}</div>
 <div class="grid">${items.map((e) => tile(e)).join('')}</div><div id="attribution" hidden>${tug}</div></section>`
}
function player(versions, poster) {
  return `<div class="player">
  <video class="${['travel', 'lesson1', 'draft', 'contact-print', 'passing-day'].includes(poster) ? 'portrait' : ''}" controls playsinline preload="metadata" poster="media/${poster}.jpg" data-clip="${versions[0][0]}"></video>
  <div class="tabs">${versions.map(([id, z, en], n) => `<button data-variant="${id}" aria-pressed="${!n}">${t(z, en)}</button>`).join('')}</div></div>`
}
function detail(e) {
  const code = e.kind !== 'style'
  const row = (icon, zh, en, value) => `<div><dt>${i(icon)}${t(zh, en)}</dt><dd>${value}</dd></div>`
  return `<section class="detail"><a class="back" href="effects/?type=${e.kind}">${i('back')}${t('效果库', 'Effects')}</a>
 <div class="split">
 ${player(e.versions, e.video)}
 <div class="summary"><h1>${t(...e.name)}</h1><q>${t(...e.ask)}</q>
 ${e.requires ? `<p class="needs">${e.requires}</p>` : ''}
 <div class="actions"><button class="primary" data-copy="ask">${i('chat')}${t('复制给 AI', 'Copy for AI')}</button>
 <a class="outline" href="${e.studio}">${e.kind === 'style' ? t('试剪样片', 'Edit sample') : t('打开工作台', 'Open Studio')}${i('up')}</a></div>
 <a class="sub" href="start/?effect=${e.id}">${t('首次使用？安装 KinoForm', 'New here? Set up KinoForm')} ${i('arrow')}</a></div></div>
 <dl>
 ${row('film', '适合', 'Best for', t(...e.when) + ' ' + t(...e.skip))}
 ${row('photo', '使用素材', 'Materials', t(...e.inputs))}
 ${row('adjust', '接着改', 'Follow-up', `<div class="revision">${t(...e.edit)} <button data-copy="edit" ${a('复制改稿要求', 'Copy revision')}>${i('copy')}</button></div>`)}
 ${row('download', '下载', 'Download', `<a class="under" download href="${e.resource}">${code ? t('手法源码包', 'Technique ZIP') : t('风格文件', 'Style JSON')} ↓</a> <small>KinoForm · v${e.version}</small>`)}
 </dl>
 <details><summary>${i('info')}${t('技术信息', 'Technical details')}</summary>
 <p>${code ? t('安装包已包含此手法。使用独立源码前，先核对来源和依赖。', 'Included in the installer. Review the source and dependencies before using the standalone package.') : t('可在工作台的「风格」中导入 JSON。', 'Import the JSON in the Studio style panel.')}</p>
 <p>${e.id} · ${code ? 'Node.js 24 · Chrome · FFmpeg · ' + e.requires : e.format + ' · ' + e.styleName}</p>
 <p>SHA-256 <code>${e.sha256}</code></p>
 ${code ? `<a class="under" href="${e.spec}">${t('输入与参数', 'Inputs & parameters')} ↗</a>` : ''}
 </details>
 ${e.id === 'audience-first' ? tug : e.id === 'slow-travel' ? audioCredit : ''}
 </section>`
}
const films = [
  [
    'trailer',
    '浪与雪',
    'Waves & Snow',
    '同样是离地那一拍，舞鞋换成跑鞋，舞台换成泳池。',
    'One push off the ground connects ballet to the pool.',
    'relay-and-distance',
    13,
  ],
  [
    'chime',
    '去海边',
    'To the Sea',
    '同一段旅程，只换第三镜。再把这五个剪点带进雨夜。',
    'Change one shot, then take the same five beats into a rainy night.',
    'slow-travel',
    2.7,
  ],
  [
    'comedy',
    '谁动了布丁',
    'Who Ate the Pudding?',
    '四张照片，四种剪法。看看你是在哪一秒发现真凶的。',
    'Four photos, four cuts. When did you spot the culprit?',
    'comedy',
    3.2,
  ],
  [
    'lesson1',
    'AI 基础课 · 选段',
    'AI Basics · Excerpts',
    '换一期内容，保留先看结果、再给批注的节奏。',
    'New lesson, same rhythm. Show the result before the aside.',
    'clear-tutorial',
    2,
  ],
  [
    'passing-day',
    '车窗里的一天',
    'A Day in the Windows',
    '让每扇窗带过一段记忆。',
    'A different memory in each window.',
    'passing-day',
    1.2,
  ],
]
function showcase(items) {
  return `<section class="works"><h1>${t(...titles['showcase/'])}</h1>${films
    .map(([id, z, en, cz, ce, target, at]) => {
      const e = items.find((v) => v.id === target)
      const versions =
        id === 'chime'
          ? [
              ['draft', '初剪', 'First cut'],
              ['chime', '换一镜', 'One change'],
              ['night', '雨夜', 'Night'],
            ]
          : id === 'trailer'
            ? [[id, '发布片', 'Trailer']]
            : e.versions
      return `<article id="${id}" class="split">
 ${player(versions, versions[0][0])}<div class="summary"><h2>${t(z, en)}</h2><p>${t(cz, ce)}</p><button class="seek" data-at="${at}">${i('play')} 00:${String(Math.floor(at)).padStart(2, '0')} · ${t('看这一刀', 'Jump to the cut')}</button><a class="sub" href="${e.page}">${t(...e.name)} ${i('arrow')}</a></div></article>`
    })
    .join(
      '',
    )}${audioCredit}<p class="credits"><a href="https://mixkit.co/license/">${t('发布片实拍素材', 'Trailer footage')} · Mixkit</a></p></section>`
}
function start(agent) {
  const block = (key, label) =>
    `<div class="copyline"><div id="${key}">${label}</div><button data-copy="${key}">${i('copy')}${t('复制', 'Copy')}</button></div>`
  return `<section class="guide"><h1>${t('用 Codex 开始剪', 'Start with Codex')}</h1>
 <p class="lead">${t('在电脑上准备一个素材文件夹，原片和参考片分开放。', 'On your computer, put footage and references in separate folders inside one project.')}</p>
 <a class="primary" download href="${agent.file}">${i('download')}${t('下载 KinoForm 安装包', 'Download KinoForm')}</a>
 <p class="needs">v${agent.version} · Node.js 24+ · npm · Chrome · FFmpeg + ffprobe</p>
 <section><h2>1　${t('安装到素材项目', 'Set up your project')}</h2>
 <p>${t('解压下载包，保留里面的四个文件。在 Codex 中打开素材文件夹，把下面这句话发给它。', 'Unzip the download and keep the four files together. Open the footage folder in Codex and send this message.')}</p>
 ${block('install', t('请用下载目录中解压后的 KinoForm 安装包里的 install.mjs，给当前素材项目安装 Skill 和 MCP，检查依赖。只修改当前项目。', 'Use install.mjs in the extracted KinoForm kit in Downloads to install the Skill and MCP in this footage project. Check dependencies. Keep changes local to this project.'))}
 <details><summary>${t('手动安装与校验', 'Manual install & checksum')}</summary>
 <p>${t('在解压目录里执行，把路径换成已有的素材文件夹。', 'From the extracted folder, substitute the path of your existing footage directory.')}</p>
 <code>node install.mjs "/path/to/footage"</code><p>ZIP SHA-256 · ${agent.sha256}</p></details></section>
 <section><h2>2　${t('剪出第一版', 'Make a first cut')}</h2><p>${t('安装通过后，在同一项目开启新的 Codex 对话。可直接说想法，也可以从效果库带来一套剪法。', 'Start a new Codex chat in the same project. Describe your idea or bring a style from the library.')}</p>
 ${block('ask', t('用 KinoForm 把这些素材剪成一条短片。参考我喜欢的节奏，保留现场声。给我 MP4、可编辑工程和下一条能用的风格。', 'Use KinoForm to edit a short film. Follow my reference rhythm and keep the location sound. Deliver an MP4, an editable project and a reusable style.'))}</section>
 <section><h2>3　${t('接着改', 'Refine the cut')}</h2>
 ${block('edit', t('只把第三镜换成另一个角度，原声和其他镜头别动。另存一版。', 'Replace only the third shot with another angle. Keep the audio and other shots. Save a new version.'))}
 <p>${t('成片在项目里的 KinoForm/版本名/film.mp4。保留整个版本文件夹，随时可以继续修改。', 'Find the result at KinoForm/version/film.mp4. Keep the full version folder for later edits.')}</p></section></section>`
}
export function page(path, items, agent) {
  const entry = items.find((x) => x.page === path)
  const title = entry?.name || titles[path]
  const root = '../'.repeat(path.split('/').length - 1) || './'
  const logo = `<a class="logo" href="./"><img src="brand/kinoform.svg" alt="KinoForm"></a>`
  const body = entry
    ? detail(entry)
    : path === 'effects/'
      ? gallery(items)
      : path === 'showcase/'
        ? showcase(items)
        : path === 'start/'
          ? start(agent)
          : home(items)
  const redirect = path
    ? ''
    : `<script>if(new URLSearchParams(location.search).has('demo'))location.replace('studio/'+location.search+location.hash)</script>`
  return `<!doctype html><html lang="zh-CN"><head>
 <meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <base href="${root}">${redirect}
 <title>KinoForm · ${title[0]}</title><meta name="description" content="${entry?.ask[0] || '和 AI 聊几句，剪出你的片子。把素材交给 Codex，保留可编辑工程和下次能用的风格。'}">
 <link rel="icon" href="brand/mark.svg">
 <script>try{if(localStorage.getItem('kinoform.lang')==='en')document.documentElement.lang='en'}catch{}</script>
 ${path ? '' : '<link rel="preload" as="image" href="media/matchcut.jpg" fetchpriority="high">'}<link rel="stylesheet" href="site.css"><script defer src="app.js"></script></head>
 <body${path ? '' : ' class="premiere"'}><div class="shell"><header>${logo}
 <nav>${Object.entries(titles)
   .slice(1)
   .map(
     ([url, text]) =>
       `<a href="${url}" ${path.startsWith(url) ? 'aria-current="page"' : ''}>${t(...text)}</a>`,
   )
   .join('')}</nav>
 <div class="options"><button id="lang">${i('globe')}${t('EN', '中文')}</button><a class="outline" href="studio/">${t('打开工作台', 'Open Studio')}${i('up')}</a></div></header>
 <main>${body}</main>
 <footer>${logo}<a href="registry/catalog.json">${t('资源目录', 'Registry')}</a><a href="${repo}/issues/new">${t('反馈与投稿', 'Feedback')}</a><a href="${repo}">GitHub ${i('up')}</a></footer>
 </div><div id="notice" role="status"></div>
 <script type="application/json" id="page">${data({ title, entry, items: path === 'start/' ? items : undefined })}</script></body></html>`
}
