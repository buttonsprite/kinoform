import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  rmSync,
  readdirSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { styleSpec } from '../src/film.ts'
import items from './catalog.mjs'
import { page } from './pages.mjs'
import { filmPage } from '../src/deliver.ts'

const root = resolve('dist')
const file = (p) => join(root, p)
const read = (p) => readFileSync(p, 'utf8')
const write = (path, data) => writeFileSync(file(path), data)
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const folder = (p) => mkdirSync(file(p), { recursive: true })
const assert = (ok, msg) => {
  if (!ok) throw Error(msg)
}
const temp = mkdtempSync(join(tmpdir(), 'kinoform-catalog-'))
const run = (cmd, args, cwd = temp) => execFileSync(cmd, args, { cwd })
const zip = 'downloads/KinoForm-0.8.2.zip'
assert(
  existsSync(file('catalog.json')) && !existsSync(file('studio/index.html')),
  'Build the workbench first',
)
folder('studio')
folder('registry')
for (const dir of ['brand', 'styles', 'downloads'])
  cpSync('site/' + dir, file(dir), { recursive: true })
for (const name of ['site.css', 'app.js']) copyFileSync('site/' + name, file(name))

// Publish only the trailer, hero and comparison assets for Waves & Snow.
// A new file in the local media library must never put a sample back online.
folder('media')
const waveAssets = [
  'trailer.mp4', 'trailer.jpg', 'matchcut.mp4', 'matchcut-small.mp4', 'matchcut.jpg',
  'edits.mp4', 'take-ballet.jpg',
  ...Array.from({ length: 6 }, (_, i) => 'reel-' + (i + 1) + '.jpg'),
]
// The portrait reel and the comparison timeline use additional stills on some builds.
const optionalWaveAssets = [
  'matchcut-portrait.mp4', 'ballet-wave.svg', 'sport-wave.svg', 'replacement-3.jpg',
  ...['ballet', 'travel'].flatMap((track) => [1, 2, 3].map((i) => track + '-' + i + '.jpg')),
]
for (const name of optionalWaveAssets) {
  if (existsSync('site/media/' + name)) waveAssets.push(name)
}
for (const name of waveAssets) copyFileSync('site/media/' + name, file('media/' + name))

// Keep the standalone editor unchanged. Pages starts with the user's own footage.
rmSync(file('rail'), { recursive: true, force: true })
write('studio/index.html', await filmPage())
const redirect = (target) =>
  '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=' +
  target + '"><title>KinoForm</title><a href="' + target + '">KinoForm</a>'
for (const old of ['samples.html', 'night.html']) write(old, redirect('./showcase/'))
write('effects.html', redirect('./effects/'))
write(
  '_headers',
  read(file('_headers')).replace('/*', '/studio/*') +
    '\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n',
)
const agent = { file: zip, sha256: sha(file(zip)), version: '0.8.2' }
try {
  run('unzip', ['-q', file(zip), 'kinoform.tgz', 'SHA256'])
  assert(sha(join(temp, 'kinoform.tgz')) === read(join(temp, 'SHA256')).trim(), 'Kit checksum mismatch')
  run('tar', ['-xzf', 'kinoform.tgz', 'package/library/techniques', 'package/package.json'])
  assert(
    JSON.parse(read(join(temp, 'package/package.json'))).version === agent.version,
    'Version mismatch',
  )
  const base = join(temp, 'package/library/techniques')
  const approved = JSON.parse(read(join(base, 'installed.json')))
  for (const entry of items) {
    const { id, kind } = entry
    entry.page = 'effects/' + id + '/'
    if (kind === 'style') {
      entry.resource = 'styles/' + id + '.style.json'
      const data = styleSpec.parse(JSON.parse(read(file(entry.resource))))
      entry.version = '1.0.0'
      entry.format = data.format
      entry.styleName = data.name
    } else {
      const source = join(base, id)
      const spec = JSON.parse(read(join(source, 'technique.json')))
      assert(approved[id] && spec.id === id, id)
      entry.version = spec.version
      entry.resource = 'registry/' + id + '.zip'
      entry.techniqueHash = approved[id]
      entry.spec = 'registry/' + id + '.json'
      write(entry.spec, JSON.stringify(spec, null, 2))
      run(
        'zip',
        [
          '-q',
          '-X',
          file(entry.resource),
          ...[...new Set(['technique.json', spec.entry, ...(spec.sources ?? []), 'README.md'])]
            .filter((name) => existsSync(join(source, name)))
            .map((name) => id + '/' + name),
        ],
        base,
      )
    }
    entry.sha256 = sha(file(entry.resource))
  }
} finally {
  rmSync(temp, { recursive: true, force: true })
}
assert(new Set(items.map((x) => x.id)).size === items.length, 'Duplicate effect')
write('registry/catalog.json', JSON.stringify({ format: 1, agent, items }, null, 2))
// A cached homepage must never pair the old controls with a new player.
const versioned = [
  'site.css',
  'app.js',
  'media/matchcut.mp4',
  'media/matchcut-portrait.mp4',
  'media/edits.mp4',
  'media/matchcut.jpg',
  'media/take-ballet.jpg',
].map((name) => [name, name + '?v=' + sha(file(name)).slice(0, 10)])
for (const path of ['', 'effects/', 'showcase/', 'start/', ...items.map((x) => x.page)]) {
  folder(path)
  let html = page(path, items, agent)
  for (const [name, url] of versioned) html = html.replaceAll('="' + name + '"', '="' + url + '"')
  write(path + 'index.html', html)
}
console.log(
  'KinoForm · ' + items.length + ' effects · ' + readdirSync(file('media')).length + ' media files',
)
