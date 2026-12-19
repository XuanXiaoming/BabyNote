# 宝宝成长记

> 一本摊在桌上的奶油色宝宝手账 · 家庭 NAS 自托管宝宝成长记录应用
> Next.js 16（App Router）+ React 19 + TypeScript + SQLite（Node 24 内置 `node:sqlite`）+ Docker / Caddy HTTPS

从 Open Design 的 HTML 原型（`desktop.html` / `mobile.html` / `share-card.html` / `index.html` + `assets/`）迭代而来，保留了原型的全部手绘童真视觉（2px 铅笔描边、不规则圆角、贴纸按钮、小熊 / 小兔吉祥物、低饱和暖黄 / 浅蓝 / 薄荷 / 珊瑚点缀、白天 / 黑夜 / 跟随系统三主题），并把数据、图片、备份、导入导出、语音转文字和 AI 帮记全部做成真实可用的功能。

---

## 功能一览

### 桌面端 `/desktop`
- **宝宝概览**：宝宝卡片（点击进入宝宝档案）、今日记录（可点开详情）、最近里程碑、备份状态、「新增记录」。
- **时间线**：**默认显示全部记录**（不再默认只显示今天）；顶部搜索工具一行摆放：搜索框（最左，支持时间 `08:30` / `8`、日期 `12-19` / `12月`、分类 `喂养` 以及标题备注模糊子序列匹配，空格分隔多关键词取交集）、日期筛选（显示 `2026年12月19日`，不带星期；默认「全部日期」，**点按钮任意位置都会弹出日历**，可一键清除）、分类下拉（默认「全部分类」，与日期按钮同为手绘胶囊样式，去掉浏览器默认外观）、排序（时间倒序 / 正序，默认倒序，放最右）。结果**按日期分隔**，分隔条在列表区内**吸顶**，下一天的分隔条滚到顶部时替换当前吸顶日期；**动态加载**（先渲染 40 条，滚到底部自动追加，也可点「加载更多」）。表格 / 卡片两种视图；**列表区内部滚动并保留滚动条**，页头、工具条固定不动。点击任意记录打开「记录详情」弹窗（大图、完整备注），可编辑、删除或**分享**；详情里的「分享」会跳转到独立的「分享卡片」窗口（3:4 / 1:1 预览并保存 PNG）。
- **新增 / 编辑记录**：喂养 / 睡眠 / 拉便 / 身高体重 / 出牙 / 里程碑 / 备注 7 类贴纸切换；睡眠自动算时长（跨夜 +24h）、起夜步进器；出牙 20 颗乳牙圆形牙弓（点未长出的牙选中 / 取消，可多颗同时记录并自动编号，已长出的可改日期 / 删除，删除后自动重排）；照片真实压缩上传（≤ 5 MB）；保留「用示例照片」。
- **统计图表**（全部来自真实记录）：身高曲线、体重曲线分开两张图；**睡眠作息时间轴**（每行一天，12:00 → 次日 12:00，蓝条夜间睡眠、黄条小睡、右侧「起夜 N 次 / 整夜觉」）；喂养次数、排便次数（最近 7 天）；里程碑时间线；顶部新增**疫苗接种情况组件**（只显示三条：上次接种的疫苗、即将接种的两支疫苗及计划接种时间与「还有 N 天 / 已逾期 N 天」）。**小组件支持人工排序**：每张卡片标题右侧有 ↑ ↓ 按钮，可把任意小组件上移 / 下移，顺序保存在本机 `localStorage`（`bg_stats_order_desktop_v1`），刷新后保持。没有数据时给出空状态提示。
- **里程碑**：每个宝宝一份固定项目清单（新建宝宝默认带卫健委《0-6 岁儿童发育行为评估表》社交行为列 24 项）；每个项目只能记录一次（服务端在同一事务内校验 + 数据库唯一索引 `idx_records_ms_ref` 兜底，保存按钮防连点，并发 / 重复提交只会成功一次，启动时自动清理历史重复记录）；仅支持照片；项目可增删改（同名拒绝，删除已记录项目会连同它的记录与照片文件一起删除）；详情页可按 3:4 / 1:1 预览分享卡片并**保存为 1080px 宽的 PNG**。
- **疫苗接种**（侧栏位于「时间线」与「统计图表」之间）：新宝宝默认带《国家免疫规划疫苗儿童免疫程序》22 剂次清单；未完成按「计划接种日期与今天的时间差」由近到远排在上面（并标注已逾期天数），已完成按完成日期倒序排在下面；可添加 / 编辑 / 删除（二次确认）、点击 ✓ 完成或取消完成、修改已完成项的完成日期。
- **数据管理**：**导出 zip**（全部宝宝或仅某一个宝宝；格式 `manifest.json` + `data.json` + `media/`，永久不含 AI Key）；**导入 zip**（真实上传、按 id 合并、跳过 / 覆盖两种冲突策略、导入前自动备份、结果统计）。
- **审计日志**：服务端对每次写操作（新增 / 编辑 / 删除 / 导入 / 导出 / 备份 / 恢复 / 完成疫苗 / 修改档案等）自动记账，含时间、设备 ID / 设备名、IP、操作、对象、摘要、来源；支持**日期、设备、操作、对象、来源 5 个条件**单独或联合（取交集）筛选。
- **备份状态**：每日 03:00 自动全量备份 + 手动「立即备份」；备份 = SQLite 一致性快照（`VACUUM INTO`）+ 全部图片 + manifest；**只保留最近 3 份**，更旧的自动删除；可下载、可从任意备份恢复（恢复前自动把当前数据快照一份，再全量替换数据库与图片目录）。
- **设置**：宝宝管理（切换 / 进入档案 / 添加）、设备命名（每台设备各自保存，只影响这台设备写出的审计日志）、DeepSeek API Key（测试按钮 + 右侧能力指示灯）、主题、数据快捷入口。

