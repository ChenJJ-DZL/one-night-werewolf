# 开源「真人感 / 情感 TTS」调研 · 壹夜狼角色台词专用（2026-12-26）

## 0. 结论先行

当前 v3 里 21 个角色有 11 条是纯拟声（真人录音拟音，已到位），**只有 10 条「实词台词」需要情感 TTS**。
按本机条件（无 NVIDIA 独显，CPU 14 核 / 31.4 GB 内存 / Win11，GitHub · HuggingFace · ModelScope · PyPI 网络全通）：

| 优先级 | 选型 | 理由 | 代价 |
|---|---|---|---|
| **P1 本机先试** | **Qwen3-TTS-12Hz-0.6B-CustomVoice**（阿里，2026-01 开源，Apache-2.0） | 9 个中文/方言预置音色 + `instruct` 自然语言控情绪（例：用特别愤怒的语气说）；`pip install qwen-tts` 一条命令；0.6B 体量 CPU 可跑 | 中文音色只有 5 个（Vivian/Serena/Uncle_Fu/Dylan 北京/Eric 成都），21 个角色不够分 → 只能给 10 条台词用，且需 2–3 个候选挑一条 |
| **P1 本机备选** | **Fun-CosyVoice3-0.5B-2512**（阿里，Apache-2.0） | 指令控情绪 + 方言 + 语速，中文最均衡；0.5B | 官方环境按 Linux + CUDA 写，Windows 最好 WSL2；CPU 纯跑很慢 |
| **P2 效果上限** | **IndexTTS-2.5**（B 站，0.8B） | 音色与情感解耦：情绪参考音频 / 8 维情绪向量 / 文本情绪描述三路控，另有时长控制（逐句对口型）——最贴「配音演员」 | 权重许可是 bilibili 自定义许可（非 Apache，商用有门槛）；CPU 只能验证功能 → 建议租 1 小时 GPU 跑全量（4090 约 ¥几元～十几元） |
| **P3 想用真人音色** | **GPT-SoVITS v2ProPlus**（MIT） | 5 秒真人参考音频零样本克隆、1 分钟素材微调；官方支持 CPU；Windows 整合包最成熟 | 情绪只能靠参考音频带，无情绪参数；克隆他人声音需本人同意 |
| **P3 48kHz 文案造音** | **VoxCPM2**（面壁，2B，Apache-2.0） | 一句话描述凭空设计音色（性别/年龄/情绪/语速）+ 克隆，48 kHz 输出；有 GGUF/llama.cpp CPU 路径 | 2B 约 8 GB 显存，CPU 慢（M4 Pro 量化 RTF≈1.76） |

一句话：**先在本机用 Qwen3-TTS 0.6B（CPU）跑 2 条台词听效果；慢或不够味 → 租 1 小时 GPU 用 IndexTTS-2.5 把 10 条台词批量跑完**。

## 1. 本机硬件与网络盘点（2026-12-26 实测）

| 项 | 实测 |
|---|---|
| CPU | Intel Core Ultra 5 225H · 14 核 14 线程 |
| 内存 | 31.4 GB |
| 显卡 | Intel Arc 130T 核显（16 GB 共享显存），**无 NVIDIA / 无 CUDA**（`nvidia-smi` 不存在） |
| 磁盘 | C 盘剩余 575 GB |
| 工具 | git / git-lfs / uv 0.11.32 / pip / ffmpeg 均有 |
| 外网 | github 200 · huggingface 200 · modelscope 200 · pypi 200（直连可用，模型可用 ModelScope 下） |

含义：所有「需 CUDA 6–8 GB 显存」的模型在本机只能走 CPU（RTF 远大于 1，短句可跑、批量慢）；要体验上限需借 GPU（租卡 / 带独显的电脑）。

## 2. 开源项目对比（数据出处：各仓库 README / LICENSE，2026-12 抓取）

