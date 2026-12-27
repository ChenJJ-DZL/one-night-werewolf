# 角色台词配音（成片）· 构建说明 · v5（v1.0.16）

全部 22 个角色（捣蛋鬼按用户要求跳过）的音效与台词，严格按 `audio-spec.json` 的 title + sequence 分镜制作；
**拟声 / 语气词 / 环境音一律用真人录音、CC0 素材或纯合成**；14 个有台词角色的念白由
**Qwen3-TTS-12Hz-1.7B-VoiceDesign**（本机 CPU）按各自声线描述生成，中英各 3 候选取 1。
v5（v1.0.16）按用户 2026-12-26 21:18 的 18 条意见逐条重排，去掉被指「多余」的杂音与音效。

## 产出（42 条 = 21 角色 × zh/en）

| 位置 | 说明 |
|---|---|
| `one-night-werewolf/quotes/zh/<roleId>.mp3` | 正式资产（网页 / APK / 小程序共用线上地址） |
| `one-night-werewolf/quotes/en/<roleId>.mp3` | 英文台词成片 |
| `_onuw-sfx-plan/new-sfx/<roleId>.mp3` | zh 对照副本（互动 H5 的「新版」试听源） |
| `_onuw-sfx-plan/voiceover-spec.json` | 配音脚本 **v5**（当前）；v4 / v3 / v2 / v1 存档为 `voiceover-spec.v4.json.bak` / `.v3.json` / `.v2.json` / `.v1.json` |
| `voiceover/qwen/{zh,en}/<roleId>.wav` | VoiceDesign 选定的念白原声（24kHz wav，构建 say 段时直接取用） |
| `voiceover/sfx-src/` | 全部音效素材（原 37 个 + v5 新增 door_creak / keyboard / clown_laugh / shotgun / pipi / pi_mix / he_zh / he_en） |
| `voiceover/make_sfx_extra.py` | 合成 pipi（两段短哨）、pi_mix（键盘+延迟 1s 三连嘀）与 yawn_hi（渐强包络哈欠） |
| `_tts/gen_roles.py` / `gen_extra.py` | VoiceDesign 批量生成（14 角色×中英×3 种子）/ 变形幽灵「呵」6 候选 |
| `_tts/out/vd/` | 候选 wav + `meta.json` + `analysis.json` + `picks.json` + `preview.html`（候选试听页，14 角色） |
| `_tts/apply_picks.py` / `build_vd_preview.py` / `analyze_vd.py` | 写入选定 / 生成预览页 / 声学体检 |
| `voiceover/build-report.json` | 每条成片实测时长 / RMS / 峰值 / 用到的 sfx |

## 角色清单

| 角色 | 拟声 / 音效（非念白） | 念白（Qwen3-TTS VoiceDesign） |
|---|---|---|
| 村民 | hm_yes | 睡得真香。 / Sleeping so well…  <br>VoiceDesign seed：zh 33 / en 22 |
| 捣蛋鬼 | 跳过（回落旁白音色念旧台词） | — |
| 酒鬼 | burp | 我的牌呢？ / Where's my card?  <br>VoiceDesign seed：zh 22 / en 11 |
| 狼人 | wolf_howl + wolf_howl2 | —（纯音效） |
| 狼人首领 | wolf_growl + wolf_howl2 | —（纯音效） |
| 神秘狼人 | sniff×3 + hm_yes | —（纯音效） |
| 睡狼 | snore | 别吵。 / Quiet.  <br>VoiceDesign seed：zh 11 / en 11 |
| 爪牙 | — | 老大要杀谁？ / Boss, who do we kill?  <br>VoiceDesign seed：zh 33 / en 11 |
| 守夜人 | pipi + hm_m + hm_f | —（纯音效） |
| 预言家 | — | 请告诉我…… / Please, tell me…  <br>VoiceDesign seed：zh 33 / en 22 |
| 见习预言家 | — | 偷偷看一眼。 / Just a little peek.  <br>VoiceDesign seed：zh 33 / en 33 |
| 研究员 | pi_mix | —（纯音效） |
| 强盗 | card_swipe + laugh_m | 拿来吧你！ / Gimme that!  <br>VoiceDesign seed：zh 22 / en 22 |
| 女巫 | pot_clank + bubbling + giggle | —（纯音效） |
| 傻瓜 | — | 哎呀……全乱套了 / Oh no… everything's a mess!  <br>VoiceDesign seed：zh 33 / en 33 |
| 哨兵 | whistle + latch | 锁上！ / Lock it!  <br>VoiceDesign seed：zh 11 / en 11 |
| 变形幽灵 | he_zh + whoosh | 声音被吸走了…… / Your voice… is mine now.  <br>VoiceDesign seed：zh 33 / en 33 |
| 失眠者 | door_creak + yawn3（高调渐强起床哈欠） | —（纯音效） |
| 猎人 | shotgun | 有胆子就来 / Come and get me.  <br>VoiceDesign seed：zh 22 / en 22 |
| 受诅咒者 | gasp | 别看我…… / Don't look at me…  <br>VoiceDesign seed：zh 11 / en 11 |
| 王子 | — | 哼——王冠不会掉。 / Hmph— the crown stays on.  <br>VoiceDesign seed：zh 11 / en 11 |
| 厌世者 | clown_laugh | 有本事投我！ / Go on, vote me out!  <br>VoiceDesign seed：zh 11 / en 11 |

