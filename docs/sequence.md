# 让 Agent 把参考手法剪进新片

先把参考片、能入片的素材和成片要求分开。参考片只用于分析。工作台可以逐层改字、调时间、改位置和音量。本地 Agent 可以直接生成剪辑清单，再由 KinoForm 读取真实文件、检查时长和导出。

## 识别素材

```sh
node src/cli.ts film tracks reference.mp4 base.tracks.json
node src/cli.ts film ocr reference.mp4 detail.tracks.json 8
node src/cli.ts film transcribe transcript.json line1.wav line2.wav
```

第一行适用于常规安装。后两行使用 Mac 本机的 Vision 与 Speech，需要 Xcode 命令行工具。语音转写还需 macOS 26 或更新版本及已安装的简体中文本机识别资源。先从一段短片和独立口播 WAV 试起。其他设备可以直接使用已有的轨道 JSON 和 SRT。

- `ocr` 末尾的数字表示每隔几帧观察一次，按每秒 24 帧计。默认约 40 个采样点，单次最多 600 个。短促动作可以先截取研究区间，减小间隔。文字识别会混淆同音字、符号和数字。面部检测只比较相邻画面的几何位置，不判断身份。切镜、遮挡或对应不明确时分段。
- 没有原视频但有一组带时间的截图，可用 `film stills 采样.json 参考.tracks.json`。示例清单为 `{"fps":24,"frames":72,"offset":0,"shots":[36],"samples":[{"file":"a.jpg","at":0},{"file":"b.jpg","at":12},{"file":"c.jpg","at":36}]}`。时间均为帧。shots 是已知切点，不含第一帧。不得编造未知时间。
- `transcribe` 输出各文件的词和起止秒数，供核对和对齐。遇到同音字或产品名，应对照原稿。工作台打开轨道后，确认入点、出点、画面描述和角色，再勾选需要复用的项目。单个观察点不能自动变成持续动作。

## 让动作可以复用

在参考轨道的「动作角色」里选择重点、反应窗或揭晓花字。可以只选其中一种。确认后应用风格。若三个事件属于同一个镜头，时间按镜头长度换算。否则按选定的动作区间换算。每种角色只选一次，优先取同一个包袱。

在新镜头里打开「重点与反应」。根据新画面填写重点位置、选择图片、输入短评。没有对应素材的角色留空。点击「应用组合」，再打开「图层与分段声音」逐一调整位置、入出点、大小和文字。点「记入风格」保存新的动作顺序。导出风格后，确认说明和名字中没有本期隐私信息。

## 从剪辑清单生成工程

把下面的清单保存为 `edit.json`，和一张背景图、一张反应图片及一段至少 2 秒的口播放在一起。示例文件名可以替换。

```json
{
  "format": "kino-cut/1",
  "name": "看清这个动作",
  "clips": [
    {
      "source": "screen.png",
      "out": 72,
      "takes": [{ "file": "voice.wav", "start": 0, "from": 0, "to": 48 }],
      "cues": [{ "from": 1, "to": 45, "text": "注意右边" }],
      "graphics": [
        { "kind": "focus", "role": "focus", "x": 0.72, "y": 0.62, "w": 0.24, "h": 0.12, "from": 4, "to": 65, "motion": "draw", "zoom": true },
        { "kind": "circle", "role": "reaction", "image": "face.png", "x": 0.78, "y": 0.24, "w": 0.2, "from": 19, "to": 72, "motion": "slide" },
        { "kind": "text", "role": "punch", "text": "找到了", "face": "outline", "x": 0.45, "y": 0.3, "w": 0.38, "h": 0.09, "from": 35, "to": 72, "motion": "stamp" }
      ]
    }
  ]
}
```

```sh
node src/cli.ts film assemble edit.json first.film.json
node src/cli.ts film render first.film.json first.mp4
node src/cli.ts film tracks first.film.json first.tracks.json
node src/cli.ts film learn first.film.json first.form.json
node src/cli.ts film portable first.film.json first.html
```

每个片段的 in、out 按原始素材帧计算。声音的 start 是原始声音入点，from 和 to 是当前片段内的入出帧，包含起点、不含终点。多段声音可以重叠，检查混音峰值。cues 是片段内字幕，生成工程时换算到成片时钟。graphics 从下到上排列，x、y 是中心，w、h 是相对画布的宽和高。文字的 h 表示字号占画布高度的比例。支持点阵底色、圆形反应窗、局部放大、描边文字、图片、强调底图和时间线演示等，见[图层定义](../src/graphics.ts)。

第二次把上一步导出的风格 JSON 放到新清单的 style 字段，用 `roles` 代替原先的 graphics。例如 `"roles":{"punch":{"text":"换个说法","x":0.42,"y":0.28,"w":0.4,"h":0.08}}`。时间来自风格，主体、坐标和文字来自新清单。使用 `roles` 需要风格中已有 routine。新项目可以更换画幅。

## 交付

- 工程 JSON 只引用素材文件名，连同原件保存。需要随片段移动的声音应放进 takes。独立口播和 SRT 锁定在成片时间上。
- 直接导入多段音频时按输入顺序铺设。画面不够长时仅延长末尾的普通静态图片。若要指定时间、跳过一句或保留停顿，请用剪辑清单。
- 便携 HTML 内含引用的原始媒体和工作台，可以用 Chrome 离线打开。媒体上限为 96 MiB。**其中包含剪掉的原始片段，只交给有权查看原件的人。** 只想让人看结果时交付 MP4。
