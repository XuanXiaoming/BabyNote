# 宝宝成长记 · BabyNote

> 一本摊在桌上的奶油色宝宝手账 · 家庭 NAS 自托管宝宝成长记录应用
> Next.js 16（App Router）+ React 19 + TypeScript + SQLite（Node 24 内置 `node:sqlite`）+ Docker / Caddy HTTPS

从 Open Design 的 HTML 原型（`desktop.html` / `mobile.html` / `share-card.html` / `index.html` + `assets/` + `DESIGN.md`）迭代而来，保留手绘童真视觉：2px 铅笔描边、不规则圆角、贴纸按钮与投影、小熊 / 小兔吉祥物、暖黄 / 浅蓝 / 薄荷 / 珊瑚低饱和配色、白天 / 黑夜 / 跟随系统三主题。数据、照片、备份、导入导出、语音转文字与 AI 帮记全部真实可用。

- 桌面端：`/desktop`（侧栏工作台）
- 手机端：`/mobile`（真机全屏铺满；电脑打开是手机壳预览）
- 入口 `/`：服务端 `src/proxy.ts` 按 UA 自动 307 到 `/mobile` 或 `/desktop`，`?to=mobile` / `?to=desktop` 可强制
- 当前项目路径：`BabyNote`
- NAS 在线版（selfhosted）：<http://127.0.0.1:3001> ｜ <https://127.0.0.1:3444>（自签证书）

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
| 图标 | 全部内联手绘 SVG（统一 1.9px 圆头描边），设置图标为标准齿轮 |
| 控件 | 胶囊日期按钮（整块可点、`showPicker()` 弹日历）与手绘胶囊下拉（去掉浏览器默认外观，箭头随主题变色） |
| 动效 | 统一弹性缓动：按压回落、悬停轻抬、页面与统计小组件错峰入场、dialog 弹入 + 遮罩淡入；只动 `transform` / `opacity`，`prefers-reduced-motion` 下全部关闭 |
| 适配 | 桌面侧栏 256px（≤1024px 收成图标栏）；手机真机用 `env(safe-area-inset-*)` 适配刘海与手势区；底栏高度 54px + 安全区 |

### 关键界面截图

以下截图由生产构建 + 下方 20 条 mock 数据真实渲染（`docs/screenshots/`，桌面 1600×1000 @1.5x，手机 390×844 @1.5x）。

**桌面端**

| 时间线（日期吸顶分隔 + 搜索 / 日期 / 分类 / 排序一行工具） | 统计图表（疫苗三条组件 + 身高体重双曲线 + 小组件排序） | 分享卡片窗口（3:4 / 1:1 预览并保存 PNG） |
| --- | --- | --- |
| ![桌面端时间线](docs/screenshots/desktop-timeline.png) | ![桌面端统计图表](docs/screenshots/desktop-stats.png) | ![桌面端分享卡片](docs/screenshots/desktop-share-card.png) |

**手机端**

| 时间线（全部记录、日期吸顶分隔、日期 + 分类查找） | 统计（疫苗三条 + 曲线，小组件可 ↑↓ 排序） | 分享卡片（全屏分享层，记录详情 / 里程碑详情点分享进入） |
| --- | --- | --- |
| ![手机端时间线](docs/screenshots/mobile-timeline.png) | ![手机端统计](docs/screenshots/mobile-stats.png) | ![手机端分享卡片](docs/screenshots/mobile-share-card.png) |

### 界面一览

**桌面端 `/desktop`**

