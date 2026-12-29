# 变更记录（CHANGELOG）

壹夜狼 · 月蚀议会 —— 全部版本修改记录（时间均为 Asia/Shanghai）。

- 版本号口径：`data.js` 的 `APP_VER`、SW `VERSION=onuw-vX.Y.Z`、`index.html` 资源串 `?v=YYYYMMDDNN`、APK `versionCode` 与 `versionName` 四处同步。
- 每次改动均同步三端（网页源码 / 线上站点 / APK，文案数据改动同步小程序），并核对线上文件 md5 与本地一致。

## 前史（v1.0.0 之前，2026-12-12 ~ 12-13）

- 规则与牌堆：22 角色（村民/捣蛋鬼/酒鬼/狼人/狼人首领/神秘狼人/睡狼/爪牙/守夜人/预言家/见习预言家/研究员/强盗/女巫/傻瓜/哨兵/变形幽灵/失眠者/猎人/受诅咒者/王子/厌世者）与 Excel sheet3 逐字核对；8 套预设牌堆；全部台词按牌堆动态生成。
- 播报音色：从 20 条试听收敛到 **16 套正式音色包**（16×88=1408 句），默认云扬；试听页与主应用接入。
- 角色立绘接入、统一为立绘图标；APK 手写构建链（aapt2/javac/d8/apksigner）固定签名可覆盖安装；PWA manifest + Service Worker。
- 踩坑固化：SW cache-first 导致改版后用户永远拿到旧代码 → 改为代码网络优先；测试不加自动播放豁免参数。

## v1.0.0 ~ v1.0.5（2026-12-13 ~ 12-22）

| 版本 | 日期 | 改动 |
|---|---|---|
| v1.0.0 | 12-13 | 全渠道版本归一（versionCode=100，兼容旧装机覆盖）；删除全部旧历史包 |
| v1.0.1 | 12-13 | 应用内版本号 `APP_VER` + 页面 `#app-ver` 显示（解决「装完不知是否新版」） |
| v1.0.2 | 12-13 | 全部角色图标改用立绘，统一收口到 `roleIconHtml()`（含播报/夜间/揭示/结算） |
| v1.0.3 | 12-13 | 炼金：播报人声整体 +4.4 dB 重编码；白噪音试听；修复锁屏/返回后自动重播结束语；取消播报时压低背景音 duck |
| v1.0.4 | 12-13 | 默认音色锁定「05-yunyang 云扬」（`loadPrefs` schema 版本忽略旧 `voicePack`） |
| v1.0.5 | 12-22 | 三端整体优化：立绘 Real-ESRGAN 超分至 1024 WebP（+240 缩略）；角色卡去重（每角色一张 + Max N 角标）双列；左上角换 APP 图标 + 署名「拜甘教」；图标单边线；小程序 `onuw-miniprogram/` 初版（CommonJS 复用 data/engine，InnerAudioContext） |

## v1.0.6 ~ v1.0.8：角色台词成片三版迭代（2026-12-26）

| 版本 | 改动 |
|---|---|
| **v1.0.6** | 首次把角色台词做成独立成片 `quotes/{zh,en}/<roleId>.mp3`（21 角色×2=42 条）：`audio.js` 新增 `Voice.sayQuote()`（独立 quote 状态机，cancel/pause/resume 接管，播完拆音源），`app.js` 接入 4 个挂点（夜间角色、天亮末村民、被动四角色结算）；小程序 `app.json` 修正页面注册、媒体 URL 追加 `sharecode`（解 403）；SW 预缓存 quotes、`/quotes/` 缓存优先 |
| **v1.0.7** | 台词真源从 data.js 旧句改为 `_onuw-sfx-plan/audio-spec.json` 设计稿（配音脚本 v2）：**拟声词不再由 TTS 念**，改为前置/后置音效（嗝→burp、嗷呜→wolf_howl、咕噜→bubbling、呼噜→snore、哈欠→yawn）；sfx 调色板扩到 25 个 freesound CC0 素材（含 2 条 CC BY 4.0：wolf_growl、whistle）；捣蛋鬼跳过不入成片（`quote.bad` 预置，零 404） |
| **v1.0.8** | 配音脚本 v3「去机械感」：语气词/拟声词全部换**真人录音拟音**（hm_yes/hm_f/hm_m/hm_think/huh/hmph/hey/ahh/ugh/laugh_m/giggle/gasp 等，共 37 种 sfx）；TTS 只念实词、删掉拟真滤镜、语速回自然区；sfx 统一 `highpass=90` + 单段增益上限 +12 dB（不拉底噪）；峰值超线成片统一 −1.5 dB 兜底 |