### 手机端 `/mobile`
- 真机访问时**全屏铺满**（无手机壳、无假状态栏），刘海 / 手势区用 `env(safe-area-inset-*)` 适配；电脑上打开保留带手机壳的原型预览（`?frame=0` 强制真机模式、`?frame=1` 强制手机壳预览）。
- **记录**（原「今日」）：
  - 顶部精简宝宝卡片（点击进入宝宝档案，右上角切换宝宝；**不再展示体重 / 身高 / 乳牙三格数据**，把显示区让给下方时间线）；**右上角按钮为「设置」齿轮**。
  - 查找工具：只做**日期**（整块可点的日期胶囊，默认「全部日期」，点击任意位置弹日历，可清除）与**分类**（手绘胶囊下拉：全部分类 / 喂养 / 睡眠 / 拉便 / 身高体重 / 出牙 / 里程碑 / 备注）查询；**默认显示全部记录**，按日期分隔、分隔条吸顶，同样动态加载（每批 30 条，滚到底自动追加）。右侧保留「时间倒序 / 时间正序」切换（默认倒序）。
  - 时间线向下滚动超过 360px 后，在右下角 AI 帮记按钮上方出现「回到顶部」圆形按钮，点击平滑滚回顶部；**AI 帮记按钮改为纯图标圆形按钮**（保留图标，去掉文字）。
  - 时间线条目整卡可点，打开**记录详情层**：查看完整内容与大图；底栏等宽的「编辑」「删除这条记录」；点「编辑」可修改备注内容、更换 / 移除 / 使用示例照片；右上角「分享」跳转到全屏「分享卡片」窗口（3:4 / 1:1 预览，保存为真实 PNG；已去掉「预览无照片」切换，无照片记录直接显示「去拍一张」占位）。
  - 底部 Tab 顺序：**记录、里程碑、＋、疫苗、统计**（原右上角疫苗按钮与底栏「设置」换位）；疫苗 Tab 带待接种数量角标；底栏高度与内部按钮一致（54px + 安全区），中央「+」相对屏幕位置和大小不变。
