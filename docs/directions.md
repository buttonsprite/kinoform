# 同一组素材，四种剪法

要看运动镜头和六种跨镜转场，先试[铁路实拍](./rail.md)。

[打开《谁动了布丁》](https://buttonsprite.github.io/kinoform/?demo=comedy)。在「风格」中切换剪法，再点播放。四版共用布丁、空盘、黑猫和舔嘴四个镜头。可以比较观众第一次看见证据的时刻，以及拟音落在哪个动作上。

![从上至下依次为接个梗、现场笔记、正中剧场和红黑突袭](./pudding.jpg)

| 剪法 | 设计参考 | 镜头顺序 | 视觉与动效 | 声音 |
| --- | --- | --- | --- | --- |
| [接个梗](https://buttonsprite.github.io/kinoform/?demo=comedy) · 6.5 秒 | 《喜人奇妙夜》的反应节奏 | 反应、开场、线索、揭晓 | 黄白花字弹入，回看前因后圈住爪印 | 弹出声跟着反应走，落印晚于揭晓 |
| [现场笔记](https://buttonsprite.github.io/kinoform/?demo=case&sample=pudding) · 8.5 秒 | 《大侦探》的证据组织 | 线索、开场、反应、揭晓 | 从空盘切回原物，冷色暗角突出证物，再核对嘴角 | 快门、翻页和轻擦声分别提示取证、回看和核对 |
| [正中剧场](https://buttonsprite.github.io/kinoform/?demo=chapter&sample=pudding) · 10.5 秒 | 韦斯·安德森的正面构图 | 开场、反应、线索、揭晓 | 章节换色、分格视窗、翻牌、转盘与横移 | 机械拟音随换景移动，结尾轻点 |
| [红黑突袭](https://buttonsprite.github.io/kinoform/?demo=rush) · 5 秒 | 《女神异闻录 5》的对比与斜向排版 | 开场、线索、反应、揭晓 | 高反差图像、斜向遮幅、错位字块，快速推进后停留 | 掠过声接快门，以一次重击收尾 |

这些是基于设计参考的独立实现。样片用四张原创静帧和程序动效，没有使用节目、电影或游戏的画面、原声与界面文件。开场指交代对象的镜头，可以出现在反应之后。

## 换成自己的素材

1. 在样片里点「换片」，选择图片或足够长的视频。原样片这一镜的文字和焦点会清除或复位。也可以从首页直接导入自己的原片，再选剪法。
2. 点时间线上的镜头，选择叙事角色、改花字、调焦点、试听拟音。焦点是画面中的相对位置。换了主体后请重新定位。长工程可以逐镜设置。
3. 切换内置样片时会按风格重排。使用自己的素材时保留原片段顺序和时长。在「动效、拟音和剪辑节奏」里选顺序和节奏，再点「按四个角色重排」。需要四个角色各一镜。带有锁定、口播、字幕、分段声音、分割后的效果或复杂图层时，先保留现有时间线。视频片段最多使用原有区间。
4. 「保存工程」保留内容。仅含内置素材的样片可在完整工作台直接打开 JSON。自带素材需保留并在重开时关联。「导出风格文件」只带走设计规则。逐镜文案、素材、焦点坐标和单镜的声音覆盖留在工程里。

## 给本地 Agent

`edit-style/1` 的 `direction` 包含视觉 `visual`、动态 `motion`、声音 `audio`、剪辑语法 `edit` 和叙事策略 `story`。节奏长度以 24 fps 记录。拟音时机是该角色镜头内 0 到 1 的相对位置，音量设为 0 可以关闭。每个 `edit-film/1` 镜头的 `beat` 保存角色、文案、焦点及可选的声音覆盖。分割后保留原效果的相位。

先把开场、线索、反应、揭晓各一份素材放到同一工作目录。根据内容核实这四个角色。以下命令从仓库根目录执行。

```sh
node src/cli.ts film init .local/start.film.json .local/setup.jpg .local/clue.jpg .local/reaction.jpg .local/payoff.jpg
node src/cli.ts film preset case .local/case.style.json
node src/cli.ts film apply .local/start.film.json .local/case.style.json .local/case.film.json --stage
node src/cli.ts film tracks .local/case.film.json .local/case.tracks.json
node src/cli.ts film render .local/case.film.json .local/case.mp4
```

可选值为 `comedy`、`case`、`chapter`、`rush`。省略 `--stage` 会保留顺序和时间。默认角色根据位置分配，未做语义识别。Agent 可在工程里改 `beat.role`，取值为 `setup`、`clue`、`reaction`、`payoff`。按素材填写 `beat.text`、`beat.x` 和 `beat.y`。若没有对应镜头，请保留现有剪法或跳过该效果。切换画幅后再次检查构图和标记。
