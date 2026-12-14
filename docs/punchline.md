# 接个梗

新版《接个梗》可在[四镜样片](https://buttonsprite.github.io/kinoform/?demo=comedy)中试用。下文介绍[旧版动效库](https://buttonsprite.github.io/kinoform/effects.html)和透明素材导出。

这套综艺剪法围绕一个动作展开。先让人看到原话或结果，再留一拍给反应。内容已经讲清楚时，可以关掉多余的花字和贴纸。

[工作台](https://buttonsprite.github.io/kinoform/) · [单独打开《最后一版》](https://buttonsprite.github.io/kinoform/p/punchline@1.1.0/) · [风格清单](../library/styles/punchline@1.0.0.json)

《最后一版》七秒钟。工位上收到一句「就改这一次」，接着切到交付文件，改到第八版才回到人物表情。画面里的文件名和数量是这个故事的道具。可以改开场、反问、揭晓三句文案。若要改成另一个故事，需调整分镜。工作台的「剪法」可换搭配，「动效」可选单个元素试播、改字或替换本片的一层。

## 一套风格包含什么

| 类别 | 数量 | 示例 |
| --- | ---: | --- |
| 花字 | 9 | 临时改口、翻牌揭晓、漫画爆点、前后对照 |
| 贴纸 | 12 | 七个表情、反应小圆窗、咖啡、鼠标手套、便签、文件夹 |
| 字幕 | 5 | 对白、人名、步骤、快捷键、评论 |
| 特效 | 12 | 圈画、指向、局部强调、选段、点击 |
| 转场 | 7 | 撕纸、合拢、墨点、荧光刷、索引卡、四角星、胶带 |

这些组件沿用原动效 ID，改写为按指定帧绘制的 Canvas 动画。清单还包括色彩、字体、节奏与声音建议，16 组剪法和 59 个观察索引。观察来自《喜人奇妙夜》总决赛上下两集的抽样笔记，A 和 B 分别表示上下集。时间码只用于定位观察，文件中不含节目音视频。这里的 16 组是元素搭配和使用建议，不能自动从真实多机位素材里找到反应镜头。

## 让 Agent 查库和使用

```sh
node src/cli.ts style punchline@1.1.0 改口
node src/cli.ts style punchline@1.1.0 反应小窗
node src/cli.ts render examples/revision.json
node src/cli.ts render examples/reaction.json
node src/cli.ts render examples/solo.json
node src/cli.ts overlay examples/solo.json
node src/cli.ts overlays punchline@1.1.0
```

`render` 生成带底图的无声 MP4。`overlay` 只输出所选元素，保留透明通道，适合直接放到其他画面上方。`overlays` 按默认文字分别导出全部元素。两个透明导出命令需要 FFmpeg 和 ffprobe，输出为 1280 × 720、24 fps 的 ProRes 4444 MOV。按目标帧率取整，转场在中间帧盖住切点。

以下任务保留整套剪法，只换贴纸并关闭转场。把文件存到本机后，交给 `render` 或 `hf`。

```json
{
  "project": "punchline@1.1.0",
  "set": { "topic": "就改一个字", "guess": "这就结束？", "answer": "第八版了！" },
  "look": {
    "technique": "笑点换词",
    "layers": { "sticker": "sticker.freeze", "cut": null }
  }
}
```

只做单个元素时，使用 [单项任务](../examples/solo.json) 中的 `look.solo`、`text` 和 `alt`。它的时长由该元素决定。单项试播的文字独立于整片文案。已有角色需要另行提供时，可把角色的矢量路径留在私有风格包里，通用版默认使用对话气泡角色。