## v5 逐条改动（对照用户 2026-12-26 21:18 意见）

- **村民**：删掉开头被褥摩擦杂音；只留真人「唔——」接「睡得真香。」，念白换成与「唔」匹配的慵懒低沉男声。
- **酒鬼**：保留「嗝」音效 + 疑问上扬的「我的牌呢？」，重配描述为疑惑反问。
- **狼人首领**：删「咔」落印；改为低喉吼 + 比普通狼人更洪亮的短嚎（`wolf_howl2` +2 dB；纯音效）。
- **神秘狼人**：改为三下「嗅」+ 很满意的鼻音「嗯——」（`hm_yes`），删掉念白与半嗓低吼（纯音效）。
- **睡狼**：念白换成刚被呼噜吵醒的没睡醒含糊男声（与呼噜同一声线）。
- **爪牙**：删掉旧音效（嘿/学狼/狗叫/笑）；改为忠诚、轻声的「老大要杀谁？」（英文 Boss, who do we kill?）。
- **守夜人**：起手改为 `pipi` 两声短哨引人注意，随后一粗一细两声「嗯！」；删掉击掌与尾笑。
- **预言家**：全条改为空灵女声念白「请告诉我……」，删掉水晶叮/嗯/嗒。
- **见习预言家**：只留「偷偷看一眼」，声线改为八九岁童声，删掉咦/嘻/嗒。
- **研究员**：改为 `pi_mix`——激烈键盘敲击声 + 延迟 1.0s 叠进 1100Hz 三连「电波嘀嘀嘀」。
- **强盗**：删掉起手「嘿」；直接「拿来吧你！」→ 抽牌 →「哈哈」（`card_swipe` + `laugh_m`）。
- **傻瓜**：整条改为一句「哎呀……全乱套了」，删掉木牌倒/弹珠/尾笑。
- **变形幽灵**：删掉中间「叮」；改为「呵」（VoiceDesign 气声冷笑）→ 长吸气 →「声音被吸走了……」。
- **失眠者**：删掉起手长叹；改为老木门「吱呀」（`door_creak`）→ 高调渐强的起床哈欠（`yawn3`）。
- **猎人**：改为清晰的霰弹枪上膛（`shotgun` CC0 录音）+ 蛮横的「有胆子就来」（英文 Come and get me.）。
- **受诅咒者**：只留 `gasp` 倒吸气 +「别看我……」，删掉护身符铃与半声狼吼。
- **王子**：删掉高脚杯「叮」与外挂的低沉哼；「哼——」并入同一条念白「哼——王冠不会掉。」（老钱世家公子声线）。
- **厌世者**：改为小丑般的狂笑声（`clown_laugh` CC0）+「有本事投我！」，删掉哼/拍地/尾笑。
- 未动：狼人（长嚎+应答短嚎）、哨兵（短哨+铁闩+锁上！）、捣蛋鬼（跳过）、女巫（当+咕噜+咯咯）。

## 降噪与干净度

- sfx 段：`highpass=f=90` + 头 12ms / 尾 60ms 淡入淡出；按 RMS 对齐人声档 + gain，但单段最多抬 +12 dB。
- VoiceDesign 念白：不叠任何变声滤镜；首尾静音裁剪后归一（到 −19 dBFS，最多抬 +8 dB、峰值不超 −1.5 dBFS）。
- 成片 `alimiter=limit=0.80`（会抬到 0 dB），峰值 > −1.0 dBFS 的再由后处理整体 −1.8 dB 兜底（v5 共 13 条）。

## 播放挂点（三端一致）

