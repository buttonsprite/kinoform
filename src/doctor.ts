import { pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright-core'
export async function doctor() {
  const system = (command: string, args: string[]) =>
    spawnSync(command, args, { encoding: 'utf8', timeout: 10000 }).status === 0
  const version = Number(process.versions.node.split('.')[0])
  const deps = {
    node: version >= 24,
    ffprobe: system('ffprobe', ['-version']),
    ffmpeg: system('ffmpeg', ['-version']),
    macCompiler:
      process.platform === 'darwin' && system('xcrun', ['--sdk', 'macosx', '--find', 'clang++']),
  }
  let chrome = '',
    h264 = false,
    aac = false,
    reason = ''
  try {
    const browser = await chromium.launch({
      channel: process.env.CHROME_PATH ? undefined : 'chrome',
      executablePath: process.env.CHROME_PATH,
    })
    try {
      chrome = browser.version()
      const page = await browser.newPage()
      await page.goto(pathToFileURL('package.json').href)
      const result = await page.evaluate(async () => {
        const v = await VideoEncoder.isConfigSupported({
          codec: 'avc1.42001f',
          width: 1280,
          height: 720,
          bitrate: 5000000,
          framerate: 24,
        })
        const a = await AudioEncoder.isConfigSupported({
          codec: 'mp4a.40.2',
          numberOfChannels: 2,
          sampleRate: 48000,
          bitrate: 160000,
        })
        return [!!v.supported, !!a.supported]
      })
      ;[h264, aac] = result
    } finally {
      await browser.close()
    }
  } catch (e) {
    reason = String(e).split('\n')[0]
  }
  const ok = !!(deps.node && deps.ffprobe && chrome && h264)
  return {
    ok,
    ...deps,
    chrome,
    h264,
    aac,
    reason,
    notes: [
      ...(!chrome ? ['请安装 Chrome，或设置 CHROME_PATH 指向可执行文件'] : []),
      ...(!deps.ffprobe || !deps.ffmpeg ? ['请安装包含 ffprobe 的 FFmpeg'] : []),
      ...(!aac ? ['音频导出需要支持 AAC 的 Chrome'] : []),
      ...(!deps.macCompiler
        ? ['可直接使用网页合成。Metal 后端需要 macOS、Metal 及 Xcode 命令行工具']
        : []),
    ],
  }
}
