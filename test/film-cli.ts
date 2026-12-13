import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { filmCLI } from '../src/film-cli.ts'
import { filmSpec, durationFrames, applyPattern } from '../src/film.ts'
const root = mkdtempSync(join(tmpdir(), 'studio-cli-'))
const path = (name: string) => join(root, name)
const load = (name: string) => filmSpec.parse(JSON.parse(readFileSync(path(name), 'utf8')))
try {
  const source = path('video.mp4')
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-nostdin',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=320x180:rate=24:duration=4',
    '-f',
    'lavfi',
    '-i',
    'anoisesrc=color=pink:duration=4:sample_rate=48000:amplitude=0.3',
    '-af',
    "volume=0:enable='between(t,1,3)'",
    '-c:v',
    'libx264',
    '-c:a',
    'aac',
    source,
  ])
  await filmCLI(['init', path('p.json'), source])
  await filmCLI(['speech', path('p.json'), path('s.json')])
  const edit = load('s.json')
  assert.equal(edit.clips.length, 2)
  assert(durationFrames(edit) < 65 && durationFrames(edit) > 50)
  await filmCLI(['tracks', source, path('raw.tracks.json')])
  await filmCLI(['tracks', path('s.json'), path('cut.tracks.json')])
  await filmCLI(['learn', path('cut.tracks.json'), path('from-tracks.style.json')])
  assert.equal(JSON.parse(readFileSync(path('raw.tracks.json'), 'utf8')).format, 'edit-tracks/1')
  assert.equal(JSON.parse(readFileSync(path('from-tracks.style.json'), 'utf8')).rhythm.length, 2)
  await filmCLI(['learn', path('s.json'), path('style.json')])
  await filmCLI(['apply', path('p.json'), path('style.json'), path('new.json')])
  await filmCLI(['rough', path('new.json'), '2', path('rough.json')])
  assert.equal(durationFrames(load('rough.json')), 48)
  const stats = (await filmCLI(['render', path('s.json'), path('out.mp4')])) as {
    audio: string
    frames: number
  }
  assert.equal(stats.audio, 'aac')
  assert.equal(stats.frames, durationFrames(edit))
  // A fresh project receives only a learned style. The reference is not one of its inputs.
  const ref = load('p.json')
  ref.clips[0].layers.push({ asset: 'fx.ring', from: 24, to: 60, x: 0.42, y: 0.55, scale: 0.5 })
  ref.clips[0].layers.push({ asset: 'fx.glint', from: 48, to: 72, x: 0.5, y: 0.38, scale: 0.45 })
  ref.clips[0].caption = '上期台词'
  const write = (file: string, obj: unknown) => writeFileSync(path(file), JSON.stringify(obj))
  write('ref.json', ref)
  await filmCLI(['tracks', path('ref.json'), path('ref.tracks.json')])
  const study = JSON.parse(readFileSync(path('ref.tracks.json'), 'utf8'))
  for (const e of study.events) if (e.asset) e.use = true
  write('confirmed.json', study)
  await filmCLI(['learn', path('confirmed.json'), path('next.style.json')])
  assert(!readFileSync(path('next.style.json'), 'utf8').includes('上期台词'))
  const next = path('next.mp4')
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=teal:s=360x640:r=24:d=2',
    '-c:v',
    'libx264',
    next,
  ])
  await filmCLI(['init', path('next.json'), next])
  await filmCLI(['apply', path('next.json'), path('next.style.json'), path('new-cut.json')])
  const episode = load('new-cut.json')
  applyPattern(episode.clips[0], episode.style)
  assert.deepEqual(
    episode.clips[0].layers.map((e) => [e.from, e.to]),
    [
      [0, 36],
      [24, 48],
    ],
  )
  assert.deepEqual(
    episode.sources.map((s) => s.file),
    ['next.mp4'],
  )
  write('done.json', episode)
  const stats2 = (await filmCLI(['render', path('done.json'), path('done.mp4')])) as {
    frames: number
  }
  assert.equal(stats2.frames, 48)
  console.log('参考拆轨、跨素材复用、独立成片通过')
  console.log('命令行去停顿、学习工程、换风格、选段与导出通过')
} finally {
  rmSync(root, { recursive: true, force: true })
}
