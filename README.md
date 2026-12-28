# 宝宝成长记 · BabyNote

> 一本摊在桌上的奶油色宝宝手账 · 家庭自托管宝宝成长记录应用
> Next.js 16（App Router）+ React 19 + TypeScript + SQLite（Node 24 内置 `node:sqlite`）+ Docker / Caddy HTTPS

所有数据保存在自己的机器上：记录、照片、里程碑、疫苗、宝宝档案、备份与导入导出全部真实可用，不依赖第三方云服务；AI 能力可选接入 DeepSeek。

- 桌面端：`/desktop`（侧栏工作台）
- 手机端：`/mobile`（真机全屏铺满；电脑打开是手机壳预览）
- 入口 `/`：服务端 `src/proxy.ts` 按 UA 自动 307 到 `/mobile` 或 `/desktop`，`?to=mobile` / `?to=desktop` 可强制

---

## 界面设计

### 设计语言

| 维度 | 约定 |
| --- | --- |
| 底色 | 奶油白纸张 + 轻微纸纹噪点（黑夜主题为深蓝灰底 + 暖色点缀） |
| 描边 | 2px 深棕 `--line`，圆角采用不规则手绘椭圆（`14px 16px 15px 17px` 一类） |
| 投影 | 贴纸感硬投影 `2px 3px 0` / `3px 4px 0 var(--shadow)`，按压时位移并收起投影 |
| 色板 | 暖黄（主操作 / 当前导航）、浅蓝（信息）、薄荷（完成 / 健康）、珊瑚（里程碑 / 警示） |
| 字体 | 标题与手写感文案用 `--font-hand`，数字 / 日期用 `--font-num`，正文用系统中文无衬线 |
| 图标 | 全部内联手绘 SVG（统一 1.9px 圆头描边），设置图标为齿轮 |
| 控件 | 胶囊日期按钮（整块可点、`showPicker()` 弹日历）与手绘胶囊下拉（去掉浏览器默认外观，箭头随主题变色） |
| 动效 | 统一弹性缓动：按压回落、悬停轻抬、页面与统计小组件错峰入场、dialog 弹入 + 遮罩淡入；只动 `transform` / `opacity`，`prefers-reduced-motion` 下全部关闭 |
| 适配 | 桌面侧栏 256px（≤1024px 收成图标栏）；手机真机用 `env(safe-area-inset-*)` 适配刘海与手势区；底栏高度 54px + 安全区 |

### 界面截图

以下截图由生产构建渲染（`docs/screenshots/`，桌面 1600×1000 @1.5x，手机 390×844 @1.5x），仅作界面展示，不含真实用户数据。

**桌面端**

| 时间线（日期吸顶分隔 + 搜索 / 日期 / 分类 / 排序一行工具） | 统计图表（疫苗三条组件 + 身高体重双曲线 + 小组件排序） | 分享卡片窗口（3:4 / 1:1 预览并保存 PNG） |
| --- | --- | --- |
| ![桌面端时间线](docs/screenshots/desktop-timeline.png) | ![桌面端统计图表](docs/screenshots/desktop-stats.png) | ![桌面端分享卡片](docs/screenshots/desktop-share-card.png) |

**手机端**

| 时间线（全部记录、日期吸顶分隔、日期 + 分类查找） | 统计（疫苗三条 + 曲线，小组件可 ↑↓ 排序） | 分享卡片（全屏分享层） |
| --- | --- | --- |
| ![手机端时间线](docs/screenshots/mobile-timeline.png) | ![手机端统计](docs/screenshots/mobile-stats.png) | ![手机端分享卡片](docs/screenshots/mobile-share-card.png) |

---

## 功能一览

### 记录与时间线