- **记录表单**（底部「+」）：7 类记录；照片真实压缩上传，不保存视频；出牙牙位图与桌面端同一套交互。
- **AI 帮记**：见下方「AI 与语音转文字」。未填写 API Key 时明确提示不可用并引导去设置。
- **里程碑 / 疫苗 / 统计**：与桌面端同一套数据和图表；「疫苗」页为只读清单（点 ○ 完成 / 点 ✓ 取消完成，不能增删改）；「统计」页同样有疫苗接种情况组件（三条），所有小组件都带 ↑ ↓ 人工排序按钮，顺序保存在本机 `localStorage`（`bg_stats_order_mobile_v1`）。
- **设置**（记录页右上角齿轮进入）：宝宝管理、设备命名、DeepSeek API Key（同样带能力指示灯）、主题、备份状态（立即备份 / 下载）、导入导出、审计日志（五条件筛选）。

### AI 与语音转文字（DeepSeek）
- 供应商固定为 **DeepSeek**，Key 由用户在「设置 → 设备命名与 AI」填写并点「测试」：
  - 未填写时提示「AI 帮记与语音转文字暂不可用」，手机端点 AI 帮记会看到说明与「去设置填写 Key」。
  - 测试按钮右侧是 API 需要满足的两项能力：**对话解析**、**语音转文字**——未测为灰色字，满足变绿，不满足变红；失败的详细原因显示在下方。
  - Key 只保存在本机 SQLite，不会下发到浏览器，也不会写进导出包（备份 zip 含整库，请妥善保管备份文件）。
- **语音转文字**：手机 / 电脑点麦克风开始录音（浏览器采集 PCM 并编码为 16kHz 单声道 16-bit WAV，最长约 118 秒）→ 再点结束 → 上传到 `/api/ai/transcribe`，服务端在内存中转给 DeepSeek `POST /v1/tools/asr`（≤ 8 MB、≤ 120 秒）→ 返回文字，**音频不落盘、不保存**。
- **自动整理**：转写完成或修改文字停顿约 1.4 秒后自动调用对话模型（`/chat/completions`，默认模型 `deepseek-flash`，可用环境变量 `DEEPSEEK_MODEL` 覆盖）整理成结构化草稿；不需要手动点「帮我整理」。界面会提醒先核对转写文字。
- **草稿确认**：草稿逐条带勾选框（默认全选），可只保存需要的；支持 喂养（品类 / 奶量 / 内容）、睡眠（起止 / 小睡或夜睡 / 起夜次数）、拉便、身高体重、备注 5 类，不出出牙和里程碑。保存后来源标记为「AI 帮记」。
- 解析失败 / 服务不可用时可「重新输入」或「改为备注保存」，内容不丢。
- 注意：麦克风与摄像头需要**安全上下文**——请通过 HTTPS（Caddy）访问；DeepSeek ASR 按音频时长计费（刊例约 ¥0.78/小时，以官网为准）。

### 宝宝档案页
- 入口：桌面端点「宝宝概览」里的宝宝卡片、或设置里的宝宝行 / 档案按钮；手机端点记录页的宝宝卡片；设置与顶栏的「添加宝宝」也进入同一页面（新建模式）。
- 可编辑：头像（上传照片，或选内置小熊 / 小兔涂鸦）、昵称、性别、出生日期（年龄自动按出生日期计算）、血型（A / B / AB / O / 未知）。
- **关键图片**：出生证明等图片可多张上传，每张带可编辑标题；**点击图片全屏放大，再点图片或空白处缩小**（Esc 也可关闭）；删除图片时数据库记录与磁盘图片文件一起删除。
- 底部危险区可删除宝宝（二次确认，级联删除其记录、里程碑、出牙、疫苗、关键图片、头像文件，并写审计）。