- **宝宝概览**：宝宝卡片（点击进入档案）、今日记录、最近里程碑、备份状态摘要（按钮直达「数据管理」）、新增记录。
- **时间线**：默认显示全部记录；工具栏一行：搜索框（时间 / 日期 / 分类 / 标题备注模糊子序列，空格分词取交集）→ 日期胶囊（显示 `2026年12月20日`，不带星期，整按钮点击弹日历）→ 分类下拉 → 排序（倒序 / 正序，靠最右）。结果按日期分组，分隔条吸顶并在下一天到顶时替换；动态加载每批 40 条；表格 / 卡片两种视图；列表区内部滚动。
- **疫苗接种**：侧栏位于「时间线」与「统计图表」之间；22 剂次国家免疫规划模板；未完成按计划日期距今天由近到远，已完成按完成日期倒序；增删改、完成 / 取消、改完成日期。
- **统计图表**：疫苗接种情况（三条：上次接种 + 即将接种两支及计划时间）、身高曲线、体重曲线、睡眠作息时间轴（12:00 → 次日 12:00，夜间蓝条 / 小睡黄条 / 起夜次数）、喂养次数、排便次数、里程碑时间线。**每个小组件标题右侧有 ↑ ↓ 人工排序**，顺序存本机 `localStorage`（`bg_stats_order_desktop_v1`）。
- **里程碑**：24 项固定项目；**卡片网格 `repeat(auto-fill, minmax(180px, 1fr))` 横向自适应 4–6 列**（1600px 宽为 6 列，约 1280px 为 5 列，约 1100px 为 4 列；手机端列表样式不变）；每个项目只能记录一次（事务校验 + 唯一索引兜底）；详情点「分享」进入独立分享卡片窗口。
- **数据管理**：导出迁移包、导入（迁移包 / 备份包）、全量备份与备份列表（下载 / 恢复 / 删除）合并在一页，详见下方「数据与备份」。
- **审计日志**：日期 / 设备 / 操作 / 对象 / 来源五条件单独或联合筛选；进入页面时才请求 `/api/audit`。
- **设置**：宝宝管理、设备命名（按设备保存，只影响本机审计）、DeepSeek Key 测试与能力灯、主题、快捷入口（数据管理 / 审计日志）。

**手机端 `/mobile`**

- **记录**（原「今日」）：精简宝宝卡（头像、姓名、年龄、血型、切换；不再显示体重 / 身高 / 乳牙三格）、右上角设置齿轮。
- **查找工具**：日期胶囊（默认「全部日期」，整块点击弹日历，可清除）+ 分类下拉；默认显示全部记录，按日期分隔吸顶，动态加载每批 30 条；排序切换保留。
- 时间线向下滚动 > 360px 后，AI 帮记按钮上方滑出圆形「回到顶部」；AI 帮记是 50×50 纯图标圆按钮。
- 点条目打开**记录详情层**：大图、完整备注；等宽「编辑」「删除这条记录」；编辑可改备注与照片；右上角「分享」在详情之上打开全屏分享卡片层（关闭分享回到详情）。
- **里程碑**：与桌面端同一套数据，列表卡片样式保持原样。
- **疫苗**：只读清单，点 ○ 完成 / 点 ✓ 取消完成，Tab 带待接种角标，不能增删改。
- **统计**：小组件与桌面端一致（疫苗三条 + 曲线 + 睡眠 + 喂养 / 排便 + 里程碑），每张卡片右上角 ↑ ↓ 排序，顺序存 `bg_stats_order_mobile_v1`。
- **设置**（记录页右上角齿轮）：宝宝管理、设备与 AI、主题、**数据管理与备份**（打开底部弹层：全量备份列表 / 立即备份 / 下载 / 恢复 / 删除、导出迁移包、导入迁移包或备份包）、审计日志。
- **底部 Tab**：记录、里程碑、＋、疫苗、统计。

**分享卡片**

- 所有「分享」按钮（桌面记录详情 / 里程碑详情、手机记录详情 / 里程碑详情右上角与底栏）统一进入分享卡片窗口/全屏层。
- 支持 3:4 竖版、1:1 方版预览，保存 1080px 宽真实 PNG；无照片记录显示「去拍一张」占位，不再提供「预览无照片」开关。
- 分享卡片带手绘边框、胶带、爱心贴纸；公开分享请在导出 PNG 前自行确认内容。