- 7 类记录：喂养（母乳 / 配方奶 / 辅食 / 其他，可填奶量与内容）、睡眠（开始 / 结束都带日期时间的 datetime-local 选择器，点击弹出日期与时间选择；自动算时长含跨夜；类型只有小睡 / 夜睡；起夜次数步进器）、拉便、身高体重（身高、体重至少填一项，可同时填）、出牙（20 颗乳牙圆形牙弓，多选同时记录并自动编号；已萌出可改日期 / 删除，删除后自动重排并联动时间线）、里程碑（固定项目只能记一次，仅支持照片）、备注。
- 每条记录可附一张照片：选图后先进入 1:1 方形裁剪（拖动 + 缩放），确认后同时保存两份——1:1 裁剪图（1080px，用于时间线 / 里程碑卡片 / 分享卡片 / PNG 导出）与压缩原图（长边 ≤ 2048、≤ 5 MB，用于记录详情与里程碑详情按原比例完整显示），不再二次裁切；旧照片没有原图字段时详情回退显示已有照片。也支持「用示例照片」手绘插画；全站不支持视频上传。
- 桌面与手机时间线默认显示全部记录，按日期分组，日期分隔条吸顶并在下一天到顶时替换。
- 桌面端工具栏一行：搜索框（时间、日期、分类、标题 / 备注模糊子序列，多关键词取交集）、日期胶囊（整按钮点击弹日历、可清除）、分类下拉、排序（时间倒序 / 正序）；表格 / 卡片两种视图；列表区内部滚动，每批 40 条动态加载。
- 手机端查找工具：日期胶囊 + 分类下拉；排序切换；每批 30 条动态加载；向下滚动后 AI 帮记按钮上方出现「回到顶部」圆按钮。
- 记录详情：桌面弹窗 / 手机全屏层，查看完整内容与大图；支持编辑备注与照片、分享、删除；手机端底栏等宽「编辑」「删除这条记录」。

### 桌面端工作台（`/desktop`）

- **宝宝概览**：宝宝卡片（点击进入档案）、今日记录统计（喂养 / 睡眠 / 拉便次数与最新 5 条）、最近里程碑、备份状态摘要与快捷按钮。
- **时间线**：见上。
- **疫苗接种**：国家免疫规划 22 剂次默认清单；未完成按计划日期距今天由近到远（标注已逾期天数），已完成按完成日期倒序；增删改、一键完成 / 取消完成、修改完成日期；按出生日期自动计算每剂计划日期。
- **统计图表**（全部来自真实记录）：疫苗接种情况（三条：上次接种的疫苗 + 即将接种的两支及计划日期与倒计时 / 逾期天数，整行宽）、身高曲线、体重曲线、睡眠作息（整行宽，每行一天，横轴固定当天 00:00 → 24:00 的 24 小时制；蓝条 = 夜睡、黄条 = 小睡；跨夜睡眠按自然日拆开，例如 24 日 21:00–24:00 记在 24 日、25 日 00:00–08:00 记在 25 日；右侧显示当天记录的起夜次数，悬停看分段与整段起止时间）、最近 7 天喂养次数、排便次数、**牙齿成长**（只读的 20 颗乳牙圆形牙弓，已萌出牙齿绿色高亮并带序号，与出牙记录同一套牙位图标）、**里程碑**（整行宽，最近 5 个）。每个小组件标题右侧带 ↑ ↓ 人工排序，顺序保存在服务端 `settings` 表（并按 `localStorage` 缓存兜底），换浏览器 / 清缓存后仍生效；新增的「牙齿成长」默认插在原来的里程碑位置。
- **里程碑**：24 项固定项目模板，卡片网格按宽度自适应 4–6 列，小图统一 1:1 方形框（居中裁切、卡片高度整齐）；支持新增 / 编辑 / 删除固定项目（同名拒绝，删除已记录项目会连记录与照片一起清理）；已记录项目可查看详情（照片按原比例显示原图）、桌面端详情内编辑照片 / 日期 / 备注（里程碑只记日期不记时分）、分享；详情编辑里的「清除记录」保留固定项目卡片并清空照片、时间与备注（恢复未记录，可重新记录）；每个项目只能记录一次（事务校验 + 数据库唯一索引兜底 + 保存防连点）。
- **数据管理**：导出迁移包、导入（迁移包 / 备份包）、全量备份与备份列表（立即备份、下载、恢复、删除）合并在一页。
- **审计日志**：记录全部写操作（时间、设备 ID / 设备名、IP、操作、对象、变更摘要、来源）；支持日期、设备、操作、对象、来源 5 个条件单独或联合筛选。
- **设置**：宝宝管理（切换 / 档案 / 添加）、设备命名（每台设备各自保存，只影响本设备写出的审计日志）、DeepSeek API Key 输入与测试 + 能力指示灯、主题切换（白天 / 黑夜 / 跟随系统）、数据管理与审计日志快捷入口。
- **宝宝档案**：头像（上传照片时支持拖动 + 滑块缩放裁剪为 512px 圆形头像并立即保存；未上传照片时按性别显示默认涂鸦头像：男宝小熊、女宝小兔）、昵称、性别、血型、出生日期（自动计算月龄）、重要资料（出生证明、疫苗本、医保卡等，支持图片与 PDF / Word / Excel / 文本 / 压缩包等任意文件；横向列表展示，每行右侧提供查看、更名（只改名称、不改文件后缀）、删除三个图标按钮，标题右侧显示「N 份」实时数量）、删除宝宝（二次确认，级联清理全部数据与图片文件）。

