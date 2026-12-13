import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  mkdtempSync,
  cpSync,
  writeFileSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs'
import { catalog, read, resolveJob, load, hash, writeOnce } from '../src/library.ts'
import { plan, jobShape, bundleShape } from '../src/model.ts'
const project = 'desk@1.0.0'
const desk = resolveJob(read('examples/one.json'))
const press = resolveJob(read('examples/press.json'))

test('两个项目的台词与节奏相同，实际组件和结果不同', () => {
  assert.deepEqual(desk.bundle.recipe, press.bundle.recipe)
  assert.deepEqual(desk.rows[0].copy, press.rows[0].copy)
  assert.notEqual(desk.rows[0].id, press.rows[0].id)
  assert(desk.bundle.style.layout === 'notebook' && press.bundle.style.layout === 'news')
  assert.notDeepEqual(desk.bundle.style.components, press.bundle.style.components)
})
test('组合数、稳定 ID 和上限', () => {
  for (const [name, n] of [
    ['one', 1],
    ['ten', 10],
    ['hundred', 100],
  ] as const) {
    const x = resolveJob(read('examples/' + name + '.json'))
    assert.equal(x.rows.length, n)
    assert.equal(new Set(x.rows.map((r) => r.id)).size, n)
    assert.deepEqual(x, resolveJob(x.job))
  }
  const options = Array.from({ length: 11 }, (_, i) => String(i))
  assert.throws(
    () => resolveJob({ project, vary: { guess: options, answer: options } }),
    /最多 100/,
  )
})
test('拒绝重复、未知字段、超长文本和越界版本', () => {
  for (const job of [
    { project, customer: 'a', vary: { guess: ['A', 'A'] } },
    { project, set: { topic: ' ' } },
    { project, set: { secret: 'x' } },
    { project, set: { topic: 'x'.repeat(11) } },
    { project, release: '1'.repeat(64) },
    { project: '../a@1.0.0' },
    { project, set: { guess: '甲' }, vary: { guess: ['乙'] } },
  ])
    assert.throws(() => resolveJob(job))
  assert.throws(() => bundleShape.parse({ ...desk.bundle, private: 'no' }))
  assert.throws(() => bundleShape.parse({ ...desk.bundle, style: press.bundle.style }))
})
test('锁定字段在命令行也不能覆盖', () => {
  const b = structuredClone(desk.bundle)
  b.project.editable = ['topic']
  assert.throws(() => plan(b, jobShape.parse({ project, set: { guess: '换掉' } })), /锁定/)
  assert.throws(() => plan(b, jobShape.parse({ project, vary: { answer: ['换掉'] } })), /固定项/)
})
test('版本冲突、私有覆盖、链接及单项目隔离', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'edits-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const path of ['showcase.json', 'library', 'catalog.lock.json'])
    cpSync(path, join(root, path), { recursive: true })
  const base = join(root, 'library')
  const style = join(base, 'styles', project + '.json')
  writeFileSync(style, readFileSync(style, 'utf8').replace('ff573f', 'dd5577'))
  assert.notEqual(load(base, project).release, desk.release)
  assert.equal(load(base, press.job.project).release, press.release)
  assert.throws(() => catalog(true, root), /已锁定/)
  unlinkSync(style)
  symlinkSync(join(process.cwd(), 'library/styles', project + '.json'), style)
  assert.throws(() => load(base, project), /链接/)
  assert.equal(hash(desk.bundle), desk.release)
})
test('不可变文件允许重跑，不覆盖不同内容', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'frozen-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const f = join(dir, 'row')
  writeOnce(f, 'A')
  writeOnce(f, 'A')
  assert.throws(() => writeOnce(f, 'B'))
  assert.equal(readFileSync(f, 'utf8'), 'A')
})

test('接个梗保留原始 ID、5 类可选元素、16 组剪法和 59 个索引', () => {
  const b = resolveJob(read('examples/punchline.json')).bundle
  assert.equal(b.style.layout, 'variety')
  if (b.style.layout !== 'variety') return
  const { assets, techniques, observations } = b.style
  assert.deepEqual(
    Object.fromEntries(
      ['字幕', '花字', '贴纸', '特效', '转场'].map((k) => [
        k,
        assets.filter((a) => a.type === k).length,
      ]),
    ),
    { 字幕: 5, 花字: 9, 贴纸: 12, 特效: 12, 转场: 7 },
  )
  assert.equal(techniques.length, 16)
  assert.equal(observations.length, 59)
  assert.equal(new Set(techniques.flatMap((x) => x.references)).size, 59)
  assert(!b.style.portraits)
  const ids = new Set(assets.map((a) => a.id))
  assert.equal(ids.size, 45)
  for (const row of techniques) {
    for (const layer of Object.values(row.layers)) assert(layer === null || ids.has(layer))
  }
})
test('试播和组合会进入执行工程，单项按实际时长出片', () => {
  const clip = resolveJob(read('examples/solo.json'))
  assert.equal(clip.bundle.look?.solo, 'title.swap')
  assert.equal(clip.bundle.recipe.frames, 60)
  const combo = resolveJob(read('examples/reaction.json'))
  assert.equal(combo.bundle.look?.layers?.cut, 'cut.tear')
  const other = resolveJob({ ...combo.job, look: { ...combo.job.look, layers: { cut: null } } })
  assert.notEqual(other.rows[0].id, combo.rows[0].id)
  assert.equal(combo.release, clip.release)
  assert.equal(other.bundle.recipe.frames, 120)
})
test('不能跨风格引用组件，不能改错轨道或混用单项与组合', () => {
  const select = (look: object) => resolveJob({ project: 'punchline@1.0.0', look })
  assert.throws(() => resolveJob({ project, look: { solo: 'title.hit' } }))
  for (const invalid of [
    { layers: { cut: 'title.hit' } },
    { technique: '不存在' },
    { solo: '无效' },
    { solo: 'sticker.hmm', text: '不可改' },
    { solo: 'title.hit', text: '错误的超长样例字段' },
    { solo: 'title.hit', layers: {} },
    { alt: '123' },
  ])
    assert.throws(() => select(invalid))
})