**宝宝档案**

- 入口：桌面概览宝宝卡 / 设置里的宝宝行；手机宝宝卡 / 设置里的宝宝行与「添加宝宝」。
- 可编辑：头像（上传或内置小熊 / 小兔）、昵称、性别、血型、出生日期（自动算月龄）；关键图片（出生证明、疫苗本、医保卡…多张、带标题、点击放大 / 再点缩小）。
- 删除宝宝：二次确认，级联删除记录、里程碑、出牙、疫苗、关键图片、头像文件并写审计。
- 手机端档案层使用容器内两列布局（性别 / 血型并排、出生日期独占一行），无横向滚动条。

### Mock 数据（20 条）

截图使用一套独立的临时数据目录，不与真实数据混用：宝宝 **小满**（女，血型 O，出生 2026-08-20，月龄 4 个月），预置 22 剂疫苗 + 24 项里程碑模板，共 **20 条记录**（17 条普通记录 + 3 条身高体重，其中里程碑「会拍手」由里程碑接口记为 1 条记录）。

| # | 日期 | 时间 | 类型 | 标题 / 内容 | 备注详情 |
| --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-06 | 10:00 | 身高体重 | 身高 61.5 cm · 体重 6.4 kg | 儿保体检 · 生长曲线稳步上升 |
| 2 | 2026-12-13 | 10:00 | 身高体重 | 身高 63 cm · 体重 6.75 kg | 儿保体检 · 生长曲线稳步上升 |
| 3 | 2026-12-15 | 21:10 | 睡眠 | 睡眠 9 小时 20 分钟 | 21:10 – 06:30 · 夜睡 · 起夜 2 次 |
| 4 | 2026-12-16 | 12:30 | 睡眠 | 睡眠 1 小时 10 分钟 | 12:30 – 13:40 · 小睡 · 起夜 0 次 |
| 5 | 2026-12-16 | 20:50 | 睡眠 | 睡眠 10 小时 0 分钟 | 20:50 – 06:50 · 夜睡 · 起夜 1 次 |
| 6 | 2026-12-17 | 07:40 | 喂养 | 配方奶 150 ml | 内容：配方奶 150 ml |
| 7 | 2026-12-17 | 10:30 | 睡眠 | 睡眠 0 小时 50 分钟 | 10:30 – 11:20 · 小睡 · 起夜 0 次 |
| 8 | 2026-12-17 | 14:00 | 拉便 | 拉便 | 黄色软便，状态不错 |
| 9 | 2026-12-17 | 16:20 | 备注 | 第一次翻身 | 趴着玩的时候自己翻过来了，全家鼓掌！ |
| 10 | 2026-12-18 | 09:00 | 喂养 | 辅食 南瓜米糊 | 内容：南瓜米糊 6 勺 |
| 11 | 2026-12-18 | 13:10 | 睡眠 | 睡眠 0 小时 50 分钟 | 13:10 – 14:00 · 小睡 · 起夜 0 次 |
| 12 | 2026-12-18 | 21:00 | 睡眠 | 睡眠 9 小时 50 分钟 | 21:00 – 06:50 · 夜睡 · 起夜 1 次 |
| 13 | 2026-12-19 | 07:30 | 拉便 | 拉便 | 黄色软便，量不多 |
| 14 | 2026-12-19 | 12:40 | 喂养 | 配方奶 160 ml | 内容：配方奶 160 ml |
| 15 | 2026-12-19 | 16:00 | 里程碑 | 会拍手（8 月龄项目） | 听到儿歌会跟着拍手，节奏感不错！（示例图 `balloon`） |
| 16 | 2026-12-19 | 21:30 | 睡眠 | 睡眠 9 小时 30 分钟 | 21:30 – 07:00 · 夜睡 · 起夜 2 次 |
| 17 | 2026-12-20 | 07:20 | 喂养 | 母乳 150 ml | 内容：亲喂 15 分钟 |
| 18 | 2026-12-20 | 10:30 | 睡眠 | 睡眠 0 小时 45 分钟 | 10:30 – 11:15 · 小睡 · 起夜 0 次 |
| 19 | 2026-12-20 | 13:20 | 身高体重 | 身高 64.5 cm · 体重 7.1 kg | 儿保体检 · 生长曲线稳步上升 |
| 20 | 2026-12-20 | 21:00 | 睡眠 | 睡眠 9 小时 40 分钟 | 21:00 – 06:40 · 夜睡 · 起夜 1 次 |