| 项目（维护方） | 规模 | 中文 / 方言 | 情感 / 语气控制 | CPU（无 N 卡） | 许可（代码 / 权重） | 适合本项目？ |
|---|---|---|---|---|---|---|
| **Qwen3-TTS**（阿里 QwenLM，2026-01） | 0.6B / 1.7B；CustomVoice·VoiceDesign·Base 三型 | 10 语种 + 中文方言音色（Dylan 北京、Eric 成都） | **自然语言 `instruct`** 控音色/情绪/韵律；VoiceDesign 型凭描述造音色；3 秒克隆 | 未见官方 CPU 说明，0.6B 理论可跑需实测 | **Apache-2.0** | ★★★ 本机首选（0.6B） |
| **CosyVoice 3**（阿里 FunAudioLLM） | Fun-CosyVoice3-0.5B-2512 | 9 语种 + 18 方言口音 | **instruct 指令**：语种/方言/情感/语速/音量；`[laughter]` 类标记 | 官方按 CUDA 写；CPU 极慢，建议 WSL2 | **Apache-2.0** | ★★ 备选 |
| **IndexTTS-2.5**（B 站 index-tts，2026-08） | 0.8B | 中英日西阿 | **情感三路控制**：情绪参考音频 / 8 维情绪向量 / 文本情绪描述（`use_emo_text`、`emo_text`、`emo_alpha`）；`duration_factor` 时长控制 | 第三方整合包可降级纯 CPU，极慢（只适合验证） | **bilibili Model Use License**（自定义，商用门槛） | ★★★ 效果上限，租 GPU 用 |
| **VoxCPM2**（面壁 OpenBMB，2026-04） | 2B（1.5 为 0.6B） | 30 语种 + 9 方言 | **Voice Design** 描述造音色、Controllable Cloning 克隆+风格指令；48 kHz | 官方支持 cpu/mps；GGUF 经 llama.cpp-omni 可纯 CPU（慢） | **Apache-2.0** | ★★ 音的质感好，CPU 太重 |
| **GPT-SoVITS**（RVC-Boss，v2ProPlus/v4） | 1B 级 | 中英日韩粤 | 无情绪参数，靠参考音频情绪迁移 | **官方支持 CPU**（M4 RTF≈0.53，本机估 1–3） | **MIT** | ★★ 有真人参考音色时最佳 |
| **Spark-TTS**（港科大 SparkAudio） | 0.5B | 中英混说 | 只控性别/音高/语速，**无情感** | CPU 30–60 s/句 | Apache-2.0 | ★ 无情感，排除 |
| **Fish / OpenAudio S1-mini**（Fish Audio） | 0.5B（S1 4B 仅云端） | 13 语种 | **标记式情感**：（生气）（伤心）（兴奋）… 数十种 | CPU 可跑，慢 | 代码 Apache；**权重非商用**（CC-BY-NC-SA / 社区许可） | ★ 许可不适合 |
| **Higgs Audio V2/V2.5**（Boson AI，李沐团队） | 3.6B+2.2B（V2.5 约 1B） | 多语种含中文 | 表现力/情绪最强之一，多说话人 | 量化版有 CPU fallback，很慢 | 开源仓库保留 v2/v2.5 | ★★ 多角色对话强，需大显存 |
| **F5-TTS**（上海交大等） | 0.3B | 中英 | 情绪靠参考音频 | CPU 可行但慢 | 代码 MIT / **权重 CC-BY-NC** | ★ 权重非商用 |
| **ZipVoice**（k2-fsa） | 123M | 中英 | 无情感（零样本克隆） | **ONNX CPU 友好**（sherpa-onnx 集成） | Apache-2.0 | ★ 轻量克隆底座 |
| **VibeVoice**（微软） | 1.5B | 中英 | 表现力强、多说话人 | — | 2025-09 主仓 TTS 代码已移除、权重 Disabled | 不建议 |
| **ChatTTS**（2noise） | 0.5B | 中英 | 口语化、笑声标记 | CPU 可行，慢 | AGPL / 权重自定义 | 对话感好但可控性弱 |
| **EmotiVoice**（网易有道） | 0.3B 级 | 中英 | 多音色 + 情绪提示 | CPU 可跑 | Apache-2.0 | 老项目，中文情感早期方案 |

