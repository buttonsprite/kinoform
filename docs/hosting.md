# 构建与发布

主站由 [GitHub Pages](https://buttonsprite.github.io/kinoform/) 提供。[工作流](../.github/workflows/pages.yml) 从主分支执行安装、检查和构建，只把新生成的 `dist/` 交给 Pages。拉取请求只构建和检查。私有素材、用户工程、开发用的本机渲染程序不进入站点。

默认执行 `npm run build`，得到包含铁路视频的单文件离线工作台。Pages 工作流以 `KINOFORM_PAGES=1` 构建，首页只包含封面和摘要，选择实拍项目时才从同源 `rail/` 加载四个 MP4 并检查完整性。部署此版本时一并保留视频目录。

## 其他部署方式

只在本机使用时，用 Chrome 打开生成的网页即可。发给一个合作方时，选择单个离线网页就够了。多个人需要持续访问同一个地址时，再把经过检查的目录放到静态托管服务。

| 位置 | 保存什么 | 谁能看 |
| --- | --- | --- |
| 本地 Git 仓库 | 代码、测试、示例、允许分享的方案和版本摘要 | 获得仓库访问权的人，包括历史版本 |
| `.local/` | 私有库、每批输入、交付件、审核结果 | 由设备文件权限决定 |
| `dist/` | 明确选中的项目页面、参数清单和目录 | 拿到文件或可访问站点的人 |
| 将来的私有对象存储 | 需要跨设备传输的原片与成片 | 仅获授权的人 |

## 从开发到交付

1. 在 `library/` 内添加已脱敏的方案、风格和项目 JSON。新增版本用新文件名和新 ID，项目引用精确版本。保留需要继续运行的历史文件。私有版本用 `fork` 保存在本地。
2. 只有列入 `showcase.json` 的项目和它引用的两份配置才会进入模板目录。通过 `node src/cli.ts lock` 登记新版本，审阅 `catalog.lock.json`，同一 ID 的内容变化会报错。摘要覆盖项目数据，重现运行环境还需保留对应 Git 版本、依赖锁和字体。《谁动了布丁》使用 `assets/pudding/` 的四张指定 JPG，直接进入主工程。`styles/` 下保存四套可下载的风格。`samples.html` 跳转到新样片，旧动效编辑器保留在 `effects.html`。《末班车之后》独立构建为 `night.html`，只读取 `assets/night/` 中指定的三张 WebP。旧模板仍可按版本单独访问。
3. 执行 `npm test`，检查 `dist/catalog.json` 和各独立页面。构建过程会重建 `dist/`，不要手动存放其他文件。私有库环境变量不会加入公开构建。首次添加 Git 远端前检查 `git status --short` 和实际文件清单，避免把商业资料或用户输入带入历史。
4. 需要网站时可使用 [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) 指向 `dist/`，见 [配置](../wrangler.jsonc)。下列命令仅用于本地预览和部署演练，不会发布站点。

```sh
npm ci
npm run build
npx wrangler@4.171.1 dev --local --ip 127.0.0.1 --port 8866
```

保持预览运行，在第二个终端做浏览器测试和部署演练。

```sh
STUDIO_URL=http://127.0.0.1:8866/ node test/editor.ts
STUDIO_URL=http://127.0.0.1:8866/ node test/samples.ts
npx wrangler@4.171.1 deploy --dry-run --outdir .local/worker-test
```

[Cloudflare Git 集成](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/)可以连接 GitHub 或 GitLab，指定构建分支。只有决定对外提供访问后才需要配置远端、发布权限和域名。配置自动构建时使用 Node.js 24 和 `npm run build`，只分发静态产物。公开仓库和公开网站是两次独立的分享决定。