### 数据存储与删除规则
- **数据库**：SQLite（WAL 模式），文件 `data/app.db`（Docker 内 `/app/data/app.db`），首次启动自动建表，**首次启动为空库，没有任何示例数据**；添加第一个宝宝后自动带 22 剂疫苗默认清单和 24 项里程碑模板。
- **表**：`babies`、`baby_docs`、`media`、`records`、`milestones`、`teeth_records`、`vaccines`、`devices`、`audit_logs`、`settings`。浏览器首次访问时由 `proxy.ts` 分配 `bg_did` Cookie 作为设备标识，`devices` 表按设备保存设置里的设备名称（未命名时审计显示「未命名设备」）。`records` 上有部分唯一索引 `idx_records_ms_ref(type='milestone', ref_id)`：同一个里程碑项目只允许一条记录。
- **媒体文件**：`data/media/<媒体id>.<扩展名>`；浏览器上传前用 canvas 压缩为 JPEG（长边 ≤ 2048、质量 0.85 起、≤ 5 MB），服务端只接受 JPG / PNG / WebP / GIF 且 ≤ 8 MB。
- **删除即清理**：删除记录 / 编辑换图 / 移除照片 / 删除档案图片 / 删除里程碑项目 / 删除宝宝时，服务端会检查媒体是否仍被引用，无引用则同时删除数据库行与磁盘文件。
- **备份文件**：`data/backups/backup-YYYYMMDD-HHmmss.zip`（+ 同名 `.json` 元数据），最多 3 份。
- **无登录**：按设计口径，内网信任网络、无需登录 / 注册 / 权限管理；暴露到内网之外请用反向代理做鉴权（见部署）。

---

## 本地开发

要求 **Node.js ≥ 24**（使用内置 `node:sqlite`，无需安装数据库）。

```powershell
cd 'BabyNote'
npm install
npm run dev            # http://localhost:3000
```

也可以不切目录：`npm --prefix '<项目路径>' run dev`。

- 首次运行会在项目下创建 `data/`（已加入 `.gitignore`）：`app.db`、`media/`、`backups/`、`tmp/`。
- 常用检查：`npm run typecheck`。
- 生产构建：`npm run build && npm run start`。
- 手机真机调试：`http://<电脑WLAN IP>:3000/`（开发服务器监听所有网卡，`allowedDevOrigins` 已放行局域网地址）。手机摄像头 / 麦克风要 HTTPS，真机长期使用请走下面的 Docker + Caddy。

### 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `DATA_DIR` | `<项目>/data`（Docker 内 `/app/data`） | SQLite、媒体、备份存放目录 |
| `TZ` | 系统时区（镜像内 `Asia/Shanghai`） | 影响“今天”、每日备份等 |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | 可指向兼容网关调试 |
| `DEEPSEEK_MODEL` | `deepseek-flash` | 对话整理模型 |
| `PORT` / `HOSTNAME` | `3000` / `0.0.0.0` | Next 监听地址 |

---

## Docker 部署（推荐）

前置：已安装 Docker 与 Docker Compose v2+。目录里已带 `Dockerfile`、`docker-compose.yml`、`Caddyfile`、`.env.example`。

镜像特点：多阶段构建、Next standalone 输出、非 root（uid 1001）运行、`/app/data` 数据卷、内置 `HEALTHCHECK`（`/api/health`）、`TZ=Asia/Shanghai`；纯 JS + Node 内置 SQLite，amd64 / arm64 均可构建。

### 1. 方案 A（推荐）：有公网域名 / DDNS 指向 NAS —— 自动 HTTPS

手机要用摄像头、麦克风必须有 HTTPS。Caddy 会自动向 Let's Encrypt 申请证书（需要 80/443 能从公网访问到这台 NAS）。

```bash
cp .env.example .env
# 编辑 .env：SITE_ADDRESS=baby.example.com（你的域名）
docker compose up -d --build
```

完成后访问 `https://baby.example.com/`，手机自动进入 `/mobile`，电脑进入 `/desktop`。