## v1.0.9 ~ v1.0.15：Qwen3-TTS 声线化与逐角色精修（2026-12-26）

| 版本 | 改动 |
|---|---|
| **v1.0.9** | 配音脚本 v4：调研 12 个开源 TTS 后走路线 A，本机 CPU 跑 **Qwen3-TTS-12Hz-1.7B-VoiceDesign**（Apache-2.0）。实测 0.6B-CustomVoice 的 instruction 控制为空（弃用）；1.7B 加载 2.3s、批量 4 条单条约 5s（RTF≈4.5）。为 12 个有台词角色各写一条自然语言声线描述（`_tts/vd_roles.py`），每角色每语言 3 候选（seed 11/22/33，共 72 条）；`build_quotes.py` 支持 say 段直接吃本地 wav；`out/vd/preview.html` 候选试听页上线；H5「新版」切到 v4 成片 |
| **v1.0.10** | 强盗重配为「粗犷野蛮的中年男性」（低沉沙哑烟酒嗓、北方口音；seed zh 11 / en 11，F0 128.3/138.7Hz）；`analyze_vd.py` 加 F0 倍频纠错；预览页默认标记与 picks 对齐；audio-spec/总表/README 同步 |
| **v1.0.11** | 王子重配为「高傲的狂妄年轻人」（清亮年轻嗓、轻蔑讥笑；旧 162–206Hz → 新 zh 22 / en 33） |
| **v1.0.12** | 厌世者改为挑衅、煽动式号召（沙哑有煽动力、嘲弄起哄；zh 33 / en 22） |
| **v1.0.13** | 王子再重配为「老钱世家公子」（二十五六岁、温润清亮、吐字考究、矜持傲慢；F0 降到 zh 111–116Hz / en 86–106Hz，zh 22 / en 22） |
| **v1.0.14** | 厌世者台词改为「有本事投我！」（en: Go on, vote me out!）；音效段重排为 hmph（不屑的哼）→ 念白 → slap（拍地）→ laugh_m（狂笑），删 ugh/hm_think；`data.js` 与小程序 quote 同步；audio-spec/总表同步 |
| **v1.0.15** | 按用户在预览面板的手工选择替换全部 12 角色（中文 12 条读取自面板本地存储；英文同候选号）：villager 11、drunk 11、mysticwolf 11、dreamwolf 11、apprentice 11、robber 22、idiot 22、sentinel 11、doppelganger 33、cursed 11、prince 22、tanner 11；全量 42 条重建，15 条峰值削峰 −1.8 dB；小版本号 1.0.15 |

## v1.0.16：配音脚本 v5 —— 按 18 条意见逐条重排（2026-12-26 21:18）

用户逐条意见与落地：

| 角色 | 改后成片（拟声 + 念白） | 时长 zh/en |
|---|---|---|
| 村民 | 删被褥杂音 → 真人「唔——」+ 与「唔」匹配的慵懒低沉男声「睡得真香。」 | 2.66 / 3.09s |
| 酒鬼 | 「嗝」+ 醉醺醺、疑惑上扬的「我的牌呢？」 | 2.36 / 3.02s |
| 狼人首领 | 删落印；低喉吼 + 更洪亮的短嚎（`wolf_howl2` +2 dB；成片 RMS −17.4 vs 普通狼人 −19.0，峰值高 7.2 dB） | 2.02 / 2.02s |
| 神秘狼人 | 三下「嗅」×3 + 很满意的鼻音「嗯——」（`hm_yes`）；转纯音效 | 2.09 / 2.09s |
| 睡狼 | 呼噜 + 没睡醒含糊男声「别吵。」 | 1.78 / 2.79s |
| 爪牙 | 删旧音效（嘿/学狼/狗叫/笑），改为忠诚轻声「老大要杀谁？」（en: Boss, who do we kill?） | 0.82 / 2.00s |
| 守夜人 | 两声短哨「pi-pi」(`pipi`) + 一粗一细两声「嗯！」；删击掌与尾笑 | 2.24 / 2.24s |
| 预言家 | 空灵女声「请告诉我……」（en: Please, tell me…）；删水晶叮/嗯/嗒 | 1.37 / 2.07s |
| 见习预言家 | 只留八九岁童声「偷偷看一眼。」；删咦/嘻/嗒 | 1.55 / 1.42s |
| 研究员 | `pi_mix`：激烈键盘敲击 + 延迟 1.0s 叠进 1100Hz 三连「电波嘀嘀嘀」 | 2.40 / 2.40s |
| 强盗 | 删起手「嘿」：直接「拿来吧你！」→ 抽牌 →「哈哈」 | 2.27 / 2.40s |
| 傻瓜 | 整条一句「哎呀……全乱套了」（en: Oh no… everything's a mess!）；删木牌/弹珠/尾笑 | 2.08 / 3.24s |
| 变形幽灵 | 删「叮」；「呵」（VoiceDesign 气声冷笑 `he_zh/he_en`）→ 长吸气 →「声音被吸走了……」 | 5.81 / 4.79s |
| 失眠者 | 删长叹；老木门「吱呀」(`door_creak`) + 哈欠 | 2.29 / 2.29s |
| 猎人 | 清晰霰弹枪上膛(`shotgun`) + 蛮横「有胆子就来」（en: Come and get me.） | 1.75 / 2.07s |
| 受诅咒者 | 只留倒吸气 +「别看我……」；删护身符铃与狼嚎 | 1.47 / 2.21s |
| 王子 | 删酒杯「叮」与外挂哼；「哼——」并入老钱念白「哼——王冠不会掉。」 | 1.94 / 2.17s |
| 厌世者 | 小丑狂笑(`clown_laugh`) +「有本事投我！」；删哼/拍地/尾笑 | 2.56 / 3.88s |

