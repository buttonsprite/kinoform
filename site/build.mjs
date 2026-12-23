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
for (const dir of ['brand', 'styles', 'media', 'downloads'])
  cpSync('site/' + dir, file(dir), { recursive: true })
for (const name of ['site.css', 'app.js', 'studio.js']) copyFileSync('site/' + name, file(name))
if (existsSync(file('rail'))) cpSync(file('rail'), file('studio/rail'), { recursive: true })
const studio = read(file('index.html'))
assert(studio.includes('const workspace=FilmStudio.mount('), 'Workbench entry changed')
write(
  'studio/index.html',
  studio.replace(/<\/body>\s*<\/html>\s*$/, '<script src="../studio.js"></script></body></html>'),
)
write('samples.html', read(file('samples.html')).replaceAll('./?demo=', './studio/?demo='))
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
    const { id, kind, versions, video } = entry
    for (const [clip] of versions) assert(existsSync(file('media/' + clip + '.mp4')), clip)
    assert(existsSync(file('media/' + video + '.jpg')), video)
    entry.preview = 'media/' + video + '.mp4'
    entry.poster = 'media/' + video + '.jpg'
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
