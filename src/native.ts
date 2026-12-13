import { execFileSync, spawn } from 'node:child_process'
import {
  createReadStream,
  existsSync,
  linkSync,
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pipeline } from 'node:stream/promises'
import { anchors, signature, sceneSpec, type Scene } from './scene.ts'
import { type Source, type Film, filmSpec, sourceSpec, FPS, unbake } from './film.ts'
import { hash, read, writeOnce, json } from './library.ts'

async function digest(file: string) {
  const sum = createHash('sha256')
  for await (const piece of createReadStream(file)) sum.update(piece)
  return sum.digest('hex')
}
const host = resolve('native/compose.mm'),
  shader = resolve('native/compose.metal')
function compile(dir: string) {
  if (process.platform !== 'darwin') throw Error('Metal 需要 Mac，可直接用 film render 作网页合成')
  const sdk = execFileSync('xcrun', ['--sdk', 'macosx', '--show-sdk-path'], {
    encoding: 'utf8',
  }).trim()
  const app = join(dir, 'compose')
  execFileSync(
    'xcrun',
    [
      '--sdk',
      'macosx',
      'clang++',
      '-O2',
      '-isysroot',
      sdk,
      '-std=c++17',
      '-fobjc-arc',
      '-framework',
      'Foundation',
      '-framework',
      'Metal',
      host,
      '-o',
      app,
    ],
    { env: { ...process.env, SDKROOT: sdk } },
  )
  return app
}
async function stream(commands: string[][]) {
  const procs = commands.map(([exe, ...args], i) =>
    spawn(exe, args, {
      stdio: [i ? 'pipe' : 'ignore', i === commands.length - 1 ? 'ignore' : 'pipe', 'pipe'],
    }),
  )
  const logs = procs.map(() => '')
  const status = procs.map(
    (child, i) =>
      new Promise<void>((ok, err) => {
        child.stderr!.on('data', (s) => (logs[i] = (logs[i] + s).slice(-1000)))
        child.on('error', err)
        child.on('close', (code) =>
          code === 0 ? ok() : err(Error(commands[i][0] + ' ' + logs[i])),
        )
      }),
  )
  try {
    await Promise.all([
      ...status,
      ...procs.slice(1).map((p, i) => pipeline(procs[i].stdout!, p.stdin!)),
    ])
  } catch (e) {
    for (const p of procs) p.kill()
    await Promise.allSettled(status)
    throw Error(logs.join(' ') + ' ' + String(e))
  }
}