> 说明：★ 数为本调研对「本项目 10 条短台词」的主观适配评分；Stars 因 GitHub API 限流未逐一抓取（README/仓库均确认存在，2026-12 访问 200）。

## 3. 本项目的适配面（只差 10 条）

v3 里需要 TTS 的只有这 10 句（其余 11 个角色已纯拟声）：

| 角色 | 台词 | 建议情绪指令（给 instruct / emo_text 用） |
|---|---|---|
| 村民 | 睡得真香。 | 满足、含糊、困倦的嘟囔，慢速 |
| 酒鬼 | 我的牌呢？ | 醉醺醺、含糊拖长、迷糊 |
| 神秘狼人 | 看穿你了。 | 压低嗓音、慢、笃定、狡黠 |
| 睡狼 | 别吵。 | 半睡半醒的鼻音、不耐烦 |
| 见习预言家 | 偷偷看一眼。 | 压着气、心虚、偷偷摸摸 |
| 强盗 | 拿来吧你！ | 明快、痞、抢字当头（东北味更佳） |
| 傻瓜 | 全乱套啦！！ | 慌乱、嗓门大、方寸大乱 |
| 哨兵 | 锁上！ | 短促、命令口吻 |
| 变形幽灵 | 声音被吸走了…… | 轻、空、阴柔、气声 |
| 受诅咒者 | 别看我…… | 压低、发颤、越说越小声 |
| 王子 | 王冠不会掉。 | 端着、清亮、得意 |

英文版 10 句同表。

## 4. 落地路线

### 路线 A（本机，今天可试）：Qwen3-TTS 0.6B CustomVoice，CPU
```bash
uv venv C:/Users/chenj/WorkBuddy/小程序-游戏/_tts/venv --python 3.12
# 激活后
pip install -U qwen-tts modelscope soundfile
modelscope download --model Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice --local_dir ./models/qwen3-tts-0.6b
```
- 试跑 1 句：`generate_custom_voice(text="全乱套啦！！", language="Chinese", speaker="Eric", instruct="用慌乱、着急、大嗓门的语气说")`，记录耗时与 RTF。
- 若 3 秒台词 CPU 能在 ~30 s 内出：写 batch 脚本，10 句 × 3 候选，人工盲听挑 1 条，写回 `voiceover-spec.json`（只换 `voice`→本模型、`instruct` 字段），`build_quotes.py` 加一条「用 qwen-tts 生成 say 段」的分支即可，其余流水线不变。
- 风险：`qwen-tts` 依赖较新（torch / transformers / soundfile）；Windows CPU 可能缺 flash-attn（可省略，README 标注 flash-attn 为可选加速）；0.6B 中文音色只有 5 个（Vivian、Serena、Uncle_Fu、Dylan、Eric）→ 跨角色复用要靠 instruct 拉开。

### 路线 B（效果上限，租 1 小时 GPU）：IndexTTS-2.5
- 任意云 GPU 实例（RTX 4090 24G，按小时几元～十几元）或带 N 卡的机器；
- `hf download IndexTeam/IndexTTS-2.5 --local-dir checkpoints`（或 ModelScope `IndexTeam/IndexTTS-2.5`），按 README 用 `emo_text`（例：愤怒地、颤抖地、醉醺醺地）或 8 维情绪向量 + `duration_factor` 生成 10 句 × 3 候选；
- 许可：bilibili Model Use License（月活 > 1 亿或年收入 > 10 亿需单独授权；本项目个人向免费使用在许可内），商用前需再核；
- 同样只换 say 段，拟声层不动。

