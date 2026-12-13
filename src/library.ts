import { checkWords } from './variety.ts'
import { createHash, randomUUID } from 'node:crypto'
import {
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import {
  bundleShape,
  direct,
  ids,
  jobShape,
  plan,
  projectShape,
  validateCopy,
  type Bundle,
} from './model.ts'

export const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n'
export const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex')
export const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'))
export type Release = { bundle: Bundle; release: string }
export function writeOnce(file: string, data: string) {
  mkdirSync(dirname(file), { recursive: true })
  if (existsSync(file) && readFileSync(file, 'utf8') === data) return
  // Publish complete files without overwriting a concurrent plan for the same input.
  const tmp = file + '.' + randomUUID()
  writeFileSync(tmp, data, { flag: 'wx' })
  try {
    linkSync(tmp, file)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || readFileSync(file, 'utf8') !== data)
      throw e
  } finally {
    unlinkSync(tmp)
  }
}

// A public build traverses exactly three versioned files per allowlisted project.
// No globbing, local overrides, asset copies or code in imported data.
export function load(root: string, key: string): Release {
  function part(group: string, id: string) {
    ids.parse([id])
    const dir = join(root, group),
      file = join(dir, id + '.json')
    if ([root, dir, file].some((p) => lstatSync(p).isSymbolicLink()))
      throw Error('禁止链接到库外文件')
    if (lstatSync(file).size > (group === 'styles' ? 262144 : 65536)) throw Error('清单过大')
    return read(file)
  }
  const project = projectShape.parse(part('projects', key))
  if (key !== project.id) throw Error('项目版本和文件名不一致')
  const bundle = bundleShape.parse({
    format: 1,
    project,
    recipe: part('recipes', project.recipe),
    style: part('styles', project.style),
  })
  validateCopy(bundle, project.defaults)
  return { bundle, release: hash(bundle) }
}
export function catalog(freeze = false, root = process.cwd()) {
  const path = join(root, 'catalog.lock.json')
  const lock = existsSync(path) ? (read(path) as Record<string, string>) : {}
  const releases = ids
    .parse(read(join(root, 'showcase.json')))
    .map((id) => load(join(root, 'library'), id))
  for (const { bundle } of releases) {
    for (const k of ['project', 'recipe', 'style'] as const) {
      const key = k + '/' + bundle[k].id,
        digest = hash(bundle[k])
      if (key in lock && lock[key] !== digest)
        throw Error('已锁定的内容发生变化，请发布新版本 ' + key)
      if (!(key in lock) && !freeze) throw Error('版本还未登记 ' + key)
      lock[key] = digest
    }
  }
  if (freeze)
    writeFileSync(
      path,
      json(Object.fromEntries(Object.entries(lock).sort(([a], [b]) => a.localeCompare(b, 'en')))),
    )
  return releases
}
export function resolveJob(input: unknown, privateRoot?: string) {
  const job = jobShape.parse(input)
  checkWords(job.look)
  const selected = privateRoot
    ? load(resolve(privateRoot), job.project)
    : catalog().find((r) => r.bundle.project.id === job.project)
  if (!selected) throw Error('项目未登记 ' + job.project)
  const { release } = selected
  const bundle = direct(selected.bundle, job.look)
  if (job.release && job.release !== release) throw Error('输入绑定了另一版项目')
  const rows = plan(bundle, job).map((copy, index) => ({
    id: hash({ release, copy, look: job.look }),
    number: index + 1,
    copy,
  }))
  return { bundle, release, job, rows, run: hash({ release, job }) }
}
