import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { newFilm, filmSpec, styleSpec } from '../src/film.ts'

const root = resolve('dist')
function path(key) {
  const p = resolve(root, key)
  assert.ok(p === root || p.startsWith(root + '/'), key)
  assert.ok(existsSync(p), key)
  if (statSync(p).isDirectory()) return resolve(p, 'index.html')
  return p
}
function load(key) {
  return readFileSync(path(key), 'utf8')
}
function verifyFile(key, hash) {
  const bytes = readFileSync(path(key))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, key)
}
const { items, agent } = JSON.parse(load('registry/catalog.json'))
assert.equal(items.length, 14)
verifyFile(agent.file, agent.sha256)
for (const e of items) {
  verifyFile(e.resource, e.sha256)
  assert.ok(load(e.page).includes(e.name[0]))
  for (const [id] of e.versions) path('media/' + id + '.mp4')
  if (e.kind === 'style') {
    const style = styleSpec.parse(JSON.parse(load(e.resource)))
    for (const file of ['a.mp4', 'another.mp4']) {
      const media = [
        {
          file,
          frames: 240,
          width: 1080,
          height: 1920,
          kind: 'video',
          audio: true,
          fingerprint: '1'.repeat(64),
        },
      ]
      const film = filmSpec.parse(newFilm(media, style))
      assert.equal(film.clips[0].source, file)
      assert.equal(film.style.name, style.name)
    }
  } else {
    assert.equal(JSON.parse(load(e.spec)).version, e.version)
  }
}
const homepage = load('')
assert.equal(homepage.match(/src="media\/reel-\d.jpg"/g)?.length, 6)
assert.equal(homepage.match(/<small>0[123]<\/small>/g)?.length, 3)
for (const clip of ['matchcut.mp4', 'matchcut-portrait.mp4', 'edits.mp4']) {
  assert.ok(homepage.includes('media/' + clip))
  assert.ok(statSync(path('media/' + clip)).size > 0)
}
assert.ok(load('app.js').includes('media/matchcut-small.mp4'))
assert.ok(statSync(path('media/matchcut-small.mp4')).size > 0)
assert.equal(homepage.match(/class="tracks"/g)?.length, 1)
for (const link of ['', 'effects/', 'start/', 'showcase/', ...items.map((e) => e.page)]) {
  const html = load(link)
  const base = new URL(html.match(/<base href="([^"]+)"/)[1], 'https://example.org/kinoform/' + link)
  assert.equal(base.pathname, '/kinoform/')
  for (const [, target] of html.matchAll(/(?:href|src|poster)="([^"]+)"/g)) {
    if (target.startsWith('https:') || target.startsWith('../')) continue
    const ref = new URL(target, base)
    assert.ok(ref.pathname.startsWith('/kinoform/'))
    assert.ok(existsSync(path(ref.pathname.slice(10))), target)
  }
}
for (const key of [
  'effects.html',
  'night.html',
  'samples.html',
  'p/punchline@1.1.0/',
  'catalog.json',
  'studio/',
])
  assert.ok(load(key).length)
console.log(
  'Validated 18 pages, 6 portable styles, 8 technique packages, agent archive and legacy routes.',
)