### 路线 C（如果有真人/想克隆真人音色）：GPT-SoVITS v2ProPlus（MIT）
- 需要 3–10 秒干净参考音频/角色；情绪靠参考音频（录「生气版」「困倦版」参考）迁移；CPU 可跑（本机 14 核估 RTF 1–3）。
- 适合后续想给每个角色固定一个「演员声线」时。

## 5. 合规速记
- 克隆真人声音（GPT-SoVITS / VoxCPM / IndexTTS 参考音频）需本人同意；对外发布 AI 合成语音按《人工智能生成合成内容标识办法》加标识。
- 许可别记错：CosyVoice3 / Qwen3-TTS / VoxCPM2 / Spark-TTS / ZipVoice 是 Apache-2.0；GPT-SoVITS 是 MIT；**IndexTTS 是 bilibili 自定义许可**；Fish/OpenAudio S1 权重非商用；F5-TTS 权重 CC-BY-NC。

## 6. 参考链接
- IndexTTS：https://github.com/index-tts/index-tts
- CosyVoice：https://github.com/FunAudioLLM/CosyVoice
- Qwen3-TTS：https://github.com/QwenLM/Qwen3-TTS
- VoxCPM：https://github.com/OpenBMB/VoxCPM
- GPT-SoVITS：https://github.com/RVC-Boss/GPT-SoVITS
- ZipVoice：https://github.com/k2-fsa/ZipVoice
- Spark-TTS：https://github.com/SparkAudio/Spark-TTS
- Fish Speech / OpenAudio：https://github.com/fishaudio/fish-speech
- Higgs Audio：https://github.com/boson-ai/higgs-audio
- EmotiVoice：https://github.com/netease-youdao/EmotiVoice

## 7. 路线 A 实测结果（2026-12-26，已落地 v1.0.9）

- 环境：`_tts/venv`（Python 3.12 + `qwen-tts` / torch 2.16 CPU / soundfile / modelscope），模型经 ModelScope 下到 `_tts/models/`。
- `Qwen3-TTS-12Hz-0.6B-CustomVoice`（2.4GB）：加载 2.1s，单句 5–14s（RTF 4.2–5.5）；**官方模型对比表标明 0.6B 的 Instruction Control 为空**（instruct 不生效），只作速度基线，不用于生产。
- `Qwen3-TTS-12Hz-1.7B-VoiceDesign`（3.83GB）：加载 2.3s，批量 4 条时单条约 5s（RTF≈4.5）；中文描述可用（InstructTTSEval-ZH APS/DSD/RP 85.2/81.1/65.1，官方称三项最优）。
- 落地：12 个有台词角色各写 1 条声线描述（`_tts/vd_roles.py`，中英各一）→ 3 个种子 × 中英 = 72 条候选（`_tts/out/vd/`）→ 按“无削波 / 峰值 / 时长 / 尾静音 / 音高与能量起伏”自动推荐，可用 `preview.html` 人工改选（`picks.json`）→ `apply_picks.py` 写入 `voiceover-spec.json` v4（say 段带 `wav` + `instruct` + `seed`）→ `build_quotes.py` 与既有 sfx 拼成 42 条成片。
- 实测质量代理（无听感，仅声学）：72 条 0 削波；中文候选 F0 中位 69–316Hz（按角色性别/年龄分层）、音高标准差 1.5–13 半音；坏样本（傻瓜 c33 尾静音 1.09s、厌世者 c33 7.12s、变形幽灵 c33 4.40s、村民 en c11/c22 近 4s）被评分自动剔除。
- 后续可选：若嫌 1.7B 仍不够“戏”，用 VoiceDesign 选中的音频作参考音，走“VoiceDesign → Base 克隆”固定每个角色声线；或租 1 小时 GPU 上 IndexTTS-2.5 做情绪上限对照。