---

## 功能一览

### AI 与语音转文字（DeepSeek）

- 供应商固定 **DeepSeek**，Key 在「设置 → 设备命名与 AI」填写并点「测试」；Key 存在 `settings` 表（不写入导出包 / 备份不受影响）。
- 测试按钮右侧两盏能力灯：**对话解析**、**语音转文字**。灰色 = 未测试，绿色 = 满足，红色 = 不满足并显示原因（Key 无效 / 余额不足 / 外网不通等）；未填 Key 时明确提示不可用并引导去设置。
- 手机端 AI 帮记：底部悬浮圆按钮 → 全屏 AI 层。支持按住说话（16 kHz 单声道 WAV，上传后不保存音频）或直接输入；**语音转写完成或停止输入约 1.4 秒后自动整理**，无需手动点按钮；草稿逐条带勾选框（默认全选）；支持 喂养 / 睡眠 / 拉便 / 身高体重 / 备注 5 类；保存后来源标记「AI 帮记」。
- 服务端代理转发：`/api/ai/transcribe` → `{DEEPSEEK_BASE_URL}/v1/tools/asr`；`/api/ai/parse` → `{DEEPSEEK_BASE_URL}/chat/completions`（默认模型 `deepseek-flash`，可在 `.env` 改）。

### 数据与备份

| 能力 | 说明 |
| --- | --- |
| 导出（数据迁移） | 全部宝宝或单个宝宝 → `宝宝成长记-导出-<日期>.zip`：`manifest.json` + `data.json` + `media/`，保留原 id，永久不含 AI Key。 |
| 导入（导出包） | 按 id 合并：本机没有的新增，已有按冲突策略 **跳过已有 / 覆盖已有**；导入前自动全量备份；结果统计新增 / 覆盖 / 跳过。 |
| 全量备份 | 每日 03:00 自动 + 手动「立即备份」：SQLite `VACUUM INTO` 一致性快照 + 全部媒体 + `manifest.json`；保留最近 3 份，更旧自动清理。**文件名带备份时间**：`backup-2026-12-20_00-16-05.zip`（兼容旧命名 `backup-20261219-232719.zip`）。 |
| 备份列表 | 桌面「数据管理」页 / 手机「设置 → 数据管理与备份」：下载、恢复（先自动备份当前数据再整库替换）、删除（同时删除 zip 与元数据，写审计）。 |
| 导入（备份包） | `/api/import` 自动识别：带 `app.db` 的备份 zip 直接整库恢复（等价于「恢复」），恢复前自动备份当前数据；导出包仍按 id 合并。 |
| 恢复前快照 | 手动恢复、导入备份包、导入迁移包前都会生成一份全量备份，占用 3 份保留名额，可在备份列表切回或删除。 |
| 不再有独立「备份状态」页 | 备份状态与列表全部合并进「数据管理」；概览页只保留状态摘要与「数据管理与备份」入口。 |

### 数据存储与删除规则

