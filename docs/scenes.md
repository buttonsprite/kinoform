# 让图片落回画面中的位置

KinoForm 把运动手法和本次素材分开保存。一张大图可以回到相册中的缩略图，一个产品也能回到录屏里的商品卡。目标格在移动时，光圈和花字可以继续跟着它。

## 在工作台上试

1. 导入带有目标物的录屏，点选时间线上的片段。先剪出需要的区间，再打开「镜头 → 主体归位」。
2. 点「选取图片」，提供录屏中也出现过的一张清晰图片。点「自动找落点」。这张图只加入素材栏。
3. 预览归位前后几帧。如果目标没有找到，点「画面选点」，在画面里点目标中心，再填写目标宽度占背景宽度的百分比。按「应用镜头」会用这个固定落点代替原来的移动路径。可以撤销。
4. 在「添加单个元素」选闪光等动效，把位置设为「跟随目标」，触发设为「落地时」，点击「加到当前镜头」。可独立删除或替换。
5. 按「记入风格」，在风格栏保存或导出。换一条录屏和一张图，导入同一风格，重新定位。没有对应物时跳过这段手法。

参考片拆解时可以一起选择一段视频和一张主体图片。点选相似图像轨迹查看候选区域。核对后再决定是否选入风格。匹配器比较不同尺寸的图像，不识别人名、商品含义或三维遮挡。转动、重复图标、低对比度、局部挡住和高压缩都可能导致漏检或误检。最多取 48 个时刻。先选短区间更容易判断。

## 本地 Agent 工作流

将录屏、图片与工程放在同一目录。下例从源代码根目录执行，原始素材名由你提供。参考片只用于分析。

```sh
node src/cli.ts film tracks reference.mp4 study.tracks.json reference-icon.png
node src/cli.ts film init edit.film.json screen.mp4
node src/cli.ts film scene edit.film.json icon.png auto shot.film.json 1
node src/cli.ts film anchors shot.film.json motion.anchors.json
node src/cli.ts film render shot.film.json movie.mp4
node src/cli.ts film learn shot.film.json album.form.json
```

自动定位返回 `applied: false` 时，输出工程保留原镜头。不要把猜测的坐标直接加到成片。已知目标时可把上面 `auto` 换成落点文件，示例见 [dock.json](../examples/dock.json)。镜头序号从 1 开始，默认第一段。

```sh
node src/cli.ts film init next.film.json gallery.mp4
node src/cli.ts film apply next.film.json album.form.json themed.film.json
node src/cli.ts film scene themed.film.json photo.png auto next-shot.film.json 1
node src/cli.ts film render next-shot.film.json next.mp4
```

导入风格会沿用画幅，换画幅时先更新 `style.ratio`。创建镜头时优先使用落点文件中的 `form`，省略则继承风格中的手法。原镜头没有单独动效才自动应用搭配。若要明确替换已有动效，使用 `film pattern 输入工程 新工程 镜头序号`。触发事件位于剪掉的部分时，超出可见区间的效果会跳过。

## 代码怎样描述一个镜头

一个 `kino-scene/1` 放在 `clips[].scene` 内。输入图只保留文件名。背景沿用片段的 `source`。时间基准是 24 fps，片段和动效都包含起帧，不含结束帧。

| 字段 | 含义 |
| --- | --- |
| `image`、`origin` | 素材中的主体图、初始姿态 |
| `target[]` | 目标关键帧。每个 `at` 从镜头开始算，按升序填写。首尾之外沿用最近的姿态 |
| `x, y, width, angle` | 未裁切背景中的中心位置、相对背景宽度和弧度角。向右、向下为正，角度顺时针为正 |
| `start, frames` | 源素材起帧和完整动作时长。分割或裁剪片段不会重启动画 |
| `form` | `dock@1` 的开始、落地和交接比例，运动曲线、弧度、圆角、表面以及相对路径 |
| `layers[].follow` | 绑定 `subject` 或 `target`，按其中心、宽度和朝向变化。省略则保持画布坐标 |
| `layers[].cue` | 选填 `enter`、`land` 或 `takeover`。`from` 要与对应事件的片段内帧一致 |

可以用本地代码生成 JSON。给 `form.path` 填写相对运动的关键帧，时间 `t` 取开始移动到落地之间的比例。每个点可以指定 `x`、`y` 位移、`turn` 旋转和 `zoom` 缩放。端点自动回到零偏移，保证交接时能对上目标。复杂曲线可从 TypeScript 调用 [bind、events 和 evaluate](../src/scene.ts)，或导出逐帧数据对接其他渲染程序。新组件种类需在受信任的源码中显式实现并测试。导入 JSON 不会执行脚本。

## 可选的 Mac 渲染

直接执行 `film render` 就能用网页合成。安装 Xcode Command Line Tools 和 FFmpeg 后，可以预先生成 Metal 底片。

```sh
node src/cli.ts film prepare shot.film.json cached.film.json metal
node src/cli.ts film render cached.film.json final.mp4
node src/cli.ts film prepare cached.film.json portable.film.json canvas
```

Metal 读取原画与主体图，在 Mac 上逐帧合成。FFmpeg 解码并写出中间 MP4。每个镜头旁边会生成以 `kf-` 开头的底片和校验记录。输入、运动参数或渲染代码变化会更新缓存。只改外层花字可以沿用底片。修改镜头前先用 `canvas` 还原可编辑版本，或在网页中重新应用镜头。

可携带原片、原图和还原后的工程在其他设备继续编辑。底片工程还需要附上对应的底片。中间 MP4 会增加一次有损编码。当前实现针对短镜头，每个动作最多 14,400 帧。建议先用偶数宽高、恒定帧率的普通 SDR 素材。没有针对 HDR、复杂可变帧率或多小时项目做完整验证。