### 手机端（`/mobile`）

- 真机访问全屏铺满（无手机壳、无假状态栏），刘海 / 手势区用 `env(safe-area-inset-*)` 适配；电脑上打开保留手机壳预览（`?frame=0` / `?frame=1` 可强制）。
- **记录**：精简宝宝卡（头像、姓名、年龄、血型、切换）、右上角设置齿轮、查找工具、日期吸顶分隔时间线、回到顶部圆按钮、AI 帮记纯图标悬浮按钮、记录详情层。
- **里程碑**：列表卡片样式；全部 / 已记录 / 未记录筛选；记录里程碑（选固定项目、选日期、备注、照片，选图先 1:1 裁剪）、查看详情（照片按原比例显示原图；里程碑只记录日期不记时分；可编辑照片 / 日期 / 备注，编辑里「清除记录」保留卡片并清空照片 / 时间 / 备注）、全屏分享卡片、管理固定项目（增删改）。
- **疫苗**：只读清单，未完成 / 已完成分组，点 ○ 完成 / 点 ✓ 取消完成，Tab 带待接种数量角标。
- **统计**：与桌面端同一套小组件（疫苗三条、身高、体重、睡眠作息、喂养、排便、牙齿成长、里程碑），单列排布，每张卡片右上角 ↑ ↓ 排序。
- **设置**：宝宝管理、设备命名、DeepSeek Key 与能力灯、主题、数据管理与备份（底部弹层）、审计日志（五条件筛选）。
- **数据管理与备份弹层**：全量备份列表（立即备份、下载、恢复、删除，行内二次确认）、导出迁移包（全部 / 单个宝宝）、导入（导出包或备份包）。
- **底部 Tab**：记录、里程碑、＋（记一笔类型选择）、疫苗、统计。

### 分享卡片

- 所有「分享」按钮（桌面记录详情 / 里程碑详情、手机记录详情 / 里程碑详情右上角与底栏）统一进入分享卡片窗口 / 全屏层。
- 统一 3:4 竖版分享卡片（去除比例切换与多余说明，卡片在手机 / 桌面都放大预览），保存 1080×1440 真实 PNG；直接用 Canvas 2D 绘制（WebKit / 微信内置浏览器同样稳定），圆角外为透明像素，照片使用 1:1 裁剪图按方形居中展示，右上角角标按记录类型显示对应图标与配色（喂养 = 水滴、睡眠 = 床、拉便 = 循环、身高体重 = 尺子、出牙 = 牙齿、里程碑 = 旗帜、备注 = 便签）；卡片带手绘边框与顶部胶带；无照片记录显示「去拍一张」占位，不提供「预览无照片」开关。

### AI 与语音转文字（DeepSeek）