- **数据库**：SQLite（WAL），`data/app.db`（Docker 内 `/app/data/app.db`）；首次启动自动建表，**首次为空库、无示例数据**；新建宝宝自动带 22 剂疫苗默认清单和 24 项里程碑模板。
- **表**：`babies`、`baby_docs`、`media`、`records`、`milestones`、`teeth_records`、`vaccines`、`devices`、`audit_logs`、`settings`。`records` 部分唯一索引 `idx_records_ms_ref(type='milestone', ref_id)` 保证同一里程碑只记一次；`idx_audit_time`、`idx_records_baby_date_time` 加速查询。
- **设备识别**：`proxy.ts` 首次访问分配 `bg_did` Cookie；`devices` 表按设备保存设置里的设备名称（未命名显示「未命名设备」）。
- **媒体文件**：`data/media/<媒体id>.<扩展名>`；浏览器上传前 canvas 压缩 JPEG（长边 ≤ 2048、质量 0.85 起、≤ 5 MB），服务端接受 JPG / PNG / WebP / GIF ≤ 8 MB。
- **删除即清理**：删除记录 / 换图 / 移除照片 / 删除档案图片 / 删除里程碑项目 / 删除宝宝时，服务端检查媒体引用，无引用则同时删除数据库行与磁盘文件。
- **无登录**：内网信任网络设计；暴露到内网之外请由反向代理做鉴权。

---

## 本地开发

要求 **Node.js ≥ 24**（内置 `node:sqlite`，无需安装数据库）。

```powershell
cd 'BabyNote'
npm install
npm run dev            # http://localhost:3000
```

- 常用脚本：`npm run dev`、`npm run build`、`npm run start`、`npm run typecheck`。
- 首次运行在项目下创建 `data/`（已 gitignore）：`app.db`、`media/`、`backups/`、`tmp/`。
- 手机真机调试：`http://<电脑 WLAN IP>:3000/`；`allowedDevOrigins` 已放行局域网地址。摄像头 / 麦克风需要 HTTPS，长期使用走 Docker + Caddy。
- 本机开发调试完请关闭 `npm run dev` 进程；NAS 上是生产独立服务，不受本地开关影响。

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

目录自带 `Dockerfile`、`docker-compose.yml`、`Caddyfile`、`.env.example`、`docker-compose.nas.yml`、`Caddyfile.nas`。

镜像特点：多阶段构建、Next standalone 输出；运行阶段基于 `alpine:3.25` + 只拷贝 `node` 可执行文件（不再带 npm / yarn）；非 root（uid 1001）；`/app/data` 数据卷；内置 `HEALTHCHECK`（`/api/health`）；`TZ=Asia/Shanghai`；纯 JS + Node 内置 SQLite，amd64 / arm64 可构建。

### 方案 A：公网域名 / DDNS —— 自动 HTTPS

手机要用摄像头、麦克风必须有 HTTPS。Caddy 自动向 Let's Encrypt 申请证书（80/443 需能从公网访问）。

```bash
cp .env.example .env
# 编辑 .env：SITE_ADDRESS=baby.example.com
docker compose up -d --build
```

### 方案 B：只有内网 —— `tls internal` 自签

1. `.env` 里 `SITE_ADDRESS=baby.lan`（内网 DNS 指向 NAS）。
2. `Caddyfile` 站点块加一行 `tls internal`。
3. `docker compose up -d --build` 后导出根证书并**在手机 / 电脑安装并信任**：
   ```bash
   docker compose exec caddy cat /data/caddy/pki/authorities/local/root.crt > caddy-root.crt
   ```
   iOS：安装描述文件后到「设置 → 通用 → 关于本机 → 证书信任设置」打开完全信任；Android：设置 → 安全 → 加密与凭据 → 安装证书 → CA 证书。
4. 手机访问 `https://baby.lan`。

### 方案 C：已有反向代理 / 只在内网 HTTP

注释掉 compose 里的 `caddy`（或 `docker compose up -d app`），取消 `app` 的 `ports: "3000:3000"`；由现有反代把 HTTPS 指向 `app:3000`，鉴权也在反代上做。HTTP 下除麦克风 / 摄像头外功能正常。

### 数据卷与迁移

