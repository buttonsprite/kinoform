import { createHash } from 'node:crypto'
import { modes } from './direction.ts'
import { preset } from './stage.ts'
import type { Copy } from './model.ts'
import type { Look } from './variety.ts'
import { build } from 'esbuild'
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  rmSync,
  mkdtempSync,
  existsSync,
} from 'node:fs'
import { join } from 'node:path'
import { catalog, type Release, json } from './library.ts'

const escape = (obj: unknown) => JSON.stringify(obj).replaceAll('<', '\\u003c')
async function compile(entry: string, globalName: string) {
  const result = await build({
    entryPoints: [entry],
    platform: 'browser',
    target: 'es2022',
    format: 'iife',
    globalName,
    bundle: true,
    write: false,
    minify: true,
    legalComments: 'inline',
  })
  return result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
}
function photo(projects: Release[]) {
  return projects.some((p) => p.bundle.style.layout === 'news')
    ? '<img hidden id="press-photo" alt="" src="data:image/png;base64,' +
        readFileSync('assets/editor.png').toString('base64') +
        '">'
    : ''
}
export async function pageFactory() {
  const code = await compile('web/studio.ts', 'EditStudio')
  const license = readFileSync('node_modules/zod/LICENSE', 'utf8')
  const template = readFileSync('web/index.html', 'utf8').replace(
    '</head>',
    () => `<!--
Mediabunny 1.66.7, MPL 2.0. Source: https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz
License: https://www.mozilla.org/MPL/2.0/
Zod 4.1.12
${license}
--></head>`,
  )
  return (projects: Release[], initial?: { copy: Copy; look?: Look }) =>
    template.replace(
      '<!-- BOOT -->',
      () =>
        photo(projects) +
        '<script>' +
        code +
        '\nconst init=()=>EditStudio.mount(' +
        escape(projects) +
        (initial ? ',' + escape(initial) : '') +
        ');const photoEl=document.getElementById("press-photo");if(photoEl && !photoEl.naturalWidth)photoEl.onload=init;else init();</script>',
    )
}
export async function nightPage() {
  // No directory glob. Only these three public plates can enter the sample.
  const art = Object.fromEntries(
    ['city', 'studio', 'station'].map((key) => [
      key,
      readFileSync('assets/night/' + key + '.webp').toString('base64'),
    ]),
  )
  const code = await compile('web/night/app.js', 'PixelStudio')
  return readFileSync('web/night/index.html', 'utf8').replace(
    '<!-- BOOT -->',
    () =>
      '<!-- Mediabunny 1.66.7 MPL-2.0 https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz -->' +
      '<script type="application/json" id="plates">' +
      escape(art) +
      '</script><script>' +
      code +
      '</script>',
  )
}
const reels = ['turn', 'approach', 'drive', 'wave']
export async function filmPage(
  kit: Release = catalog().find((p) => p.bundle.project.id === 'punchline@1.1.0')!,
  examples?: { night: string; punchline: string },
  online = false,
) {
  if (kit?.bundle.style.layout !== 'variety') throw Error('请提供带动效库的项目')
  const code = await compile('web/editor.ts', 'FilmStudio')
  let template = readFileSync('web/editor.html', 'utf8')
  if (examples) {
    const art = Object.fromEntries(
      ['pudding', 'clue', 'witness', 'ending'].map((id) => {
        const buf = readFileSync('assets/pudding/' + id + '.jpg')
        const hash = createHash('sha256')
          .update(String(buf.length))
          .update(buf.subarray(0, 65536))
          .update(buf.subarray(-65536))
          .digest('hex')
        return [id, { data: buf.toString('base64'), hash }]
      }),
    )
    const rail = Object.fromEntries(
      reels.map((id) => {
        const buf = readFileSync('assets/rail/' + id + '.mp4')
        const hash = createHash('sha256')
          .update(String(buf.length))
          .update(buf.subarray(0, 65536))
          .update(buf.subarray(-65536))
          .digest('hex')
        const cover = readFileSync('assets/rail/' + id + '.jpg').toString('base64')
        return [
          id,
          {
            ...(online
              ? { integrity: 'sha256-' + createHash('sha256').update(buf).digest('base64') }
              : { data: buf.toString('base64') }),
            hash,
            cover,
          },
        ]
      }),
    )
    template = template.replace(
      '<!-- SAMPLE-DOCS -->',
      () =>
        '<script type="application/json" id="pudding-art">' +
        escape({ ...art, ...rail }) +
        '</script><!-- SAMPLE-DOCS -->',
    )
    template = template
      .replace('<!-- SAMPLE -->', () => readFileSync('web/samples.html', 'utf8'))
      .replace(
        '</head>',
        () => '<style>' + readFileSync('web/samples.css', 'utf8') + '</style></head>',
      )
      .replace(
        '<!-- SAMPLE-DOCS -->',
        () => '<script id="sample-docs" type="application/json">' + escape(examples) + '</script>',
      )
  } else template = template.replace('<!-- SAMPLE -->', '')
  const notices = readFileSync('node_modules/zod/LICENSE', 'utf8')
  return template.replace(
    '<!-- BOOT -->',
    () =>
      '<!-- Mediabunny 1.66.7 MPL-2.0 https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz\nZod 4.1.12\n' +
      notices +
      '--><script>' +
      code +
      '\nconst workspace=FilmStudio.mount(' +
      escape(kit.bundle) +
      ',' +
      escape(kit.release) +
      ')</script>',
  )
}
export async function buildSite() {
  const releases = catalog()
  const [page, night] = await Promise.all([pageFactory(), nightPage()])
  // Build from scratch. Neither stale packages nor files dropped into dist get published.
  const stage = mkdtempSync('.build-')
  try {
    const punchline = page(releases.filter((p) => p.bundle.recipe.kind === 'revision'))
    writeFileSync(join(stage, 'effects.html'), punchline)
    writeFileSync(
      join(stage, 'samples.html'),
      '<!doctype html><html lang="zh"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=./?demo=comedy"><title>谁动了布丁</title><a href="./?demo=comedy">打开样片</a></html>',
    )
    mkdirSync(join(stage, 'styles'))
    for (const name of modes)
      writeFileSync(join(stage, 'styles', name + '.style.json'), json(preset(name)))
    writeFileSync(join(stage, 'night.html'), night)
    const online = process.env.KINOFORM_PAGES === '1'
    if (online) {
      mkdirSync(join(stage, 'rail'))
      for (const name of reels)
        writeFileSync(
          join(stage, 'rail', name + '.mp4'),
          readFileSync('assets/rail/' + name + '.mp4'),
        )
    }
    writeFileSync(
      join(stage, 'index.html'),
      await filmPage(undefined, { night, punchline }, online),
    )
    const entries = releases.map((p) => {
      const id = p.bundle.project.id
      const folder = join(stage, 'p', id)
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, 'index.html'), page([p]))
      writeFileSync(join(folder, 'package.json'), json(p))
      return {
        id,
        name: p.bundle.project.title,
        release: p.release,
        page: 'p/' + id + '/',
        file: 'p/' + id + '/package.json',
      }
    })
    writeFileSync(join(stage, 'catalog.json'), json({ format: 1, projects: entries }))
    writeFileSync(
      join(stage, '_headers'),
      "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; worker-src blob:; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'\n",
    )
    writeFileSync(
      join(stage, '404.html'),
      '<!doctype html><meta charset="utf-8"><title>404</title>找不到这个项目。',
    )
    if (existsSync('dist')) {
      if (!existsSync('dist/catalog.json')) throw Error('dist 已存在且没有方案目录，停止覆盖')
      rmSync('dist', { recursive: true })
    }
    renameSync(stage, 'dist')
    return entries
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