- 供应商固定 DeepSeek，Key 在「设置 → 设备命名与 AI」填写并点「测试」；Key 只存在本机 `settings` 表，不写入导出包。
- 测试按钮右侧两盏能力灯：**对话解析**、**语音转文字**；灰色 = 未测试，绿色 = 满足，红色 = 不满足并写明原因（Key 无效 / 余额不足 / 外网不通等）；未填 Key 时明确提示不可用并引导去设置。
- 手机端 AI 帮记：按住说话（16 kHz 单声道 WAV，上传后不保存音频）或直接输入；语音转写完成或停止输入约 1.4 秒后自动整理，无需手动点按钮；草稿逐条带勾选框（默认全选）；支持 喂养 / 睡眠 / 拉便 / 身高体重 / 备注 5 类；保存后来源标记「AI 帮记」。
- 服务端代理转发：`/api/ai/transcribe` → `{DEEPSEEK_BASE_URL}/v1/tools/asr`；`/api/ai/parse` → `{DEEPSEEK_BASE_URL}/chat/completions`（默认模型 `deepseek-flash`）。

### 数据、备份与迁移

| 能力 | 说明 |
| --- | --- |
| 导出（数据迁移） | 全部宝宝或单个宝宝 → `宝宝成长记-导出-<日期>.zip`：`manifest.json` + `data.json` + `media/`，保留原 id，永久不含 AI Key。 |
| 导入（导出包） | 按 id 合并：本机没有的新增，已有按冲突策略 **跳过已有 / 覆盖已有**；导入前自动全量备份；结果统计新增 / 覆盖 / 跳过。 |
| 全量备份 | 每日 03:00 自动 + 手动「立即备份」：SQLite `VACUUM INTO` 一致性快照 + 全部媒体 + `manifest.json`；保留最近 3 份，更旧自动清理。文件名带备份时间：`backup-年-月-日_时-分-秒.zip`（兼容旧命名）。 |
| 备份列表 | 桌面「数据管理」页 / 手机「设置 → 数据管理与备份」：下载、恢复（先自动备份当前数据再整库替换）、删除（同时删除 zip 与元数据并写审计）。 |
| 导入（备份包） | 服务器自动识别：带 `app.db` 的备份 zip 直接整库恢复（等价于「恢复」），恢复前自动备份当前数据；导出包仍按 id 合并。 |
| 恢复前快照 | 手动恢复、导入备份包、导入迁移包前都会生成一份全量备份，占用 3 份保留名额，可在备份列表切回或删除。 |

### 数据存储与删除规则

- **数据库**：SQLite（WAL），文件 `data/app.db`（Docker 内 `/app/data/app.db`）；首次启动自动建表，**首次为空库、无示例数据**；新建宝宝自动带 22 剂疫苗默认清单和 24 项里程碑模板。
- **表**：`babies`、`baby_docs`、`media`、`records`、`milestones`、`teeth_records`、`vaccines`、`devices`、`audit_logs`、`settings`。`records` 部分唯一索引保证同一里程碑只记一次；`idx_audit_time`、`idx_records_baby_date_time` 加速查询。
- **设备识别**：`proxy.ts` 首次访问分配 `bg_did` Cookie；`devices` 表按设备保存设置里的设备名称（未命名显示「未命名设备」）。
- **媒体文件**：`data/media/<媒体id>.<扩展名>`；服务端接受 JPG / PNG / WebP / GIF ≤ 8 MB，上传前浏览器已压缩。
- **双图保存与删除即清理**：每条记录 / 里程碑的照片同时保存两份媒体——1:1 裁剪图（卡片、分享卡片、PNG 导出）与压缩原图（记录详情 / 里程碑详情原比例查看），并通过 `photo_media_id`、`photo_original_media_id` 分别引用。删除记录 / 清除里程碑记录 / 更换或移除照片 / 删除档案图片 / 删除里程碑项目 / 删除宝宝时，服务端同时检查两份媒体的引用，无引用则删除数据库行与磁盘文件。
- **未引用媒体兜底清理**：服务启动时及每日自动备份后，自动清理无任何引用的 `media` 记录、`data/media` 残留文件（保留 1 小时宽限，避免误删正在编辑尚未保存的上传）；也支持按 0 宽限一次性全量清理。
- **无登录**：内网信任网络设计；暴露到公网请由反向代理做鉴权。

