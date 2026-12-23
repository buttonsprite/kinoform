// Only explicitly curated examples are published. Package metadata comes from the installer at build time.
const styles = ['comedy', 'case', 'chapter', 'rush']
const names = {
  comedy: ['综艺反应', 'Comedy Reactions'],
  case: ['悬疑推理', 'Mystery'],
  chapter: ['对称喜剧', 'Deadpan Comedy'],
  rush: ['漫画快切', 'Comic Cuts'],
}
const pudding = styles.map((id) => [id, ...names[id]])
const items = []
function effect(id, kind, name, versions, ask, edit, when, inputs, skip, requires = '') {
  const video = versions[0][0]
  const studio = styles.includes(id)
    ? 'studio/?demo=' + id + '&sample=pudding'
    : kind === 'style'
      ? 'studio/?look=' + id
      : 'studio/'
  items.push({ id, kind, name, versions, video, ask, edit, when, inputs, skip, requires, studio })
}
effect(
  'slow-travel',
  'style',
  ['松弛旅行', 'Slow Travel'],
  [
    ['travel', '听见海浪', 'Waves up'],
    ['travel-b', '原配乐音量', 'Full music'],
    ['tokyo', '拉面版', 'Ramen'],
    ['coffee', '换成拿铁', 'Latte'],
  ],
  [
    '海边这几秒，把音乐放轻，让我听见浪声。',
    'Let me hear the waves. Turn the music down as we reach the sea.',
  ],
  [
    '浪声提前一点进来，离开海边再把配乐推回来。',
    'Bring the surf in a little earlier. Restore the music as we leave the coast.',
  ],
  [
    '旅行、日常散步。用原声把地点连起来，抵达后多停一拍。',
    'Travel diaries and walks. Carry location sound across cuts and linger on arrival.',
  ],
  [
    '竖屏沿途片段、环境声和配乐。风格文件保留节奏、字幕和混音说明，音量由 AI 按现场声调整。',
    'Vertical clips, ambience and music. The style saves shot lengths, subtitles and mixing notes. Let the agent adjust levels to the recording.',
  ],
  ['没有清晰环境声时，保留音乐。', 'Keep the music up when location sound is unusable.'],
)
effect(
  'clear-tutorial',
  'style',
  ['清爽讲解', 'Clear Tutorials'],
  [
    ['lesson1', '第一期', 'Episode 1'],
    ['lesson2', '第二期', 'Episode 2'],
  ],
  ['先让我看清操作结果，再出旁边那句吐槽。', 'Show the result first. Give me a beat before the aside.'],
  [
    '标注移到按钮下面，等半秒再出现，口播别动。',
    'Move the underline below the button and delay it half a second. Keep the voiceover intact.',
  ],
  [
    '操作教程、知识栏目。一次强调一个变化，标记跟着讲解走。',
    'Walkthroughs and recurring lessons. Highlight one change at a time.',
  ],
  [
    '录屏或图解、口播和字幕。风格文件提供下划线与批注时序，示例中的人物和插画独立制作。',
    'A screen recording or diagram, narration and captions. The style includes timed marks and notes. Illustrated characters belong to the examples.',
  ],
  ['画面已经说清楚的地方，让标注退场。', 'Remove the callout when the action speaks for itself.'],
)
function cat(id, ask, edit, when, skip) {
  effect(
    id,
    'style',
    names[id],
    pudding.toSorted(([a], [b]) => Number(b === id) - Number(a === id)),
    ask,
    edit,
    when,
    [
      '交代场景、线索、反应、揭晓各一镜。可以换照片或视频。',
      'Four shots or photos for the setup, clue, reaction and reveal.',
    ],
    skip,
  )
}
cat(
  'comedy',
  [
    '先给猫一个心虚的特写，等半拍再弹字。',
    'Start on the guilty look. Let the caption land half a beat later.',
  ],
  [
    '最后一句等它舔完嘴再出，其他镜头不变。',
    'Hold the punchline until the cat licks its lips. Keep the other shots.',
  ],
  [
    '宠物和朋友之间的反差笑点。表情先出，文字接话。',
    'Pets and friends. Let the face tell the joke before the caption.',
  ],
  ['没有反应镜头就跳过回放。', 'Skip the replay without a reaction.'],
)
cat(
  'case',
  ['先给空盘子，最后才让人看到它舔嘴。', 'Start on the empty plate. Hide the lick until the end.'],
  [
    '爪印再停半秒，别提前揭晓。',
    'Hold on the paw print another half second. Keep the reveal for last.',
  ],
  ['从细节倒推经过。先露出线索，再给答案。', 'Work back from a clue and reveal the answer last.'],
  ['看不清的细节不要圈成证据。', 'Only mark clues viewers can actually see.'],
)
cat(
  'chapter',
  ['让猫坐在正中间，像翻章节一样换景。', 'Keep the cat dead center and turn each scene like a page.'],
  ['第二次换景用横移，标题保持原位。', 'Slide into the second scene change. Keep the title in place.'],
  [
    '正面构图的冷幽默。让每次换景像翻开下一章。',
    'Dry comedy in centered compositions, with a chapter for each beat.',
  ],
  ['不要为追求对称裁掉关键动作。', 'Keep the action visible even if it breaks symmetry.'],
)
cat(
  'rush',
  ['前面快一点，最后定在露馅的那一帧。', 'Cut fast, then freeze on the giveaway.'],
  [
    '把最后的定格延长半秒，重音留在切点。',
    'Extend the freeze by half a second. Keep the hit on the cut.',
  ],
  [
    '动作高光和短预告。红黑色块、斜切和重击一起收尾。',
    'Action highlights and teasers. Finish with a red slash and a sharp hit.',
  ],
  ['要读长句的地方放慢节奏。', 'Ease off for lines that need time to read.'],
)
effect(
  'second-thought',
  'text',
  ['改口', 'Second Thoughts'],
  [
    ['second-thought', '气泡揭晓', 'Bubble'],
    ['second-b', '盖章揭晓', 'Stamp'],
  ],
  [
    '先打出「一直在减肥」，划掉，再改成「明天开始」。',
    'Write “On a diet”, strike it out and reveal “Starting tomorrow”.',
  ],
  ['答案晚半秒出现，改成盖章。', 'Reveal the answer half a second later with a stamp.'],
  ['适合刚说完就被画面拆穿的瞬间。', 'When the picture contradicts the claim.'],
  [
    '主画面、猜测、答案，可加反应图和拟音。',
    'A shot, a guess and an answer. Optional reaction and sound.',
  ],
  ['没有转折就保留原画。', 'Skip it without a twist.'],
)
effect(
  'audience-first',
  'text',
  ['幕前综艺', 'Live Reactions'],
  [
    ['audience-first', '动作重音', 'Highlight'],
    ['audience-b', '双行叠印', 'Two lines'],
  ],
  [
    '让观众先看到队尾的动作，再用花字点出来。',
    'Let viewers spot the action at the back before calling it out.',
  ],
  ['字往旁边挪，别挡住脸。', 'Shift the words away from faces.'],
  [
    '运动、多人互动。保留现场声，让字跟着动作走。',
    'Sports and group reactions. Time the words to the action.',
  ],
  ['实拍画面与同期声，另备要强调的短句。', 'Live footage, location audio and one short line.'],
  ['动作本身很清楚时，少加一行。', 'Use fewer words when the action is clear.'],
)
effect(
  'relay-and-distance',
  'cut',
  ['接力与逼近', 'Call & Response'],
  [
    ['relay-and-distance', '快接', 'Quick reply'],
    ['relay-b', '停半拍', 'Delayed reply'],
  ],
  ['盘子一空，马上切到猫的表情。', 'As soon as the plate is empty, cut to the cat.'],
  ['再等半拍，让人看见盘子上的爪印。', 'Wait another beat so we can see the paw print.'],
  [
    '动作和回应来回切换，或者用读数推进紧张感。',
    'Cut between cues and responses or build tension with a changing reading.',
  ],
  ['两组对应画面和各自动作落点。', 'Two sets of related shots with cue points.'],
  ['状态没有变化就不重复切镜。', 'Hold when the state stays the same.'],
)
effect(
  'contact-print',
  'cut',
  ['显影', 'Contact Print'],
  [
    ['contact-print', '风铃里的海', 'Through glass'],
    ['contact-b', '胶片回看', 'Rewind'],
  ],
  [
    '倒回刚才那格风铃，让海面从玻璃里浮出来。',
    'Rewind to the chime and bring the ocean up inside the glass.',
  ],
  ['多停一秒，再回到海面。', 'Hold for another second before returning to the sea.'],
  ['在一卷旅行片段里找回一段声音。', 'Rediscover a sound in a travel reel.'],
  ['六段至少五秒的短片，另备照片题字。', 'Six clips of at least five seconds each and a caption.'],
  [
    '没有透明圆形物时直接切回远景。',
    'Cut straight to the wide shot without a round transparent object.',
  ],
  '@napi-rs/canvas',
)
effect(
  'passing-day',
  'shot',
  ['车窗里的一天', 'A Day in the Windows'],
  [
    ['passing-day', '沿海', 'Coast'],
    ['pass-b', '夜行', 'Night'],
  ],
  ['把这一天的片段依次放进驶过的车窗。', 'Play the day back in the windows of a passing train.'],
  ['车尾离开时，让海面入夜。', 'Let night fall over the sea as the last carriage leaves.'],
  ['用窗框串起一天的记忆。', 'Frame a day of memories in passing windows.'],
  [
    '列车底片、窗内片段、夜景。换车需重标窗框。',
    'Train plate, inserts and night view. Retrack the windows for a new train.',
  ],
  ['没有清晰的窗框就换一种转场。', 'Skip when window edges are unclear.'],
  'Python 3 · NumPy · C++17 · FFmpeg (libx264)',
)
effect(
  'snow-globe',
  'shot',
  ['列车换季与玻璃球', 'The Snow Globe'],
  [
    ['snow-globe', '换季', 'Seasons'],
    ['snow-b', '拉远', 'Pull back'],
  ],
  ['列车开过去，把夏天换成雪景。', 'As the train passes, turn summer into winter.'],
  ['让镜头再慢一点拉远，露出玻璃球。', 'Pull back more slowly to reveal the globe.'],
  ['同一地点的季节转换和尺度反转。', 'Seasonal reveals and shifts in scale.'],
  ['对齐的两季外景、列车、玻璃球与人物。', 'Aligned seasonal plates, a train, a globe and a portrait.'],
  ['视角对不上时先重新配准。', 'Align the views before attempting the transition.'],
  'macOS Metal · Xcode CLI · @napi-rs/canvas',
)
effect(
  'paper-midnight',
  'shot',
  ['纸上午夜', 'Paper Midnight'],
  [
    ['paper-midnight', '切开时间', 'Cut time'],
    ['paper-b', '画面接力', 'Match shapes'],
  ],
  ['把电梯门缝变成一道切口，划开午夜。', 'Let the elevator doors slice through midnight.'],
  ['让下一镜的圆形接住上一镜的动作。', 'Match the circle in the next shot to the previous action.'],
  ['剪纸片头，用形状讲一次反转。', 'Paper-cut titles built around a visual twist.'],
  [
    '纸纹、拟音和分镜程序。换情节要改源码。',
    'Paper textures, foley and the storyboard program. Edit the code for a new plot.',
  ],
  ['换音源时重新选取拟音位置。', 'Retune the foley cues after replacing audio.'],
  'Python 3 · NumPy · @napi-rs/canvas · FFmpeg (libx264) · CJK fonts',
)
effect(
  'split-proof',
  'shot',
  ['并排放映', 'Side by Side'],
  [
    ['split-proof', '三版对照', 'Three cuts'],
    ['split-b', '从原片开始', 'Source reel'],
  ],
  ['把原片、改稿和下一条排在一起，同步放。', 'Play the original, revision and next edit side by side.'],
  ['只标出改过的那一镜。', 'Mark only the shot that changed.'],
  ['对照局部改动或比较不同素材的节奏。', 'Compare revisions or the rhythm of different footage.'],
  ['三条各 209 帧的竖片、字标和原声。', 'Three vertical cuts of 209 frames each, labels and audio.'],
  ['时长不一致时先对齐切点。', 'Align cut points before comparing.'],
  '@napi-rs/canvas',
)
export default items
