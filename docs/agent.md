# 用本地 Agent 剪片

在项目根目录打开 Codex 或 Antigravity。用 Node.js 24，执行 `npm ci` 安装依赖。本地渲染需要 Chrome 和 ffprobe，透明动效导出还要 FFmpeg。自定义 Chromium 可设置 `CHROME_PATH`。项目附带 [剪辑 Skill](../.agents/skills/edit-local-film/SKILL.md)，未自动加载时可以直接让 Agent 阅读该文件。

> 从我指定的录屏里剪出一条 45 秒的产品操作演示。参考片只学颜色和剪辑节奏。保留点击和结果之间的连续动作，字幕别挡住控件。交给我成片、工程和以后能用的风格文件。

## 编排由本地 Agent 负责

先读[产品目标](./product.md)。按需求判断如何选取片段、分配时长、安排镜头和使用风格。KinoForm 提供证据、可写的工程和确定的执行动作。用户只需给出创作目标和素材，不需要预先列分镜。

## 选择一套剪法

剪辑运动画面时，先核对[跨镜转场和焦点路径](./rail.md)。通过 `film tracks` 复核实际切点和拟音时长。

参考[四种剪法](./directions.md)。用 `film preset` 保存规则，`film apply` 默认保留原有镜头顺序和时间。确认四个叙事角色并且素材允许重排时，才在输出路径后加 `--stage`。更换素材后请根据实际画面重新写花字和确定焦点。

## 第一次运行

用 `npm run doctor` 检查 Node、Chrome、ffprobe、FFmpeg 和浏览器编码支持。直接运行 `npm run build` 可得到离线工作台。请把每条影片的素材和工程放在独立目录中。

有独立图片和屏幕录制时，可以[做主体归位镜头](./scenes.md)。`film scene` 接受自动查找或明确的目标关键帧。`film anchors` 输出逐帧位置。`film prepare` 支持可选的 Metal 底片。不要从任意参考包执行脚本。

## 先确定素材和风格

下面以素材在 `.local/ep1/` 为例，命令都从源码根目录运行。文件名使用实际素材名。每个输出选择一个新路径，避免改坏旧工程。只要预览分析结果时，用 `index` 即可。

```sh
node src/cli.ts film index .local/ep1/录屏.mp4
node src/cli.ts film init .local/ep1/原片.film.json .local/ep1/录屏.mp4 .local/ep1/同场补拍.mp4
node src/cli.ts film tracks .local/参考片.mp4 .local/ep1/参考.tracks.json
# 核实事件，标记可复用的组件与规则
node src/cli.ts film learn .local/ep1/参考.tracks.json .local/ep1/解说.style.json
node src/cli.ts film apply .local/ep1/原片.film.json .local/ep1/解说.style.json .local/ep1/排版.film.json
```

`init` 按输入顺序创建镜头。可混用视频、图片和一条独立音频。图片默认四秒，调整出点可延长。若计划自动粗剪，先导入画面，在确定镜头后再补独立口播或 SRT。

参照[拆轨约定](./reference.md)处理并行动作与替换条件。`learn` 可以直接读旧工程，取出它的风格、镜头时长和记住的动效搭配。未记住搭配时取第一段含单独动效的镜头。输入成片时只能做估计，检查报告中的 `cuts`、`sampleCount`、`accent` 和 `band`。未识别位置时不要把默认位置当成测量值。不要自动引用参考片原画。

## 粗剪和精剪

按目的选择一种粗剪，或直接编辑 JSON。下面两条粗剪命令是独立方案。

```sh
node src/cli.ts film rough .local/ep1/排版.film.json 45 .local/ep1/画面粗剪.film.json
node src/cli.ts film speech .local/ep1/排版.film.json .local/ep1/口播粗剪.film.json
node src/cli.ts film srt .local/ep1/画面粗剪.film.json .local/ep1/字幕.srt .local/ep1/定稿.film.json
node src/cli.ts film check .local/ep1/定稿.film.json
node src/cli.ts film render .local/ep1/定稿.film.json .local/ep1/成片.mp4
```

`rough`、`speech` 和 `render` 默认在工程文件的同级目录找原件。素材在别处时，末尾再传入素材目录。不同源文件须用不同文件名。CLI 返回 JSON，导出结果含帧数、时长、尺寸与音频编码。校验失败时，不应把草稿当成交付。