- 默认命名卷 `bg_data:/app/data`；也可改 `./data:/app/data`（目录需允许 uid 1001 写入）。
- 升级：`docker compose up -d --build`，数据不受影响。搬家：拷贝 `app.db` + `media/` + `backups/`，或用应用内「导出 / 导入」。
- 反代下客户端 IP 取 `X-Forwarded-For`，审计记录真实访问 IP。

---

## NAS 部署（selfhosted · 127.0.0.1）

已部署一版：`deploy/baby-growth-diary`（`docker-compose.yml` + `Caddyfile.nas` + `data/` + `caddy-data/` + `caddy-config/`），容器以 NAS 用户 `uid 1000` 运行，数据挂载 `./data`。

- **访问链接**：<http://127.0.0.1:3001>（HTTP）｜<https://127.0.0.1:3444>（Caddy 自签 HTTPS，手机调用摄像头 / 麦克风用这个）
- 根证书：本机 `caddy-root.crt`（从容器导出：`docker exec baby-growth-diary-caddy cat /data/caddy/pki/authorities/local/root.crt`）
- 更新流程（镜像在开发机构建后导入）：

```powershell
cd 'BabyNote'
docker build -t baby-growth-diary:latest .
docker save baby-growth-diary:latest | ssh nas "docker load"
scp docker-compose.nas.yml nas:deploy/baby-growth-diary/docker-compose.yml
scp Caddyfile.nas nas:deploy/baby-growth-diary/Caddyfile.nas
ssh nas "cd deploy/baby-growth-diary && docker compose up -d"
```

- 内存实测（Linux 6.18 / Debian 12 容器，载入现有数据并访问桌面端、手机端、API 后）：应用容器 Docker stats 约 **43–56 MiB**（cgroup 当前 47–52 MB，峰值 75 MB；进程 VmRSS 约 100–105 MiB，11 线程）；Caddy 容器约 **11–31 MiB**；合计约 57–87 MiB，占 NAS 7.5 GiB 内存约 1%。
- 应用 HTTP 端口 `3001`，Caddy HTTPS 端口 `3444`（不与 NAS 上已有的 80/443/3000/3443/8443 冲突）。

---

## 性能与体积（2026-12-19 实测）

同机 Windows 11 + Chrome DevTools 回环，生产版 standalone 服务：

| 指标 | 优化前 | 优化后 | 变化 |
| --- | --- | --- | --- |
| 桌面端首屏 JS（压缩后传输） | 185 KB | 177 KB | −4% |
| 桌面端首屏 JS（解压后） | 627 KB | 580 KB | −8% |
| 桌面端 / 手机端首屏 JS（原始，不含 noModule polyfill） | 629 KB | 563 / 540 KB | −11% / −14% |
| `/api/state` 首屏响应 | 10.8 KB（含 500 条审计） | 9.4 KB（审计独立） | 审计改为按需 `/api/audit` |
| 应用层 Docker 镜像层（压缩） | 11.6 MB | 3.0 MB | **−74%** |
| Docker 镜像总大小（压缩层合计） | 74.4 MB | 57.1 MB | **−23%**（NAS overlay2 未压缩显示 156 MB） |

做了什么：

- **按需加载**：桌面 / 手机的记录表单、详情、里程碑弹窗、宝宝档案、图表、AI 层、分享层、导入导出、审计、AI Key 输入等用 `next/dynamic` 拆成异步 chunk，只在打开对应界面时下载；手机端统计页切到「统计」时才渲染。
- **审计日志按需**：`/api/state` 不再携带最近 500 条审计；新增 `/api/audit`，进入审计页 / 打开审计层才请求；新增 `idx_audit_time`、`idx_records_baby_date_time` 索引。
- **Docker 运行层瘦身**：`alpine:3.25` + 只拷贝 `node` 可执行文件 + `libstdc++ / tzdata / ca-certificates`；构建阶段删除 standalone 里不用的 `sharp / @img / semver / detect-libc` 与 `capsize-font-metrics.json`。
- **为什么没到「减半 + 50 倍」**：Node 24 单个可执行文件压缩后约 49 MB，占新镜像 57 MB 的 86%，低于 50 MB 需要更换运行时；生产版本机 FCP 约 50–80 ms、load 约 60–90 ms，已接近浏览器解析 React/Next 运行时（约 420 KB 压缩后）的下限。保持 Next.js + React 与功能不变的前提下，这两个目标不可达；没有虚报，真实数字如上。