配套：新 CC0 素材 4 个（`door_creak` Rudmer_Rotteveel、`clown_laugh` alexisrivera3d、`shotgun` Krovi、`keyboard` snapssound）；`make_sfx_extra.py` 合成 `pipi.wav`/`pi_mix.wav`；`_tts/gen_extra.py` 生成幽灵「呵」；`vd_roles` 变为 14 角色（删 mysticwolf，新增 seer/minion/hunter，改 villager/drunk/dreamwolf/apprentice/idiot/prince）；9 角色重生成 54 候选；`data.js` + 小程序同步 12 条 quote；audio-spec 18 角色元数据、角色音效总表、README v5、H5 对照口径与 template 全量更新。

## v1.0.17 ~ v1.0.18：失眠者哈欠两改（2026-12-27）

| 版本 | 改动 |
|---|---|
| **v1.0.17** | 旧 `yawn`（OwlStorm）有效段仅 0.4s、F0 只在 432/333Hz 闪 0.2s ＝ 一口叹息 → 换 `yawn2` = jyoung20「Man Yawning.wav」(CC0，起床伸懒腰长哈欠 4.25s，取 0.30–2.90s)；F0 95→45→93→…→57Hz 下行弧。成片 3.34s / RMS −19.2 / peak −5.8 |
| **v1.0.18** | 按用户「要一个高调的渐强的哈欠」→ 换 `yawn3`：Windwalk_Entertainment「Yawn/Yawning」(CC0，频谱重心 1582Hz 对比旧男声 519Hz)，取 0.80–2.22s（1.42s），前 0.72s 叠加 −9→0 dB 线性爬坡（`make_sfx_extra.py` → `yawn_hi.wav`）；成片 2.24s / RMS −19.5 / peak −2.8；成片包络：门吱呀 0–0.7s → 哈欠 0.9s −41dB → 1.7s −12dB（约 +29dB 渐强）→ 自然回落 −40dB |

## v1.0.19 ~ v1.0.20：台词缓存加固 + 多平台在线部署（2026-12-27）

| 版本 | 改动 |
|---|---|
| **v1.0.19** | 线上台词「不生效 / 不像新版」的加固：① `audio.js` 台词成片 URL 追加 `?v=<APP_VER>`（绕开旧 SW cache-first / 浏览器启发式缓存里按无参 URL 存下的旧声线），SW `/quotes/` 匹配 `ignoreSearch:true` 让版本化请求仍命中预缓存；② 自动播放被拒（`play()` reject）不再把角色永久记入 `quote.bad`，只记真·加载失败；`cancel()` 重置重试（仅保留捣蛋鬼永久跳过）；③ 小程序 `lib/voice.js` 台词 URL 追加 `&ver=<APP_VER>` |
| **v1.0.20** | `index.html` 的 manifest 链接补 `crossorigin="use-credentials"`（`<link rel=manifest>` 默认不带 cookie，sharecode 门禁下线上 manifest 一直 403 → 影响 PWA 安装提示）；新增 `.github/workflows/deploy-pages.yml`（GitHub Pages 托管 `one-night-werewolf/`）与 `vercel.json`（Vercel 一键导入：输出目录 `one-night-werewolf` + 缓存头）；`onuw-miniprogram` 的 sharecode 外置到不进仓库的 `config.private.js`（公开仓库不写死密钥）；README 补在线地址 |

## v1.0.21 ~ v1.0.22：SW 绕 HTTP 缓存 + 台词版本号真正拼上（2026-12-29）