- 夜间角色：旁白念完「×××请睁眼…」后播成片（互动夜 `playRoleStep`、播报模式 `narrRun`、小程序 `narrate.js`）。
- 村民：`runNight` / `narrRun` 天亮念完、结束前播；`App.counts.villager > 0` 才播；小程序 `narrate` 天亮步同。
- 被动四角色（互动夜 `afterVotes`）：王子最高票被赦免 → prince；猎人被投出亮枪前 → hunter；受诅咒者被狼投中 → cursed；厌世者独赢 → tanner。
- 缺片（捣蛋鬼 `quote.bad` 预置）/语音关闭/静音 → 回落 `V.say(flavor)`；`data.js` 的 quote 已同步新台词。

## 三端接线（与 v1.0.7 相同，本版只换音频素材与版本号）

- 网页 `audio.js`：`Voice.sayQuote(roleId, lang, opts)` → `quotes/<lang>/<roleId>.mp3`，返回 `ok / missing / stale`；`cancel()/pause()/resume()` 接管；播完立刻拆音源。
- 网页 `app.js`：`playRoleStep`、`narrRun`、`runNight` 天亮、`afterVotes` 被动 4 挂点。
- 小程序：`lib/voice.js` `sayQuote()`；`pages/narrate/narrate.js`；`app.js` `MEDIA_QS`。
- 版本：网页/小程序 `APP_VER 1.0.16`，SW `onuw-v1.0.16`，`?v=2026122611`；APK 1.0.16 / versionCode 116。

## 重新构建

```bash
_tts/venv/Scripts/python.exe _tts/gen_roles.py --langs zh,en --seeds 11,22,33 --batch 4
_tts/venv/Scripts/python.exe _tts/gen_extra.py          # 变形幽灵「呵」
_tts/venv/Scripts/python.exe _tts/analyze_vd.py && _tts/venv/Scripts/python.exe _tts/build_vd_preview.py
_tts/venv/Scripts/python.exe _tts/apply_picks.py
cd _onuw-sfx-plan/voiceover
python fetch_sfx.py door_creak keyboard clown_laugh shotgun   # v5 新素材（只抓缺的）
python make_sfx_extra.py                # pipi / pi_mix
python build_quotes.py                  # 全量 42 条
```

- 口径：人声 RMS −19 dBFS；sfx 段同档 + gain；停顿 sfx→say 0.14s / say→sfx 0.09s / say→say 0.05s / sfx→sfx 0.12s；成片 44.1kHz 单声道 96kbps。
- 已知取舍：`wolf_growl`、`whistle` 为 CC BY 4.0 需署名；其余 CC0。`pipi`（哨声切两段）与 `pi_mix`（键盘+合成嘀嘀）为自合成，`he_zh/he_en` 由 VoiceDesign 生成后当拟音用。
- 合规：AI 合成语音对外发布按《人工智能生成合成内容标识办法》加标识；Qwen3-TTS 权重 Apache-2.0。

## 音效素材来源（freesound 预览；除注明外均为 CC0）