// The adapter has no network dependency. GSAP updates a frame property even on a suppressed seek.
export async function hfProject(dir: string, p: Release, copy: unknown) {
  const w = 1280,
    h = 720,
    { frames, fps } = p.bundle.recipe,
    duration = frames / fps
  const code = await compile('web/draw.ts', 'Scene')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'gsap.min.js'), readFileSync('node_modules/gsap/dist/gsap.min.js'))
  writeFileSync(
    join(dir, 'index.html'),
    `<!doctype html><html lang="zh-CN"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=${w},height=${h}"><title>KinoForm</title>
  <style>body{margin:0}#root{position:relative;width:${w}px;height:${h}px;overflow:hidden}</style>
  <script src="./gsap.min.js"></script></head><body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="${duration}" data-width="${w}" data-height="${h}">
   <canvas class="clip" ${p.bundle.style.layout === 'news' || (p.bundle.recipe.kind === 'revision' && !p.bundle.look?.solo) ? 'data-layout-allow-overflow="true"' : ''} id="art" width="${w}" height="${h}" data-start="0" data-duration="${duration}" data-track-index="0"></canvas>
  </div>
  ${photo([p])}<script>${code}
  const bundle=${escape(p.bundle)}, content=${escape(copy)}, canvas=document.getElementById('art');
  const scene={value:0, get frame(){return this.value},set frame(frame){this.value=frame; Scene.draw(canvas,bundle,content,Math.round(frame))}};
  const init=()=>{scene.frame=0;
  const tl=gsap.timeline({paused:true});
  tl.to(scene,{frame:${frames},duration:${duration},ease:'none'},0);
  window.__timelines=window.__timelines||{};
  window.__timelines["main"]=tl;};
  const asset=document.getElementById("press-photo");
  if(asset && !asset.naturalWidth)asset.onload=init;else init();
  </script></body></html>`,
  )
}