---

## 项目结构

```
BabyNote/
├─ Dockerfile / docker-compose.yml / Caddyfile / .env.example / .dockerignore
├─ docker-compose.nas.yml / Caddyfile.nas     selfhosted NAS 部署（HTTP 3001 + 自签 HTTPS 3444）
├─ next.config.mjs             Next 配置（standalone 输出、poweredByHeader=false、局域网 dev 放行）
├─ docs/screenshots/           README 界面截图（桌面 / 手机 × 时间线 / 统计 / 分享卡片）
├─ src/
│  ├─ proxy.ts                 设备入口服务端重定向：/ 按 UA 307 到 /desktop 或 /mobile（?to= 强制）
│  ├─ instrumentation.ts       启动每日备份调度（每天 03:00 后首次运行触发，保留 3 份）
│  ├─ app/
│  │  ├─ layout.tsx            根布局（主题启动脚本 + ThemeProvider + viewport-fit + 全局样式）
│  │  ├─ globals.css           tokens + 共用组件样式（胶囊日期 / 下拉、AI 能力灯、光箱、档案、疫苗、动效）
│  │  ├─ page.tsx + gate.css   `/` 兜底入口（Mac / iPad 等按触屏 + 屏宽判断）
│  │  ├─ desktop/              `/desktop` 工作台（page.tsx + desktop.css）
│  │  ├─ mobile/               `/mobile` 手机端（page.tsx + mobile.css）
│  │  └─ api/                  REST API（Node runtime）：
│  │     ├─ state              首屏聚合（宝宝列表、当前宝宝详情、记录、备份列表、设置；不含审计）
│  │     ├─ audit              审计日志按需读取（最近 500 条）
│  │     ├─ babies / babies/[id] / babies/[id]/docs / babies/[id]/milestones   档案、关键图片、里程碑项目
│  │     ├─ docs/[id] / records / records/[id] / milestones/[id] / milestones/[id]/record / teeth / teeth/[id]
│  │     ├─ vaccines / vaccines/[id]           疫苗增删改 / 完成 / 取消完成 / 改完成日期
│  │     ├─ media / media/[id]                 图片上传读取（immutable 缓存）
│  │     ├─ export / import                   导出迁移包；导入自动识别迁移包 / 全量备份包
│  │     ├─ backups / backups/[name]           备份列表 / 立即备份；下载、删除（DELETE）
│  │     ├─ restore                            从服务器备份列表整库恢复（恢复前自动备份）
│  │     ├─ settings / settings/ai-key / settings/ai-test / ai/transcribe / ai/parse / health
├─ src/components/
│  ├─ BabyProfile.tsx / AiKeyField.tsx / Lightbox.tsx / Charts.tsx / ToothPanel.tsx
│  ├─ VaccineBrief.tsx         统计区「疫苗接种情况」三条组件
│  ├─ DatePickButton.tsx       整块可点日期按钮（透明 date 输入 + showPicker）
│  ├─ PillSelect.tsx           手绘胶囊下拉（appearance:none + 主题感知箭头）
│  ├─ WidgetTools.tsx          统计小组件 ↑↓ 排序按钮
│  ├─ Dialog.tsx / Icon.tsx / ThemeProvider.tsx / ThemeSeg.tsx / Toasts.tsx
│  ├─ desktop/                 RecordDialog、RecordDetailDialog、MilestoneDialogs、ShareCardDialog（分享窗口）
│  └─ mobile/                  FormLayer、AiLayer、Layers（数据管理与备份 / 里程碑管理 / 分享 / 详情 / 审计）
└─ src/lib/
   ├─ data.ts                  类型、常量、疫苗排序、日期 / 年龄工具、审计筛选
   ├─ templates.ts             里程碑与免疫规划疫苗默认清单
   ├─ api-types.ts / client-api.ts / upload-client.ts / recorder.ts / share-png.ts / stats-client.ts
   ├─ timeline.ts              时间线搜索（时间 / 日期 / 分类 / 模糊）、排序、按日期分组
   ├─ useIncrementalLimit.ts   列表动态加载（IntersectionObserver 增量渲染）
   ├─ useWidgetOrder.ts        统计小组件人工排序（localStorage 持久化）
   └─ server/                  db.ts（SQLite 连接 / 表结构 / 索引 / 设备名）、state.ts、ai.ts（DeepSeek）、
                               backup.ts（全量备份 / 恢复 / 删除 / 每日调度）、transfer.ts（导出 / 导入）、
                               teeth.ts、scheduler.ts、http.ts
```