| 版本 | 改动 |
|---|---|
| **v1.0.21** | 线上旧设备「页面停在旧版 / 新音效不生效」的根因加固：① `sw.js` 安装改用逐个 `cache:'reload'` 取 SHELL（原 `cache.addAll` 走默认缓存模式，会被浏览器启发式缓存里的旧 index/JS 顶替 → 新 SW 缓存了旧文件）；② 导航与代码类请求改为 `fetch(req, { cache: 'no-store' })`（原网络优先的 `fetch(req)` 仍先读 HTTP 缓存；WorkBuddy 托管站点无 Cache-Control 头，浏览器按 Last-Modified 启发表发式缓存）；③ `app.js` 注册改 `register('sw.js', { updateViaCache: 'none' })` 并主动 `reg.update()`；新 SW 接管（`controllerchange`）时若停留在首页则自动 `location.reload()` 一次（`sessionStorage` 防循环）；④ 版本串 `?v=2026122901`，台词 URL 随 `APP_VER` 变为 `?v=1.0.21` |
| **v1.0.22** | 修复 v1.0.19 起台词版本号的取值错误：`APP_VER` 挂在 `ONUW` 顶层，原写法 `ONUW.Data.APP_VER` 恒为 undefined → `?v=` 从未拼上（经查线上 request URL 无查询串）；改为 `ONUW.APP_VER \|\| ONUW.Data.APP_VER`。至此台词请求真正带上 `?v=1.0.22`，与 SW `ignoreSearch` 配合 |

## v1.0.23：15 个角色新版音效落地 rolesfx（2026-12-29）

| 版本 | 改动 |
|---|---|
| **v1.0.23** | 按 H5 对照页选择性落地：**狼人、狼人首领、神秘狼人、守夜人、见习预言家、研究员、强盗、女巫、傻瓜、哨兵、失眠者、猎人、受诅咒者、王子、厌世者** 共 15 个角色的新版成片覆盖 `rolesfx/sfx-<id>.mp3`（旧文件备份 `_onuw-sfx-plan/rolesfx-old-backup/`）；其余 7 个（村民、捣蛋鬼、酒鬼、睡狼、爪牙、预言家、变形幽灵）保持旧音效。`audio.js`：`A.sting(name, mul)` / `playSfx` 改为返回时长(ms) 并支持单次增益倍数，`preloadSfx` 的 rolesfx URL 追加 `?v=<APP_VER>`；`app.js`：`LANDED_SFX` 名单，互动夜 `playRoleStep` 与播报 `narrRun` 对落地角色在回合开场以 ×1.6（≈旧 0.92 档）播新版音效，**等它播完 +200ms 旁白再开口，之后不再重复播 sayQuote**；行动揭示点的 `A.sting('robber'/'witch'/'idiot'/'sentinel'/'alphawolf')` 同步 ×1.6。小程序 `sound.js` 的 rolesfx URL 追加 `&ver=` |

## 交付与验证口径（每版一致）

- 线上站点：`https://one-night-werewolf-19540.app.workbuddy.host/`（App Publishing，目录 `one-night-werewolf/`）；核对 5 个代码文件 md5 与本地一致、`APP_VER` 正确、零 4xx。
- APK：`apk/dist/one-night-werewolf-1.0.18.apk`（v1.0.18 / versionCode 118，80.31MB，sha256 `f0d0d2d6…`；签名证书 SHA-256 `77f5ac43…fecba0` 自 1.0.0 未变，可覆盖安装）；`apk/assets/` 与网页源码 md5 一致、包内 42 条 quotes 齐全。
- 本地：`window.__onuw.selfTest()` 无 fail；14 个有台词角色 × 中英 28 条 `sayQuote` 逐一试播 ok；H5 互动页冒烟全绿（22 卡 / 22 行表 / 夜序 17+5 / 现行·新版可播 / 零 console error / 移动端无横向滚动）。
- 小程序：`onuw-miniprogram/lib/data.js` 的 `APP_VER` 与 quote 文案随版本同步。

## 仓库外依赖与未入库内容

- `_tts/venv`、`_tts/models`（约 7.8GB）、`.build-tools`（JDK17 + Android build-tools 34）、`_onuw-art`（立绘超分工具与中间产物）、`_onuw-qa`（Playwright 测试脚本与 node_modules）、`apk/keystore`（签名密钥）、`apk/assets|dist|dist-old`（构建副本与历史 APK）均不入库，按 README 重建。
- 设计侧文档：`_onuw-sfx-plan/voiceover/README.md`（音频流水线）、`_onuw-sfx-plan/design-notes.md`（音效设计说明）、`_onuw-sfx-plan/voiceover/TTS-RESEARCH.md`（开源情感 TTS 调研与路线 A 实测）。