---

## 本地开发

要求 **Node.js ≥ 24**（内置 `node:sqlite`，无需安装数据库）。

```powershell
cd BabyNote
npm install
npm run dev            # http://localhost:3000
```

- 常用脚本：`npm run dev`、`npm run build`、`npm run start`、`npm run typecheck`。
- 首次运行在项目下创建 `data/`（已 gitignore）：`app.db`、`media/`、`backups/`、`tmp/`。
- 手机真机调试：`http://<电脑局域网 IP>:3000/`；`allowedDevOrigins` 已放行局域网地址。摄像头 / 麦克风需要 HTTPS，长期使用请走下方 Docker + Caddy。
- 调试完成后请关闭 `npm run dev` 进程。

### 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `DATA_DIR` | `<项目>/data`（Docker 内 `/app/data`） | SQLite、媒体、备份存放目录 |
| `TZ` | 系统时区（镜像内 `Asia/Shanghai`） | 影响「今天」、每日备份与备份文件名 |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | 可指向兼容网关调试 |
| `DEEPSEEK_MODEL` | `deepseek-flash` | 对话整理模型 |
| `PORT` / `HOSTNAME` | `3000` / `0.0.0.0` | Next 监听地址 |

---

## Docker 部署（通用）

目录自带 `Dockerfile`、`docker-compose.yml`、`Caddyfile`、`.env.example`。

镜像特点：多阶段构建、Next standalone 输出；运行阶段基于 `alpine:3.25` + 只拷贝 `node` 可执行文件（不带 npm / yarn）；非 root（uid 1001）；`/app/data` 数据卷；内置 `HEALTHCHECK`（`/api/health`）；`TZ=Asia/Shanghai`；纯 JS + Node 内置 SQLite，amd64 / arm64 均可构建。

手机要用摄像头、麦克风必须有 HTTPS。Caddy 自动向 Let's Encrypt 申请证书（80 / 443 需能从公网访问到这台机器）。

```bash
cp .env.example .env
# 编辑 .env：SITE_ADDRESS=baby.example.com（换成你自己的域名）
docker compose up -d --build
```

完成后访问 `https://baby.example.com/`：手机自动进入 `/mobile`，电脑进入 `/desktop`。

### 数据卷与升级

- 默认使用命名卷 `bg_data` 挂载到容器 `/app/data`（非 root 可直接写）；也可改成 `./data:/app/data`（目录需允许 uid 1001 写入）。
- 升级：`docker compose up -d --build`，数据在卷里不受影响（表结构启动时自动维护）。
- 迁移：拷贝 `app.db` + `media/` + `backups/`，或使用应用内「导出 / 导入」。
- 反向代理下客户端 IP 取 `X-Forwarded-For`，审计日志记录真实访问 IP。

---

## 性能与体积

同机生产版（Next.js standalone）实测，页面样式与功能保持不变：

| 指标 | 本轮优化前 | 优化后 | 说明 |
| --- | --- | --- | --- |
| 桌面端首屏 JS（解压后） | 619 KB | 613 KB | 首屏仅保留核心运行时与页面代码 |
| 手机端首屏 JS（解压后） | 563 KB | 557 KB | 同上 |
| 桌面端 / 手机端首屏 JS（gzip 传输） | — | 189 KB / 172 KB | 静态资源 gzip + immutable 长缓存 |
| 牙齿面板 / 表单牙齿面板 | 首屏加载 | 按需加载 | `ToothPanel` 改为 `next/dynamic`，只在打开统计「牙齿成长」或「出牙」表单时下载约 32 KB 的独立 chunk |
| `html-to-image` 依赖 | 约 452 KB（node_modules） | 已移除 | 分享卡片改用 Canvas 2D 后已无任何引用，从依赖与锁文件删除 |
| 手机端弹层层代码 | 含未使用 `VaccineLayer` | 已删除 | 同时清理未使用的导入与死代码，减小按需 chunk |