### 2. 方案 B：只有内网 —— `tls internal` 自签

1. `.env` 里 `SITE_ADDRESS=baby.lan`（路由器 / 内网 DNS 把这个名字指向 NAS）。
2. 编辑 `Caddyfile`，在站点块里加一行 `tls internal`：
   ```
   {$SITE_ADDRESS:localhost} {
       tls internal
       encode zstd gzip
       reverse_proxy app:3000
   }
   ```
3. `docker compose up -d --build` 后导出根证书并**在手机安装并信任**（否则浏览器会判定不安全，摄像头 / 麦克风会被禁用）：
   ```bash
   docker compose exec caddy cat /data/caddy/pki/authorities/local/root.crt > caddy-root.crt
   ```
   - iOS：把 `caddy-root.crt` 传到手机安装描述文件，再到「设置 → 通用 → 关于本机 → 证书信任设置」打开完全信任。
   - Android：设置 → 安全 → 加密与凭据 → 安装证书 → CA 证书。
4. 手机访问 `https://baby.lan`。电脑上也需安装同一张根证书。

### 3. 方案 C：已有反向代理 / 只在内网 HTTP 用

- 注释掉 `docker-compose.yml` 里的 `caddy` 服务（或 `docker compose up -d app` 只启动应用），取消 `app` 的 `ports: - "3000:3000"` 注释。
- 用你的 Nginx / Caddy / 群晖反向代理把 HTTPS 指向 `app:3000`；鉴权（Basic Auth 等）也在反代上做——应用本身无登录。
- HTTP 下除麦克风 / 摄像头外其余功能都正常。

### 数据卷与迁移

- 默认使用命名卷 `bg_data` 挂载到容器 `/app/data`（非 root 可直接写）。想直接落到宿主机目录，可改用 `./data:/app/data`（确保目录允许 uid 1001 写入，例如 `chown -R 1001:1001 ./data`）。
- 升级只需 `docker compose up -d --build`，数据在卷里不受影响（表结构启动时自动维护）。搬家时拷贝整个 `app.db` + `media/` + `backups/`，或用应用内「导出 zip / 导入 zip」。
- 反向代理下客户端 IP 来自 `X-Forwarded-For`，审计日志记录的就是真实访问 IP。

---

## 项目结构

