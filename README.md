# KinoForm

**Local-first video editing and reusable styles for humans and AI agents.**

把参考视频和原始素材交给本地 Agent，剪出一条能继续修改的成片，留下一套下次还能用的风格。

[打开工作台](https://buttonsprite.github.io/kinoform/) · [让 Codex 或 Antigravity 剪片](./docs/agent.md) · [下载离线版](https://github.com/buttonsprite/kinoform/releases/latest/download/KinoForm.html) · [试用反馈](https://github.com/buttonsprite/kinoform/issues/new?template=trial.yml) · [English](./docs/en.md) · [MIT](./LICENSE)

![KinoForm 工作台，四种剪法与分镜](./docs/workbench.jpg)

## 从哪里开始

- **想先试一条视频。** 用桌面 Chrome 打开《开反的列车》，试试[实拍推理](https://buttonsprite.github.io/kinoform/?demo=case)和[对称喜剧](https://buttonsprite.github.io/kinoform/?demo=chapter)。点击转场名回看切点。也能直接导入自己的素材。
- **已经有喜欢的参考片。** 在「风格」里点「拆解参考片」，查看主画面、字幕、花字、贴纸、动效、转场和声音。核对需要的部分，保存为自己的风格。
- **想复用一段运动。** 在「镜头」里打开「主体归位」。选择图片和录屏，把大图缩回相册缩略图。给落地时刻加一道跟随目标的闪光。下一期重新选图和落点。[镜头教程](./docs/scenes.md)

- **想换一批素材再剪一次。** 先圈出重点，再给反应，最后落花字。在「图层与分段声音」修改时机，保存这组动作。下一次只带走手法。[分句口播和动作组合](./docs/sequence.md)

## 交给本地 Agent

在源码目录打开 Codex 或 Antigravity，给它参考片和可用素材的位置。例如可以这样说。

> 请用 KinoForm 把我的录屏剪成 30 秒的操作演示。参考片只学节奏和重点标注。保留点击到结果的完整过程。给我 MP4、可编辑工程和下一期能用的风格文件。

KinoForm 提供本地工具和[剪辑 Skill](./.agents/skills/edit-local-film/SKILL.md)。选择片段、判断故事和决定哪些手法值得复用，由你的 Agent 和你一起完成。工作台本身在浏览器内处理文件。使用外部 Agent 时，素材的传输取决于该 Agent 的配置。

### 本机安装

准备 Node.js 24、Chrome 和带 ffprobe 的 FFmpeg。基础剪辑不需要 Mac、云端密钥或生成模型。

```sh
git clone https://github.com/buttonsprite/kinoform.git
cd kinoform
npm ci
npm run doctor
npm run build
```

打开本机的 `dist/index.html`。只下载独立 HTML 也可以用网页工作台。命令行和可选的 Metal 渲染器需要源码。

### 怎样开始剪一条

1. **选择素材。** 导入视频和图片，按顺序上轨。点击镜头调整入出点，按空格预览，方向键逐帧定位。可以分割、复制、移除、移动、锁定、撤销和重做。
2. **先剪结构。** 需要自动选段时选「自动粗剪」。录屏和旅行素材可以按节奏选段，口播可以按原声音量去掉长停顿。自动粗剪应在独立口播、SRT、镜头锁定和定时元素之前执行。
3. **做自己的风格。** 选择画幅、颜色、字体和字幕位置，配置花字、贴纸、强调方式和转场。在镜头里添加独立元素，选择「记住搭配」，再到另一镜头「套用搭配」。时间和位置会按比例复用。给风格起名后保存到浏览器，或导出独立 JSON。
4. **合成并保存。** 在「成片」中填入首尾标题、导入口播与 SRT。点「保存工程」保留 JSON，点「导出 MP4」生成成片。打开旧工程时可一起选中工程和素材，或根据提示重新关联。

原片不会被覆盖。默认保留原声，逐镜可调音量。画幅支持横屏 1280 × 720、竖屏 720 × 1280 和正方形 1080 × 1080，输出 24 fps。导出使用 WebCodecs，需要设备支持 H.264，有声音时还需要 AAC。建议先用 MP4、PNG、JPEG 和 WAV。不要在没有保存时直接刷新页面。

## 从参考片开始

点击「风格 → 拆解参考片 → 查看轨道」。点开字幕、花字、贴纸、动效等条目，可定位到同一时刻查看先后和重叠关系。能在本地 Agent 里完成的判断就交给 Agent，创作者可以随时改动。

已有工程会读取记录的轨道。只有成片时，画面分析给出候选区域和时间，可能漏检或误判。可添加、校对和保存轨道，只提取需要迁移的手法与使用规则。应用后点「保存到我的风格」或「导出风格文件」。[查看拆解方法和格式](./docs/reference.md)

## 命令行

在源码目录使用 [剪辑 Skill](./.agents/skills/edit-local-film/SKILL.md) 或 [命令行指南](./docs/agent.md)。渲染需本机 Chrome 和 ffprobe，透明 MOV 导出需 FFmpeg。使用自定义 Chromium 可设置 `CHROME_PATH`。

```sh
node src/cli.ts film init .local/first.film.json .local/A.mp4 .local/B.mp4
node src/cli.ts film tracks .local/reference.mp4 .local/reference.tracks.json
# 核对轨道并选择要复用的元素，再从轨道提取风格
node src/cli.ts film learn .local/reference.tracks.json .local/theme.style.json
node src/cli.ts film apply .local/first.film.json .local/theme.style.json .local/next.film.json
node src/cli.ts film rough .local/next.film.json 45 .local/edit.film.json
node src/cli.ts film render .local/edit.film.json .local/final.mp4
```

以上是文件位置示例。工程字段和模块分工见 [系统架构](./docs/architecture.md)。

## 示例和组件

从铁路实拍、黑猫照片或像素场景开始。自己的素材和工程保存在本机。

| 样片 | 可以改什么 | 下次如何接着做 |
| --- | --- | --- |
| [开反的列车](https://buttonsprite.github.io/kinoform/?demo=case) · 铁路实拍 | [六个转场](./docs/rail.md)、移动焦点、现场声、机械拟音 | 保留镜头工程或单独导出风格 |
| [谁动了布丁](https://buttonsprite.github.io/kinoform/?demo=comedy) · 横版四镜 | 用同组照片比较综艺、推理、对称喜剧和红黑漫画 | 「保存工程」保留分镜和文字，「导出风格文件」带走剪法 |
| [末班车之后](https://buttonsprite.github.io/kinoform/night.html) · 竖版 8-bit 故事 | 用 / 分镜，调整时间、天气和拟音，替换电脑里的录屏或加入口播。[用本地 Agent 排镜](./docs/agent.md#像素故事) | 「保存项目」下载含所选素材的 .night.json |

[四种剪法和 Agent 用法](./docs/directions.md)包含视觉、动效、声音、剪辑和叙事的规则。综艺元素还可以[独立导出](./docs/punchline.md)。

《开反的列车》和《谁动了布丁》直接在主时间线上编辑。点击「打开工程」可重新载入 JSON。你自己添加的原片需另行保留。

《末班车之后》有独立的像素编辑器。先保存像素项目，再点「加入时间线」即可合成 MP4 并按切点分段。请同时点「保存样片原文件」，重开时一起选中主工程 JSON 和原片。

[告诉我们第一次剪片时卡在哪一步](https://github.com/buttonsprite/kinoform/issues/new?template=trial.yml)。GitHub 反馈公开可见，请勿附原片或工程。

## 扩展项目自己的动效库

```sh
node src/cli.ts fork desk@1.0.0 my-show
export STUDIO_LIBRARY=.local/workspaces/my-show@1.0.0
node src/cli.ts pack my-show@1.0.0
node src/cli.ts render "$STUDIO_LIBRARY/one.json"
unset STUDIO_LIBRARY
```

复制后的项目彼此独立。修改本地目录里的以下文件，再次打包即可看到新版本。

- `projects/` 决定栏目、作者、默认文案、开放字段和引用的版本。删除 `editable` 中的字段就会把它锁在默认值。锁定只限制本工具的输入，页面源码对收件人可见。
- `styles/` 决定配色、版式、划线和揭晓动作。只会加载当前项目指定的风格。
- `recipes/` 决定动作在第几帧发生、总长和文案上限。当前支持短句揭晓和改稿短剧两种结构。新增绘制能力需要在可信代码里扩展 [绘制函数](./web/draw.ts) 和 [数据校验](./src/model.ts)。

`pack` 输出独立网页和 `package.json` 数据包。也可以用下面的命令导入一个数据包。将输出的 `library` 路径设为 `STUDIO_LIBRARY` 后即可运行。导入会检查结构和内容摘要，摘要用于核对完整性，不能证明作者身份。

```sh
node src/cli.ts import dist/p/desk@1.0.0/package.json
```

## 能力范围

从已有工程可以读取精确的剪辑记录。只有压平的视频时，算法给出候选区域和时序，需要核实。KinoForm 不会恢复所有原始图层、字体或被遮挡的画面。长片导出受浏览器内存限制。批量命令针对版本化短片模板。可编程镜头支持运动路径、移动目标和事件绑定，内置主体归位与按角色重排的动作组合。

[产品目标](./docs/product.md) · [系统架构](./docs/architecture.md) · [贡献指南](./CONTRIBUTING.md) · [第三方组件](./THIRD_PARTY_NOTICES.md)

## 分享与验证

用 `npm test` 检查工程模型、本机浏览器导出、命令行和动效库。公开分发前请检查授权，私有素材、客户文件和内部记录放在 `.local/`。网页构建与本地部署检查见 [托管说明](./docs/hosting.md)。