- **按需加载**：桌面 / 手机的记录表单、详情、里程碑弹窗、宝宝档案、图表、AI 层、分享层、导入导出、审计、AI Key 输入、牙齿面板等用 `next/dynamic` 拆成异步 chunk，只在打开对应界面时下载；手机端统计页切到「统计」时才渲染。
- **图片懒加载**：时间线与里程碑卡片照片加 `loading="lazy" decoding="async"`，不阻塞首屏；详情页大图即时加载。
- **审计日志按需**：`/api/state` 不再携带最近 500 条审计；新增 `/api/audit`，进入审计页 / 打开审计层才请求。
- **Docker 运行层瘦身**：`alpine:3.25` + 只拷贝 `node` 可执行文件 + `libstdc++ / tzdata / ca-certificates`；构建阶段删除 standalone 里不用的 `sharp / @img / semver / detect-libc` 与 `capsize-font-metrics.json`。
- **体积与耗时下限**：Node 24 单个可执行文件压缩后约 49 MB，占镜像绝大部分；浏览器首屏体积主要是 React / Next 运行时（约 403 KB 解压 / 120 KB gzip），在不更换框架的前提下继续压缩空间有限。生产版本机 FCP 约 50–80 ms、load 约 60–90 ms（headless 实测）。

---

## 项目结构