```
.
├─ Dockerfile / docker-compose.yml / Caddyfile / docker-compose.nas.yml / Caddyfile.nas / .env.example / .dockerignore
├─ next.config.mjs             Next 配置（standalone 输出、局域网 dev 放行、隐藏 Next 浮标）
├─ src/
│  ├─ proxy.ts                 设备入口服务端重定向：访问 / 时按 UA 跳到 /desktop 或 /mobile（?to= 强制）
│  ├─ instrumentation.ts       启动每日备份调度（每天 03:00 后首次运行触发，保留 3 份）
│  ├─ app/
│  │  ├─ layout.tsx            根布局（主题启动脚本 + ThemeProvider + viewport-fit/theme-color + 全局样式）
│  │  ├─ globals.css           设计变量（tokens）+ 跨页面共用组件样式（日期控件、AI 能力灯、光箱、档案、疫苗…）
│  │  ├─ page.tsx  gate.css    `/` 设备入口：服务端 `src/proxy.ts` 按 UA 直接 307 到 `/mobile` 或 `/desktop`，Mac/iPad 等再由本页客户端按触屏 + 屏宽判断（?to= 强制）
│  │  ├─ desktop/              `/desktop` 桌面端工作台（page.tsx + desktop.css）
│  │  ├─ mobile/               `/mobile` 手机端（page.tsx + mobile.css，真机全屏 / 桌面手机壳预览）
│  │  └─ api/                  REST API（全部 Node runtime）：
│  │     ├─ state              聚合读取（宝宝列表、当前宝宝详情、记录、备份、设置；不含审计）
│  │     ├─ audit              审计日志按需读取（最近 500 条）
│  │     ├─ babies / babies/[id] / babies/[id]/docs / babies/[id]/milestones   宝宝档案与关键图片、里程碑项目
│  │     ├─ docs/[id]          档案图片改标题 / 删除（同时删图片文件）
│  │     ├─ records / records/[id]           记录增删改（含照片清理）
│  │     ├─ milestones/[id] / milestones/[id]/record   里程碑项目管理与记录
│  │     ├─ teeth / teeth/[id]               出牙记录（自动编号、重排、联动时间线）
│  │     ├─ vaccines / vaccines/[id]         疫苗增删改 / 完成 / 取消完成 / 改完成日期
│  │     ├─ media / media/[id]               图片上传与读取（immutable 缓存）
│  │     ├─ settings / settings/ai-key / settings/ai-test  设备名、DeepSeek Key、能力测试
│  │     ├─ ai/transcribe / ai/parse         语音转文字、文本→草稿
│  │     ├─ export / import                  导出 / 导入 zip
│  │     ├─ backups / backups/[name] / restore   备份列表、立即备份、下载、恢复
│  │     └─ health                           健康检查（Docker HEALTHCHECK）
│  ├─ components/
│  │  ├─ BabyProfile.tsx       宝宝档案页（桌面页面 / 手机全屏层共用）
│  │  ├─ AiKeyField.tsx        DeepSeek Key 输入 + 测试 + 对话解析 / 语音转文字 能力灯
│  │  ├─ Lightbox.tsx          图片放大光箱（点击放大，再点缩小）
│  │  ├─ Charts.tsx            折线 / 柱状 / 睡眠作息时间轴图表
│  │  ├─ ToothPanel.tsx        20 颗乳牙牙弓（桌面 / 手机共用）
│  │  ├─ Dialog.tsx / Icon.tsx / ThemeProvider.tsx / ThemeSeg.tsx / Toasts.tsx
│  │  ├─ DatePickButton.tsx / PillSelect.tsx   整块可点日期按钮（showPicker）与手绘胶囊下拉
│  │  ├─ WidgetTools.tsx      统计小组件上移 / 下移排序按钮
│  │  ├─ desktop/              RecordDialog（7 类记录表单）、RecordDetailDialog、MilestoneDialogs（选择 / 记录 / 管理 / 详情）、ShareCardDialog（分享卡片窗口）
│  │  ├─ VaccineBrief.tsx      统计区「疫苗接种情况」组件（上次接种 + 即将接种两支，共三条）
│  │  └─ mobile/               FormLayer、AiLayer、Layers（导入导出 / 里程碑管理 / 分享 / 记录详情 / 疫苗 / 审计）
│  └─ lib/
│     ├─ data.ts               类型、常量、疫苗排序、日期 / 年龄工具、审计筛选
│     ├─ templates.ts          里程碑与免疫规划疫苗默认清单
│     ├─ api-types.ts          接口 DTO
│     ├─ client-api.ts         浏览器 fetch 封装、下载工具
│     ├─ upload-client.ts      图片压缩 + 带进度的真实上传
│     ├─ recorder.ts           浏览器录音 → 16k 单声道 WAV 编码
│     ├─ share-png.ts          分享卡片 DOM → PNG 下载（html-to-image）
│     ├─ stats-client.ts       从真实记录计算统计图表数据
│     ├─ timeline.ts           时间线搜索（时间 / 分类 / 模糊）、排序、按日期分组
│     ├─ useIncrementalLimit.ts 列表动态加载（IntersectionObserver 增量渲染）
│     ├─ useWidgetOrder.ts     统计小组件人工排序（localStorage 持久化）
│     └─ server/               db.ts（SQLite 连接 / 表结构 / 模板 / 媒体清理）、state.ts、ai.ts（DeepSeek）、
│                              backup.ts（备份/恢复/每日调度）、transfer.ts（导出/导入）、teeth.ts、scheduler.ts、http.ts
├─ public/sw.js                自毁 Service Worker：清理此前别的项目在本机残留的旧 SW 与缓存
├─ data/                       运行时数据（已 gitignore；Docker 内是数据卷）
├─ desktop.html / mobile.html / share-card.html / index.html / assets/ / DESIGN.md   原始 Open Design 原型（仅作设计参照，运行时不依赖；原型的独立分享卡片模板 `share-card.html` 不再提供 Next 路由，应用内记录详情 / 里程碑详情的「分享」已包含同一套卡片）
└─ README.md
```

