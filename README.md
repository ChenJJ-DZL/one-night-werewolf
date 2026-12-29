# 壹夜狼 · 月蚀议会（One Night Werewolf — Eclipse Council）

22 角色一夜狼社交推理游戏，纯静态 SPA，三端同源：**网页（唯一真源） / 安卓 APK / 微信小程序**。
作者署名：拜甘教 · 大长老。

- 在线地址（任选其一，内容同源）：
  - **GitHub Pages（公开免口令）**：`https://chenjj-dzl.github.io/one-night-werewolf/`（由 `.github/workflows/deploy-pages.yml` 在 push 后自动发布 `one-night-werewolf/`）
  - **WorkBuddy App Publishing（sharecode 门禁）**：`https://one-night-werewolf-19540.app.workbuddy.host/?sharecode=…`（码在 `onuw-miniprogram/config.private.js`，不进仓库）
  - **Vercel（可选）**：仓库根有 `vercel.json`，在 Vercel 后台 Import 本仓库即可（输出目录 `one-night-werewolf`，纯静态、无构建命令）
- 当前版本：**v1.0.23**（`APP_VER` / SW `onuw-v1.0.23` / APK versionCode 123）
- 变更全记录：[CHANGELOG.md](CHANGELOG.md)

## 目录结构

| 路径 | 说明 |
|---|---|
| `one-night-werewolf/` | **网页源码（唯一真源）**：`index.html` `styles.css` `data.js`（22 角色/8 预设/16 音色包/词条）`engine.js`（规则引擎）`audio.js`（Web Audio + 音色包 + 台词成片）`cards.js` `app.js` `sw.js`（Service Worker）`icons/` `art/role/{*.webp,s/*.webp}`（立绘 1024/240）`ambience/` `rolesfx/`（旧版角色音效）`voice/<id>/`（16 套播报音色包，16×88=1408 句）`voicetest/` `quotes/{zh,en}/<roleId>.mp3`（角色台词成片 21×2） |
| `apk/` | 安卓壳工程（WebView + `shouldInterceptRequest` 映射 assets）：`java/` `res/` `AndroidManifest.xml` `build.sh`（手写 aapt2/javac/d8/apksigner 工具链，不走 Gradle）`tools/gen_manifest.py` `tools/add_dex.py`。`assets/` 为 `one-night-werewolf/` 的副本（构建时同步）；签名 keystore 不入库 |
| `onuw-miniprogram/` | 微信小程序版：`lib/{data,engine,voice,sound}.js` 复用网页数据与规则；`pages/setup`（配置）+ `pages/narrate`（播报）+ `assets/art/`；线上 sharecode 放 `config.private.js`（不进仓库，模板见 `config.private.example.js`） |
| `_onuw-sfx-plan/` | 音频设计资产：`index.html`（互动 H5：卡片/总表/夜序/规范 四视图，卡片底部「现行 / 新版」A/B 试听）、`audio-spec.json`（22 角色音效设计稿 v5）、`角色音效总表.md`、`design-notes.md`、`voiceover/`（配音脚本 `voiceover-spec.json` v5、`build_quotes.py` 混音流水线、`fetch_sfx.py` CC0 素材抓取、`sfx-src/`、`make_sfx_extra.py`、`README.md` 详细说明）、`old-sfx/` `new-sfx/` |
| `_tts/` | Qwen3-TTS 角色声线生成脚本：`vd_roles.py`（14 个有台词角色的中英声线描述）、`gen_roles.py`（1.7B VoiceDesign 批量生成 3 候选/语言）、`gen_extra.py`（幽灵的「呵」）、`analyze_vd.py`、`build_vd_preview.py` → `out/vd/preview.html`（候选试听页）、`apply_picks.py`；`venv/` 与 `models/` 不入库 |

## 三端同源铁律

网页 `one-night-werewolf/` 是唯一真源。任何改动必须走完：