async function generate(
  app: string,
  dir: string,
  root: string,
  scene: Scene,
  bg: Source,
  im: Source,
  dest: string,
) {
  const image = join(dir, 'subject.rgba'),
    data = join(dir, 'motion.json')
  const { width, height } = bg
  if (
    width % 2 ||
    height % 2 ||
    [width, height, im.width, im.height].some((v) => v > 8192 || v < 1)
  )
    throw Error('请用偶数宽高且不超过 8192 的底图，或使用网页渲染')
  const args = ['-v', 'error', '-nostdin', '-y', '-protocol_whitelist', 'file,pipe']
  execFileSync('ffmpeg', [
    ...args,
    '-i',
    join(root, im.file),
    '-frames:v',
    '1',
    '-pix_fmt',
    'rgba',
    '-f',
    'rawvideo',
    image,
  ])
  const frames = anchors(scene).frames.map(({ subject: p, alpha }) => [
    p.x,
    p.y,
    p.width,
    p.angle,
    alpha,
    scene.form.corner,
    ['plain', 'gloss', 'paper'].indexOf(scene.form.finish),
  ])
  writeFileSync(data, json({ width, height, iw: im.width, ih: im.height, frames }))
  const start = String(scene.start / FPS),
    duration = String(scene.frames / FPS)
  const input = join(root, bg.file)
  const audio = bg.audio
    ? [
        '-ss',
        start,
        '-i',
        input,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-c:a',
        'aac',
        '-ar',
        '48000',
        '-af',
        'apad',
      ]
    : ['-an']
  const reader = bg.kind === 'image' ? ['-loop', '1', '-framerate', String(FPS)] : ['-ss', start]
  await stream([
    [
      'ffmpeg',
      ...args,
      ...reader,
      '-i',
      input,
      '-vf',
      'fps=24,tpad=stop_mode=clone:stop_duration=1',
      '-frames:v',
      String(scene.frames),
      '-an',
      '-pix_fmt',
      'rgba',
      '-f',
      'rawvideo',
      'pipe:1',
    ],
    [app, shader, data, image],
    [
      'ffmpeg',
      ...args,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      width + 'x' + height,
      '-r',
      String(FPS),
      '-i',
      'pipe:0',
      ...audio,
      '-t',
      duration,
      '-c:v',
      'libx264',
      '-crf',
      '11',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      dest,
    ],
  ])
}
export async function prepare(
  input: Film,
  dir: string,
  engine: 'metal' | 'canvas',
  inspect: (paths: string[]) => Promise<Source[]>,
) {
  const film = structuredClone(input),
    root = resolve(dir)
  const old = new Set<string>(),
    stats: { file: string; reused: boolean }[] = []
  const tmp = mkdtempSync(join(tmpdir(), 'kinoform-'))
  let app = ''
  try {
    const scenes = film.clips.filter((c) => c.scene)
    if (!scenes.length) throw Error('工程没有可编程镜头')
    for (const c of scenes) {
      if (c.scene?.plate) {
        old.add(c.source)
        unbake(c)
      }
      if (engine === 'canvas') continue
      if (c.locked) throw Error('请先解锁镜头')
      const s = c.scene!,
        bg = film.sources.find((v) => v.file === c.source)!,
        img = film.sources.find((v) => v.file === s.image)!
      const paths = [join(root, bg.file), join(root, img.file)]
      const actual = await inspect(paths)
      for (const [i, v] of [bg, img].entries())
        if (hash(v) !== hash(sourceSpec.parse(actual[i]))) throw Error('原始素材已改变 ' + v.file)
      const key = hash([
        s,
        FPS,
        await Promise.all(
          [...paths, host, shader, resolve('src/scene.ts'), resolve('src/native.ts')].map(digest),
        ),
      ])
      const name = 'kf-' + key + '.mp4',
        file = join(root, name),
        receipt = file + '.json'
      const reused = existsSync(file)
      if (reused) {
        if (
          !existsSync(receipt) ||
          (read(receipt) as { sha256: string }).sha256 !== (await digest(file))
        )
          throw Error('底片校验失败，请移走受损文件和同名记录 ' + name)
      } else {
        app ||= compile(tmp)
        const temp = join(root, '.' + crypto.randomUUID() + '.mp4')
        try {
          await generate(app, tmp, root, s, bg, img, temp)
          const [probe] = await inspect([temp])
          if (probe.frames !== s.frames || probe.audio !== bg.audio)
            throw Error('底片时长或声音不符')
          linkSync(temp, file)
          writeOnce(receipt, json({ key, sha256: await digest(file) }))
        } finally {
          rmSync(temp, { force: true })
        }
      }
      const [plate] = await inspect([file])
      if (!film.sources.some((v) => v.file === name)) film.sources.push(plate)
      c.in -= s.start
      c.out -= s.start
      const compiled = sceneSpec.parse({
        ...s,
        start: 0,
        plate: { background: bg.file, offset: s.start, signature: '' },
      })
      compiled.plate!.signature = signature(compiled)
      c.source = name
      c.scene = compiled
      stats.push({ file: name, reused })
    }
    film.sources = film.sources.filter(
      (s) =>
        !old.has(s.file) ||
        film.clips.some((c) => c.source === s.file || c.scene?.plate?.background === s.file),
    )
    return { film: filmSpec.parse(film), stats }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}
