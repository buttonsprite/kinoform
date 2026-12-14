export const places = { city: '楼外', studio: '工作室', station: '站台' }
export const accents = ['#ffce75', '#ff91aa', '#95f6fe', '#b7f39c']
export const presets = [
  {
    label: '末班车之后',
    brief:
      '23:58，下雨。楼外：又没赶上末班车。/ 工作室：屏幕亮起「别跑，我在」 / 站台：原来还有人等我。',
    weather: '雨',
    time: '23:58',
    screen: '消息',
    accent: accents[0],
    train: '向右',

    shots: [
      ['city', '又没赶上末班车。', '23:58', 3.25],
      ['studio', '这时，电脑亮了一下。', '别跑，我在', 3.25],
      ['station', '原来还有人等我。', '一起回家', 4.25],
    ],
  },
]
export const total = (d) => d.shots.reduce((s, v) => s + v.frames, 0)
export function locate(d, n) {
  let start = 0
  for (const [i, s] of d.shots.entries()) {
    if (n < start + s.frames || i === d.shots.length - 1) return { s, i, start }
    start += s.frames
  }
}
export function clean(p) {
  let checks = (v, choices, fallback) => (choices.includes(v) ? v : fallback)
  if (!Array.isArray(p.shots) || !p.shots.length || p.shots.length > 9)
    throw Error('每集可排 1 到 9 镜')
  if (p.shots.some((s) => !s || typeof s.place !== 'string' || !Object.hasOwn(places, s.place)))
    throw Error('此项目含其他片场的镜头，请用原版片场打开。')
  const shots = p.shots.map((s) => ({
    place: checks(s.place, Object.keys(places), 'city'),
    close: !!s.close,
    line: String(s.line || '').slice(0, 30),
    prop: String(s.prop || '').slice(0, 10),
    frames: Math.max(24, Math.min(24 * 15, Math.round(+s.frames) || 72)),
  }))
  return {
    format: 'nightline/1',
    label: String(p.label || '我的夜班').slice(0, 28),
    brief: String(p.brief || '').slice(0, 300),
    time:
      typeof p.time === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(p.time)
        ? p.time
        : '00:39',
    weather: checks(p.weather, ['雨', '晴夜', '雪', '流萤'], '雨'),
    screen: checks(p.screen, ['进度', '消息', '文件'], '消息'),
    train: checks(p.train, ['向右', '反向', '无列车'], '向右'),
    stationTrain: !!p.stationTrain,
    cat: p.cat !== false,
    caption: p.caption !== false,
    audio: p.audio !== false,
    accent: checks(p.accent, accents, accents[0]),
    shots,
  }
}
export function demo(i) {
  const p = presets[i]
  return clean({
    ...p,
    shots: p.shots.map(([place, line, prop, sec]) => ({
      place,
      line,
      prop,
      frames: Math.round(sec * 24),
      close: false,
    })),
  })
}
export function draft(raw) {
  const q = raw.trim()
  if (!q) throw Error('请先写一句故事')
  if (q.length > 300) throw Error('故事最长 300 字')
  const time = q.match(/(?:^|\D)([0-1]?\d|2[0-3])[:：点时]([0-5]\d)/)
  const hour = time
    ? time[1].padStart(2, '0') + ':' + time[2]
    : /傍晚|晚霞/.test(q)
      ? '18:40'
      : /早上|破晓|天亮|清晨/.test(q)
        ? '05:45'
        : '00:39'
  const weather = /雪/.test(q)
    ? '雪'
    : /流萤|萤火/.test(q)
      ? '流萤'
      : /无雨|晴|不下雨/.test(q)
        ? '晴夜'
        : '雨'
  const train = /无列车|不要列车|列车停运|没有车/.test(q)
    ? '无列车'
    : /向左|反向/.test(q)
      ? '反向'
      : '向右'
  const screen = /剪[辑片]|导出|渲染|上传|进度|剪好/.test(q)
    ? '进度'
    : /周报|邮件|文件|报告|交稿|改稿|文档/.test(q)
      ? '文件'
      : '消息'
  const lines = q
    .replace(/^(凌晨|晚上|清晨|早上|傍晚)?\s*\d{1,2}[:：点时]\d\d[分，,、。 ]*/, '')
    .replace(/^(小雨|下雨|下雪|小雪|流萤|晴夜|雨夜|雪夜|晴天|无雨|雨|雪|萤火虫)[。，,、 ]+/, '')
    .trim()
  let chunks = lines.split(/\s*[\/／\n]+\s*/).filter(Boolean)
  if (chunks.length < 2)
    chunks = lines
      .split(/(?<=[。！？；!?，,])/)
      .map((v) => v.trim())
      .filter(Boolean)
  chunks = chunks.filter((v) => !/^([。，, ])+$/.test(v))
  const blocks = chunks.flatMap((v) => v.match(/.{1,28}/gu) || [])
  if (!blocks.length) throw Error('请在时间和天气后面写下故事')
  if (blocks.length > 9) throw Error('请分成九个以内的短句，或分集制作')
  const topic = /周报/.test(q)
    ? '周报已提交'
    : /剪|导出|片子/.test(q)
      ? '导出完成'
      : /发版|上线/.test(q)
        ? '发布成功'
        : /改稿|改一/.test(q)
          ? '再改一版'
          : /吃饭|宵夜/.test(q)
            ? '留了宵夜'
            : /雪/.test(q)
              ? '窗外，下雪了'
              : /晚安/.test(q)
                ? '晚安'
                : /下班|回家/.test(q)
                  ? '可以收工了'
                  : '一条新消息'
  const ending = /晨|天亮|早安/.test(q)
    ? '早安'
    : /等|小橘|接我/.test(q)
      ? '一起回家'
      : /雪/.test(q)
        ? '初雪'
        : /加班|通宵/.test(q)
          ? '首班车进站'
          : '下一站 · 家'
  const hinted = (line) =>
    /车站|站台|长椅|月台/.test(line)
      ? 'station'
      : /电脑|室内|办公室|工作室|桌上|键盘|屏幕/.test(line)
        ? 'studio'
        : /街道|窗外|楼外|外景|城市/.test(line)
          ? 'city'
          : ''
  function strip(s) {
    return s.replace(/^(楼外|外景|街道|电脑|室内|工作室|站台|月台|车站)[：:]/, '').trim()
  }
  let shots
  if (blocks.length === 1) {
    const line = blocks[0]
    shots = [
      ['city', '', hour],
      ['studio', strip(line), topic],
      ['station', '', ending],
    ]
  } else {
    shots = blocks.map((line, i) => {
      const place =
        hinted(line) ||
        (i === blocks.length - 1 && blocks.length > 2 ? 'station' : i % 2 ? 'studio' : 'city')
      return [place, strip(line), place === 'city' ? hour : place === 'studio' ? topic : ending]
    })
  }
  const selected = shots.map(([place, line, prop]) => {
    const literal = line.match(/[「“](.{1,10}?)[」”]/u)
    return {
      place,
      close: /特写|近景/.test(line),
      line: line.replace(/^(特写|近景)[：:]/, ''),
      prop: literal ? literal[1] : prop,
      frames: Math.round(
        24 * Math.max(line ? 2.6 : 1.95, Math.min(7.5, 0.98 + [...line].length * 0.21)),
      ),
    }
  })
  return clean({
    brief: q,
    label:
      strip(blocks[0])
        .replace(/[，。！？,、]/g, '')
        .slice(0, 15) || '夜班手记',
    weather,
    train,
    time: hour,
    screen,
    stationTrain: /列车进站|站台过车|上车|首班车/.test(q),
    shots: selected,
    cat: !/不要猫|无猫|没有猫/.test(q),
    accent: weather === '雪' ? accents[2] : weather === '流萤' ? accents[3] : accents[0],
  })
}