| id | 标题 / 作者 | 许可 | 页面 |
|---|---|---|---|
| burp | Burp! · Breviceps | CC0 | https://freesound.org/people/Breviceps/sounds/444496/ |
| wolf_howl / wolf_howl2 | Wolf howl · NaturesTemper | CC0 | https://freesound.org/s/398430/ |
| wolf_growl | wolf-growl.wav · newagesoup | **CC BY 4.0** | https://freesound.org/people/newagesoup/sounds/338674/ |
| snore | Snoring.wav · cmilo1269 | CC0 | https://freesound.org/people/cmilo1269/sounds/491961/ |
| bubbling | Bubbling Cauldron Boiling · Qvantor | CC0 | https://freesound.org/people/Qvantor/sounds/882271 |
| yawn | Yawn 1 · OwlStorm | CC0 | https://freesound.org/people/OwlStorm/sounds/151240/ |
| whistle | referee_whistle_01.wav · joedeshon | **CC BY 4.0** | https://freesound.org/people/joedeshon/sounds/78508/ |
| gun_cock | Pistol slide release.mp3 · ngphil22 | CC0 | https://freesound.org/s/233320 |
| dog_bark | Tiny Dog Bark · qubodup | CC0 | https://freesound.org/people/qubodup/sounds/813120/ |
| ding / glass_clink | snd_small_object_hit.wav · gristi | CC0 | https://freesound.org/people/gristi/sounds/562199/ |
| card_swipe | Using playing cards · Magnesus | CC0 | https://freesound.org/people/Magnesus/sounds/749323/ |
| blanket | Blanket Movement 1 · OwlStorm | CC0 | https://freesound.org/people/OwlStorm/sounds/320137/ |
| sniff | Sniffing / Snuffle / Nose sound · Breviceps | CC0 | https://freesound.org/people/Breviceps/sounds/445975 |
| latch | Door Lock.wav · paulfabb | CC0 | https://freesound.org/s/579077 |
| clap / slap | Single Clap · G.M_Isaac | CC0 | https://freesound.org/people/G.M_Isaac/sounds/860150/ |
| click | Press with clicks.mp3 · Rvgerxini | CC0 | https://freesound.org/people/Rvgerxini/sounds/476017 |
| pot_clank | Metal Clang · jashstudios | CC0 | https://freesound.org/people/jashstudios/sounds/184343/ |
| wood_tiles | Wooden Board & Pieces Fall · CHallSmith | CC0 | https://www.freesound.org/people/CHallSmith/sounds/870888 |
| jingle | tiny bell3.wav · Reitanna | CC0 | https://freesound.org/people/Reitanna/sounds/323731 |
| stamp | thunk.wav · Reitanna | CC0 | https://freesound.org/people/Reitanna/sounds/323725/ |
| gasp | Whimper_Gasp_1_Female · Drkvixn91 | CC0 | https://freesound.org/people/Drkvixn91/sounds/318078/ |
| marbles | Marbles rolling on wooden floor · LiezelDippenaar | CC0 | https://www.freesound.org/people/LiezelDippenaar/sounds/707546/ |
| hm_yes | Hmmmm! (Male) · GotSka81 | CC0 | https://freesound.org/s/275808 |
| hm_f | Hmm (pensif) · Sadiquecat & Mom | CC0 | https://freesound.org/s/874439 |
| hm_m | Flirty - Hum humm · Sadiquecat | CC0 | https://freesound.org/people/Sadiquecat/sounds/801369 |
| hm_think | hmmmm · DAN2008 | CC0 | https://freesound.org/people/dan2008ds/sounds/165011/flag/ |
| huh | Huh 1 · Sadiquecat | CC0 | https://www.freesound.org/people/Sadiquecat/sounds/812296/ |
| hmph | Annoyed - Humph · Sadiquecat | CC0 | https://freesound.org/people/Sadiquecat/sounds/800994/ |
| hey | Greetings - Hey · Sadiquecat | CC0 | https://freesound.org/s/818146 |
| ahh | Frustrated Ahhh 1 · Sadiquecat | CC0 | https://freesound.org/s/812302 |
| ugh | ugh (male) · brookmorgan | CC0 | https://freesound.org/people/brookmorgan/sounds/189565/ |
| laugh_m | LaughM.ogg · egomassive | CC0 | https://freesound.org/people/egomassive/sounds/536811/ |
| giggle | Girl Laugh.wav · lmbubec | CC0 | https://www.freesound.org/people/lmbubec/sounds/119450/downloaders/ |

> 两条 CC BY 4.0（wolf_growl / whistle）对外发布需署名；要全 CC0 可在 `fetch_sfx.py` 换源后重跑构建。
| door_creak | Creaky Door Slow 01 · Rudmer_Rotteveel | CC0 | https://freesound.org/people/Rudmer_Rotteveel/sounds/590947/ |
| keyboard | Keyboard keys_type_fast.wav · snapssound | CC0 | https://freesound.org/people/snapssound/sounds/535544/ |
| clown_laugh | Clown Laugh 03 · alexisrivera3d | CC0 | https://freesound.org/people/alexisrivera3d/sounds/808419 |
| shotgun | Shotgun Rack Sample.wav · Krovi | CC0 | https://freesound.org/people/Krovi/sounds/613801 |
| pipi / pi_mix | 自合成（哨声切片 / 键盘 CC0 + 1100Hz 三连嘀）· `make_sfx_extra.py` | 自制 | — |
| he_zh / he_en | Qwen3-TTS VoiceDesign 生成的气声冷笑（`_tts/gen_extra.py`） | 同项目生成 | — |
| yawn2 | Man Yawning.wav（起床伸懒腰的长哈欠）· jyoung20 | CC0 | https://www.freesound.org/people/jyoung20/sounds/125419/ |
| yawn3 | Yawn/Yawning · Windwalk_Entertainment（高调哈欠 + 渐强包络，`make_sfx_extra.py` 生成 yawn_hi.wav） | CC0 | https://freesound.org/people/Windwalk_Entertainment/sounds/564231/ |