```
BabyNote/
├─ Dockerfile / docker-compose.yml / Caddyfile / .env.example / .dockerignore
├─ next.config.mjs             Next 配置（standalone 输出、poweredByHeader=false、局域网 dev 放行）
├─ docs/screenshots/           README 界面截图（桌面 / 手机 × 时间线 / 统计 / 分享卡片）
├─ public/sw.js                清理旧 Service Worker 与缓存的脚本
├─ src/
│  ├─ proxy.ts                 设备入口服务端重定向：/ 按 UA 307 到 /desktop 或 /mobile（?to= 强制）
│  ├─ instrumentation.ts       启动每日备份调度（每天 03:00 后首次运行触发，保留 3 份）
│  ├─ app/
│  │  ├─ layout.tsx            根布局（主题启动脚本 + ThemeProvider + viewport-fit + 全局样式）
│  │  ├─ globals.css           tokens + 共用组件样式（胶囊日期 / 下拉、AI 能力灯、光箱、档案、疫苗、动效）
│  │  ├─ page.tsx + gate.css   `/` 兜底入口（Mac / iPad 触屏设备按屏宽判断）
│  │  ├─ desktop/              `/desktop` 工作台（page.tsx + desktop.css）
│  │  ├─ mobile/               `/mobile` 手机端（page.tsx + mobile.css）
│  │  └─ api/                  REST API（Node runtime）：
│  │     ├─ state              首屏聚合：宝宝列表、当前宝宝详情、记录、备份列表、设置（不含审计）
│  │     ├─ audit              审计日志按需读取（最近 500 条）
│  │     ├─ babies             宝宝列表 / 新建；[id] 编辑 / 删除；[id]/docs 重要资料；[id]/milestones 里程碑项目
│  │     ├─ docs/[id]          档案图片改标题 / 删除（同时删图片文件）
│  │     ├─ records            GET / POST 记录；[id] 编辑 / 删除（含照片清理）
│  │     ├─ milestones/[id]    固定项目改 / 删；[id]/record 记录里程碑（事务去重）
│  │     ├─ teeth              GET / POST 出牙；[id] 改日期 / 删除并重排
│  │     ├─ vaccines           GET / POST 疫苗；[id] 编辑 / 完成 / 取消 / 改完成日期 / 删除
│  │     ├─ media              POST 上传图片；[id] 读取图片（immutable 缓存）
│  │     ├─ export             导出迁移包（全部 / 单个宝宝）
│  │     ├─ import             导入：自动识别导出迁移包 / 全量备份包（恢复前自动备份）
│  │     ├─ backups            GET 列表；POST 立即备份；[name] GET 下载 / DELETE 删除
│  │     ├─ restore            从备份列表整库恢复（恢复前自动备份）
│  │     ├─ settings           GET / PATCH 设备名；ai-key 保存 / 清除 Key；ai-test 测试能力
│  │     ├─ ai/transcribe      语音转文字代理；ai/parse 文本整理为记录草稿
│  │     └─ health             健康检查（Docker HEALTHCHECK）
├─ src/components/
│  ├─ BabyProfile.tsx          宝宝档案（桌面页面 / 手机全屏层共用）
│  ├─ AiKeyField.tsx           DeepSeek Key 输入 + 测试 + 能力灯
│  ├─ Lightbox.tsx             图片放大光箱
│  ├─ Charts.tsx               折线 / 柱状 / 睡眠作息时间轴图表
│  ├─ ToothPanel.tsx           20 颗乳牙牙弓
│  ├─ VaccineBrief.tsx         统计区「疫苗接种情况」三条组件
│  ├─ DatePickButton.tsx       整块可点日期按钮（透明 date 输入 + showPicker）
│  ├─ PillSelect.tsx           手绘胶囊下拉
│  ├─ WidgetTools.tsx          统计小组件 ↑↓ 排序按钮
│  ├─ Dialog.tsx / Icon.tsx / ThemeProvider.tsx / ThemeSeg.tsx / Toasts.tsx
│  ├─ desktop/                 RecordDialog、RecordDetailDialog、MilestoneDialogs、ShareCardDialog
│  └─ mobile/                  FormLayer、AiLayer、Layers（数据管理与备份 / 里程碑管理 / 分享 / 详情 / 审计）、types
└─ src/lib/
   ├─ data.ts                  类型、常量、疫苗排序、日期 / 年龄工具、审计筛选
   ├─ templates.ts             里程碑与免疫规划疫苗默认清单
   ├─ api-types.ts             接口 DTO
   ├─ client-api.ts            浏览器 fetch 封装、下载工具
   ├─ upload-client.ts         图片压缩 + 带进度上传
   ├─ recorder.ts              浏览器录音 → 16k 单声道 WAV
   ├─ share-png.ts             分享卡片 Canvas 2D 绘制 → 1080px PNG（透明圆角 / 照片 / 类型角标）
   ├─ stats-client.ts          由真实记录计算统计图表数据
   ├─ timeline.ts              时间线搜索（时间 / 日期 / 分类 / 模糊）、排序、按日期分组
   ├─ useIncrementalLimit.ts   列表动态加载（IntersectionObserver 增量渲染）
   ├─ useWidgetOrder.ts        统计小组件人工排序（localStorage 持久化）
   ├─ art.ts / icons.ts        内联手绘插画与图标
   └─ server/                  db.ts（SQLite 连接 / 表结构 / 索引 / 设备名）、state.ts、
                               ai.ts（DeepSeek）、backup.ts（全量备份 / 恢复 / 删除 / 每日调度）、
                               transfer.ts（导出 / 导入）、teeth.ts、scheduler.ts、http.ts
```

---

## 常见问题

- **改了代码但浏览器还是旧界面**：`Ctrl+F5`；或 DevTools → Application → Service Workers 里 Unregister（`/sw.js` 也会自动清理旧 SW）。
- **手机打不开 / 跳错端**：访问入口根路径，若被缓存或特殊 UA 判错，用 `?to=mobile` / `?to=desktop` 强制。
- **手机不能拍照 / 录音**：必须是 HTTPS（或 localhost）。自签证书要在手机系统里信任根证书，否则浏览器禁用摄像头与麦克风。
- **AI 帮记提示不可用**：到「设置 → 设备命名与 AI」填 DeepSeek API Key 并点测试，看「对话解析」「语音转文字」两盏灯；红灯旁会写明原因。
- **恢复错了备份**：每次恢复前都会自动生成一份「恢复前自动备份」，在「数据管理 → 全量备份」列表里对那一份点「恢复」即可切回。
- **备份为什么只有 3 份**：保留策略为最近 3 份；需要长期留存的备份请点「下载」自行保存，之后可通过「导入」整库恢复。
- **导入时选错文件**：支持导出迁移包与全量备份包两种 zip；其他 zip 会提示「不是宝宝成长记导出的数据包或备份包」。