---

## 常见问题

- **页面打不开 / 报 `ENOENT ... package.json`**：`npm run dev` 要在项目目录执行，或用 `npm --prefix '<项目路径>' run dev`。
- **手机打不开、电脑能开**：确认同一 Wi-Fi；查电脑 WLAN 的 IPv4（`ipconfig`）；Windows 防火墙放行 Node 端口（`New-NetFirewallRule -DisplayName "Next.js Dev 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private`）。长期使用走 Docker + Caddy。
- **手机上麦克风 / 摄像头用不了**：必须是 HTTPS 且证书被手机信任（方案 A 自动证书最省事；方案 B 记得安装根证书）。
- **AI 帮记提示不可用**：到「设置 → 设备命名与 AI」填写 DeepSeek API Key 并点测试，看「对话解析」「语音转文字」两盏灯是否变绿；红灯旁会写明原因（Key 无效 / 余额不足 / 外网不通等）。
- **数据在哪？怎么带走？**：`data/app.db` + `data/media/` + `data/backups/`（Docker 为 `bg_data` 卷）。应用内「导出 zip」适合迁移到另一台机器；「备份」适合整库回滚。
- **改了代码但浏览器还是旧界面**：`Ctrl+F5`；或 DevTools → Application → Service Workers 里 Unregister（本项目的 `/sw.js` 也会自动清理旧 SW）。
- **原始原型文件**：`desktop.html` 等仍是设计初稿（里面的「【宝宝成长记】」占位、示例数据、模拟流程都保留原样），实际运行的是 Next.js 应用。

## 性能与体积（2026-12-19 实测）

在同机（Windows 11 + Chrome DevTools，本机回环）用生产版 standalone 服务测得：

| 指标 | 优化前 | 优化后 | 变化 |
| --- | --- | --- | --- |
| 桌面端首屏 JS（压缩后传输） | 185 KB | 177 KB | −4% |
| 桌面端首屏 JS（解压后） | 627 KB | 580 KB | −8% |
| 桌面端 / 手机端首屏 JS（原始，不含 noModule polyfill） | 629 KB | 563 / 540 KB | −11% / −14% |
| `/api/state` 首屏响应 | 10.8 KB（含 500 条审计） | 9.4 KB（不含审计） | 审计改为按需 `/api/audit` |
| 应用层 Docker 镜像层（压缩） | 11.6 MB | 3.0 MB | **−74%** |
| Docker 镜像总大小（压缩层合计） | 74.4 MB | 57.1 MB | **−23%**（NAS overlay2 未压缩显示 156 MB） |

做了什么：
- **按需加载**：桌面 / 手机的记录表单、详情、里程碑弹窗、宝宝档案、图表、AI 层、分享层、导入导出、审计、AI Key 输入等用 `next/dynamic` 拆成异步 chunk，只在打开对应界面时下载；手机端统计页在切到「统计」时才渲染。
- **审计日志按需**：`/api/state` 不再携带最近 500 条审计；新增 `/api/audit`，桌面进入审计页 / 手机点开审计层才请求。新增索引 `idx_audit_time`、`idx_records_baby_date_time`。
- **Docker 运行层瘦身**：运行阶段不再基于 `node:24-alpine` 整包，改为 `alpine:3.25` + 仅拷贝 `node` 可执行文件 + `libstdc++ / tzdata / ca-certificates`；构建阶段删除 standalone 里本应用不用的 `sharp / @img / semver / detect-libc` 与 `capsize-font-metrics.json`。
- **为什么总镜像不能减半**：Node 24 单个可执行文件压缩后约 49 MB，已占新镜像 57 MB 的 86%；50 MB 以下需要更换运行时，不再是 Node/Next。首屏耗时同理：生产版本机 FCP 约 50–80 ms、load 约 60–90 ms，已接近浏览器解析 React/Next 运行时（约 420 KB 压缩后）的下限，**「提速 50 倍」在保持 Next.js + React 与功能不变的前提下做不到**；能压缩的是应用自身代码与部署体积（见上表）。若后续愿意换技术栈（例如预编译静态前端 + 轻量 API）可再评估。