> 根目录的 `desktop.html` / `mobile.html` / `share-card.html` / `index.html` / `assets/` / `DESIGN.md` / 卫健委 PDF 是原始设计参照，运行时不依赖；`public/sw.js` 负责清理早期残留的旧 Service Worker 缓存。

---

## 常见问题

- **改了代码但浏览器还是旧界面**：`Ctrl+F5`；或 DevTools → Application → Service Workers 里 Unregister（本项目 `/sw.js` 也会自动清理旧 SW）。
- **手机打不开 / 跳错端**：访问 `http://<NAS或电脑IP>:端口/`，若被 Wi-Fi 路由缓存或特殊 UA 判错，用 `?to=mobile` / `?to=desktop` 强制。
- **手机不能拍照 / 录音**：必须是 HTTPS（或 localhost）。自签证书要在手机系统里信任根证书，否则浏览器禁用摄像头与麦克风。
- **AI 帮记提示不可用**：到「设置 → 设备命名与 AI」填 DeepSeek API Key 并点测试，看「对话解析」「语音转文字」两盏灯；红灯旁会写明原因。
- **恢复错了备份**：每次恢复前都会自动生成一份「恢复前自动备份」，在「数据管理 → 全量备份」列表里对那一份点「恢复」即可切回。
- **备份为什么只有 3 份**：保留策略为最近 3 份；需要长期留存的备份请点「下载」自行保存，之后可通过「导入」整库恢复。
- **导入时选错文件**：支持导出迁移包与全量备份包两种 zip；其他 zip 会提示「不是宝宝成长记导出的数据包或备份包」。

---

## 设计口径与边界

- 不再有视频上传：全站只支持照片；表单保留「用示例照片」（手绘示例插画）；不预置任何示例宝宝 / 示例记录。
- 原设计「今日」改为「记录」；新增日期切换、倒正序、记录详情、搜索与日期吸顶分隔、动态加载、疫苗 todo、宝宝档案、DeepSeek AI 帮记、SQLite 持久化、每日备份保留 3 份、五条件审计筛选。
- 导出 = 数据迁移（可按宝宝、按 id 合并 / 覆盖）；备份 = 定时 / 手动整库全量快照；两者都可导入。独立「备份状态」页已合并进「数据管理」。
- 设置图标为齿轮；所有分享按钮统一进入分享卡片窗口 / 全屏层，窗口不再提供「预览无照片」。
- 仍然不做：登录 / 注册 / 权限管理（反代负责）、头围、母乳左右与时长、哄睡方式、洗澡 / 抚触 / 趴卧、情绪、独立相册、成长日记、提醒、呕吐 / 吐奶、疫苗 / 健康之外的用药等。