1. 改网页源码 + 升版本：`data.js` 的 `APP_VER`、`sw.js` 的 `VERSION`、`index.html` 资源串 `?v=YYYYMMDDNN`（6 个本地资源）；
2. 发布线上（WorkBuddy App Publishing，目录 `one-night-werewolf/`）并核对线上文件 md5 与本地一致；
3. 同步 APK：复制根文件到 `apk/assets/` → `VER_CODE=N+1 VER_NAME=x.y.z bash apk/build.sh`（同一份 keystore 签名，versionCode 必须递增才能覆盖安装）；
4. 小程序 `onuw-miniprogram/lib/data.js` 的 `APP_VER` 同步。

Service Worker 对代码一律**网络优先 + `fetch(req, {cache:'no-store'})`**（2.5s 超时回退缓存），音频缓存优先——旧缓存事故的教训，勿改回 cache-first。安装时 SHELL 用 `cache:'reload'` 逐个取，注册 `updateViaCache:'none'`，新 SW 接管后首页自动重载一次。台词成片 URL 带 `?v=<APP_VER>`，每个版本换新键，旧缓存里的旧声线不会被命中。

## 音频体系要点

- **播报音色包**：16 套（默认 `05-yunyang` 云扬），每套 88 句 `voice/<id>/<md5>.mp3` + `voice/<id>.json`，播报优先用包、失败回退系统语音。
- **角色台词成片** `quotes/{zh,en}/<roleId>.mp3`（21 角色 × 2 语言，捣蛋鬼跳过）：
  - 拟声 / 语气词 = 真人 CC0 录音、环境素材或纯合成（`_onuw-sfx-plan/voiceover/sfx-src/`）；
  - 14 个有台词角色的念白 = 本机 CPU 跑的 **Qwen3-TTS-1.7B-VoiceDesign**（Apache-2.0），按每角色一条自然语言声线描述生成，3 候选/语言取 1；
  - 播放挂点：夜间角色（`playRoleStep` / `narrRun` / 小程序 `narrate.js`）、天亮末村民、被动四角色结算（王子赦免 / 猎人亮枪 / 受诅咒者归狼 / 厌世者独赢）；缺片回落旁白音色 `V.say(flavor)`。
- 音效素材来源与许可（CC0 + 两条 CC BY 4.0 需署名）见 `_onuw-sfx-plan/voiceover/README.md` 文末表。AI 合成语音对外发布请按《人工智能生成合成内容标识办法》加标识。

## 本地运行 / 重建

```bash
# 网页本地预览
cd one-night-werewolf && python -m http.server 8898   # http://127.0.0.1:8898/index.html

# 音频流水线（角色成片）
cd _onuw-sfx-plan/voiceover
python fetch_sfx.py                 # 抓 freesound CC0 预览（只抓缺的）
python make_sfx_extra.py            # 合成 pipi / pi_mix / yawn_hi
python build_quotes.py              # 全量 42 条 -> one-night-werewolf/quotes/

# 角色声线候选（需 _tts/venv 与 _tts/models/qwen3-tts-1.7b-voicedesign，约 4.3GB）
_tts/venv/Scripts/python.exe _tts/gen_roles.py --langs zh,en --seeds 11,22,33 --batch 4
_tts/venv/Scripts/python.exe _tts/gen_extra.py
_tts/venv/Scripts/python.exe _tts/analyze_vd.py
_tts/venv/Scripts/python.exe _tts/build_vd_preview.py   # -> _tts/out/vd/preview.html
_tts/venv/Scripts/python.exe _tts/apply_picks.py        # 把 picks.json 写回 voiceover-spec.json 与 qwen/*.wav

# APK（需 .build-tools：JDK17 + build-tools 34.0.0，未入库）
cd .. && bash apk/build.sh          # 或 VER_CODE=119 VER_NAME=1.0.19 bash apk/build.sh
```

## 许可与致谢

- 代码与设计文档：本项目私有仓库，保留所有权利（作者：拜甘教 · 大长老）。
- 音效：freesound.org 的 CC0 素材（`wolf_growl` newagesoup 与 `whistle` joedeshon 为 CC BY 4.0，对外发布需署名）；Qwen3-TTS 权重 Apache-2.0（阿里 Qwen 团队）。
- 立绘：项目自制（Real-ESRGAN 超分）。