### NAS 部署（selfhosted 127.0.0.1）

仓库根目录附带 `docker-compose.nas.yml` 与 `Caddyfile.nas`：应用 HTTP 直连 `3001`，Caddy 自签 HTTPS `3444`；数据挂载 `./data`，容器以 NAS 用户 `uid 1000` 运行。镜像在开发机构建后导入：

```bash
docker build -t baby-growth-diary:latest .
docker save baby-growth-diary:latest | gzip | ssh nas "gunzip | docker load"
ssh nas 'mkdir -p deploy/baby-growth-diary/{data,caddy-data,caddy-config}'
scp docker-compose.nas.yml nas:deploy/baby-growth-diary/docker-compose.yml
scp Caddyfile.nas nas:deploy/baby-growth-diary/Caddyfile.nas
ssh nas 'cd deploy/baby-growth-diary && docker compose up -d'
```

- 访问：`http://127.0.0.1:3001`（HTTP）或 `https://127.0.0.1:3444`（自签证书，手机首次需信任 Caddy 根证书）。
- 迁移旧数据：开发机 `VACUUM INTO` 导出 `app.db` 快照，连同 `data/media/` 一起 `scp` 到 NAS 的 `data/` 即可。
- 内存实测（selfhosted，Linux 6.18 / Debian 12 容器，载入现有数据并访问桌面端 / 手机端 / API 后）：应用容器 Docker stats 约 **43–48 MiB**（cgroup 当前 47–52 MB，峰值 75.6 MB；进程 VmRSS 约 100–104 MiB，VmHWM 116 MB，11 线程）；Caddy 容器约 31 MiB；两者合计约 74–80 MiB，占 NAS 7.5 GiB 内存约 1%。
- Caddy 自签根证书导出：`docker exec baby-growth-diary-caddy cat /data/caddy/pki/authorities/local/root.crt`（本机已存一份到 `caddy-root.crt`，手机/电脑信任后 HTTPS 链接不再告警）。

## 设计口径（继承 DESIGN.md，已按本轮需求调整）

- 不再有视频上传：全站只支持照片；表单里保留「用示例照片」（手绘示例插画），不预置任何示例宝宝 / 示例记录。
- 原设计里「今日」改为「记录」，增加日期切换、正倒序、记录详情、疫苗 todo、宝宝档案、DeepSeek AI 帮记、SQLite 持久化、备份保留 3 份。
- 设置图标改为标准齿轮；桌面 / 手机所有分享按钮统一进入「分享卡片」窗口，窗口里不再提供「预览无照片」开关。
- 动效统一：按钮 / 卡片 / 胶囊控件用弹性缓动做按压与悬停反馈，页面切换与统计小组件逐项入场，原生 dialog 弹入 + 遮罩淡入，进度条平滑增长；全部只动 `transform` / `opacity` 等合成属性，并在 `prefers-reduced-motion: reduce` 下关闭。
- 仍然不做：登录 / 注册 / 权限（交给反代）、头围、母乳左右与时长、哄睡方式、洗澡 / 抚触 / 趴卧、情绪、独立相册、成长日记、提醒、呕吐 / 吐奶、疫苗 / 健康之外的用药等。