`rough` 按各段原时长分配预算，分窗寻找细节多、有变化的画面。它可能切断说话，不能判断卖点或笑点。检查入出点附近的原话、手势和结果。用原声剪讲话时优先考虑 `speech`。它按安静段选取，不做语义删句。全片静音时保留画面。

## Agent 修改工程时要知道的字段

| 字段 | 语义 |
| --- | --- |
| `sources`、`kit` | 素材信息、指纹与元素库版本，从工具生成的清单继承。不要伪造时长或文件指纹 |
| `clips[].id/source/in/out` | 唯一镜头 ID、源文件名、源片入帧和出帧。按数组顺序拼接，包含入帧，不含出帧。每秒 24 帧 |
| `gain/locked` | 原声增益 0 到 1。编辑已有工程时核对锁定镜头原件、顺序、时间和改动范围 |
| `caption/highlight` | 本镜头对白与开头的强调词。无强调词就留空，避免无关贴纸 |
| `transition` | 进入本段的转场。省略跟随风格，明确填 null 表示硬切 |
| `layers[]` | 独立动效。填写 asset、from、to，可选 text、alt、x、y 和 scale。时间相对镜头，坐标是 0 到 1 的中心位置 |
| `opening/closing` | 片头和片尾叠字，不延长影片 |
| `voice/subtitles` | 独立口播从成片起点开始。字幕为成片绝对帧，优先于本段对白 |
| `style.notes/pattern/rhythm` | 供 Agent 理解的文字偏好、可套用的动效组合、粗剪节奏。风格说明不会自行转换成代码 |

例如在某个至少 36 帧的镜头上，给结果位置圈一笔。

```json
{"asset":"fx.ring","from":12,"to":36,"x":0.65,"y":0.4,"scale":0.55}
```

先用 `node src/cli.ts style punchline@1.1.0 圈` 检索元素。新的动效实现仍需可信代码。具体协议见 [工程格式](../src/film.ts) 与 [系统架构](./architecture.md)。

## 使用项目自己的元素库

```sh
node src/cli.ts fork punchline@1.1.0 my-show
export STUDIO_LIBRARY=.local/workspaces/my-show@1.0.0
export STUDIO_PROJECT=my-show@1.0.0
node src/cli.ts film studio my-show@1.0.0 .local/my-show.html
unset STUDIO_LIBRARY STUDIO_PROJECT
```

在上述两个环境变量生效时新建工程，就会绑定该私有项目。渲染时保持库目录可用。交给其他人时确认 HTML 内嵌的角色和默认值可以提供给对方。制作固定模板、单个透明组件和批量短片见 [接个梗](./punchline.md)。

## 分段编排与便携交付

见[分段声音、文字和人脸区域识别、动作角色与便携工作台](./sequence.md)。这些功能可以单独使用。导入旧工程时，原有声音和图层继续按旧的时间基准工作。

## 像素故事

[《末班车之后》](https://buttonsprite.github.io/kinoform/night.html)通过本地规则把文字排进楼外、工作室和站台三个已有场景。用 `/` 分隔镜头，用「」指定屏幕上的短句。每次输出一个新目录，里面有 `成片.mp4` 和可以重新编辑的 `项目.night.json`。

```sh
npm run build
npm run night -- '22:10，下雪。楼外：只亮着一扇窗 / 工作室：消息「明天见」 / 站台：等到了第一场雪。' .local/first
npm run night -- .local/first/项目.night.json .local/second - .local/demo.mp4
```

最后一条命令用自己的录屏替换画面。输出目录之后依次传口播和截图或录屏路径，`-` 表示跳过这一项。已有项目会保留未替换的素材。想复用画面风格又不带走原片时，先在页面上移除旧素材并重新保存，或从新故事开始。

每集 1 到 9 镜，每镜 1 到 15 秒。录屏只取前 15 秒画面，静音嵌入工作室的电脑。单个导入素材不超过 24 MB。竖版输出为 1080 × 1920、24 fps。检查每个切点的对白、屏幕文字和口播长度。含原件的项目只交给能查看这些原件的人。
