# -*- coding: utf-8 -*-
"""构建 21 个角色的台词成片（zh + en）：[sfx...] + [say...] 按 voiceover-spec.json 拼接、归一、混音。
   输出：one-night-werewolf/quotes/{zh,en}/<id>.mp3
   对照副本：_onuw-sfx-plan/new-sfx/<id>.mp3（zh）
   报告：_onuw-sfx-plan/voiceover/build-report.json
   用法：python build_quotes.py            # 全部
         python build_quotes.py --only drunk,werewolf
         python build_quotes.py --lang zh
"""
import asyncio, json, os, re, subprocess, sys, wave, math, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
PLAN = os.path.dirname(HERE)
ROOT = os.path.abspath(os.path.join(PLAN, '..'))
WEB = os.path.join(ROOT, 'one-night-werewolf')
TMP = os.path.join(HERE, '_tmp')
FF = r'C:/Users/chenj/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe'
SRC = os.path.join(HERE, 'sfx-src')
SPEC_PATH = os.path.join(PLAN, 'voiceover-spec.json')   # 当前 = v2（台词真源 audio-spec）；v1 存档为 voiceover-spec.v1.json

# sfx 片段定义：源文件、起点、最长可用时长（按能量包络人工选段）
SFX = {
    'burp':     dict(file='burp.mp3',      at=0.00, max=0.56),
    'wolf_howl': dict(file='wolf_howl.mp3', at=0.95, max=3.60),
    'wolf_growl': dict(file='growl.mp3',   at=0.00, max=2.30),
    'snore':    dict(file='snore.mp3',     at=0.15, max=2.40),
    'bubbling': dict(file='bubbling.mp3',  at=0.05, max=3.90),
    'yawn':     dict(file='yawn.mp3',      at=0.15, max=1.60),
    'whoosh':   dict(file='whoosh.mp3',    at=0.45, max=1.30),
    'whistle':  dict(file='whistle.mp3',   at=0.00, max=1.10),
    'gun_cock': dict(file='gun_cock.mp3',  at=0.00, max=0.29),
    'dog_bark': dict(file='dog_bark.mp3',  at=0.00, max=0.22),
    'ding':     dict(file='ding.mp3',      at=0.00, max=0.27),
    'card_swipe': dict(file='card_swipe.mp3', at=2.88, max=0.46),
    'glass_clink': dict(file='ding.mp3',   at=0.00, max=0.27),
    'slap':     dict(file='clap.mp3',      at=0.00, max=0.30),
    'blanket':  dict(file='blanket.mp3',   at=0.50, max=2.20),
    'sniff':    dict(file='sniff.mp3',     at=0.00, max=0.85),
    'latch':    dict(file='latch.mp3',     at=1.45, max=0.70),
    'clap':     dict(file='clap.mp3',      at=0.00, max=0.30),
    'click':    dict(file='click.mp3',     at=0.00, max=0.28),
    'pot_clank': dict(file='pot_clank.mp3', at=0.00, max=0.37),
    'wood_tiles': dict(file='wood_tiles.mp3', at=0.30, max=1.70),
    'jingle':   dict(file='jingle.mp3',    at=1.70, max=1.30),
    'stamp':    dict(file='stamp.mp3',     at=0.00, max=0.39),
    'gasp':     dict(file='gasp.mp3',      at=0.25, max=0.65),
    'marbles':  dict(file='marbles.mp3',   at=1.15, max=1.50),
    'wolf_howl2': dict(file='wolf_howl.mp3', at=2.60, max=1.10),
    'hm_yes':   dict(file='hm_yes.mp3',    at=0.00, max=1.00),
    'hm_f':     dict(file='hm_f.mp3',      at=0.00, max=0.95),
    'hm_m':     dict(file='hm_m.mp3',      at=0.00, max=0.68),
    'hm_think': dict(file='hm_think.mp3',  at=0.35, max=1.00),
    'huh':      dict(file='huh.mp3',       at=0.04, max=0.36),
    'hmph':     dict(file='hmph.mp3',      at=0.00, max=0.42),
    'hey':      dict(file='hey.mp3',       at=0.00, max=0.36),
    'ahh':      dict(file='ahh.mp3',       at=0.00, max=0.76),
    'ugh':      dict(file='ugh.mp3',       at=0.25, max=0.46),
    'laugh_m':  dict(file='laugh_m.mp3',   at=0.05, max=0.95),
    'giggle':   dict(file='giggle.mp3',    at=0.32, max=0.85),
    'door_creak': dict(file='door_creak.mp3', at=1.05, max=0.72),
    'yawn2':    dict(file='yawn_m1.mp3',   at=0.30, max=2.60),
    'yawn3':    dict(file='yawn_hi.wav',   at=0.00, max=1.45),
    'clown_laugh': dict(file='clown_laugh.mp3', at=0.05, max=1.25),
    'shotgun':  dict(file='shotgun.mp3',   at=0.00, max=0.55),
    'pi_mix':   dict(file='pi_mix.wav',    at=0.00, max=2.40),
    'pipi':     dict(file='pipi.wav',      at=0.00, max=0.45),
    'he_zh':    dict(file='he_zh.mp3',     at=0.18, max=0.45),
    'he_en':    dict(file='he_en.mp3',     at=0.00, max=0.35),
}
VOICE_RMS = -19.0      # 人声段目标 RMS（dBFS）；sfx 亦以此为准 + gain
SFX_PEAK = -4.0        # （未用）旧口径：峰值归一
SFX_RMS_BASE = -19.0   # sfx 先按 RMS 对齐人声档，再叠加 gain
MASTER_PEAK = -1.5     # 成片峰值上限
LANGS = ('zh', 'en')


def run(args):
    p = subprocess.run(args, capture_output=True)
    if p.returncode != 0:
        raise RuntimeError('ffmpeg failed: ' + p.stderr.decode('utf-8', 'ignore')[-400:])
    return p


def vol(path):
    p = subprocess.run([FF, '-hide_banner', '-nostats', '-i', path, '-af', 'volumedetect', '-f', 'null', '-'],
                       capture_output=True)
    t = p.stderr.decode('utf-8', 'ignore')
    mean = float(re.search(r'mean_volume: ([-0-9.]+)', t).group(1))
    mx = float(re.search(r'max_volume: ([-0-9.]+)', t).group(1))
    return mean, mx


def dur_of(path):
    p = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                       capture_output=True)
    return float(p.stdout.decode().strip())


def sil_wav(path, sec=0.14):
    n = int(44100 * sec)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100)
        w.writeframes(b'\x00\x00' * n)
    return path


async def tts_async(text, voice, rate, pitch, out_mp3):
    import edge_tts
    kw = {}
    if rate: kw['rate'] = rate
    if pitch: kw['pitch'] = pitch
    c = edge_tts.Communicate(text, voice, **kw)
    await c.save(out_mp3)


def tts(text, voice, rate, pitch, out_mp3, tries=3):
    last = None
    for _ in range(tries):
        try:
            asyncio.run(tts_async(text, voice, rate, pitch, out_mp3))
            if os.path.exists(out_mp3) and os.path.getsize(out_mp3) > 1200:
                return
            last = 'empty'
        except Exception as e:  # noqa
            last = e
    raise RuntimeError(f'tts failed {voice} {text[:12]}: {last}')


def make_sfx_seg(seg, out):
    defn = SFX[seg['id']]
    src = os.path.join(SRC, defn['file'])
    d = round(min(float(seg.get('dur', 0.8)), defn['max']), 2)
    gain = float(seg.get('gain', 0))
    tmp = out + '.raw.wav'
    run([FF, '-y', '-hide_banner', '-loglevel', 'error', '-ss', str(defn['at']), '-t', str(d), '-i', src,
         '-af', f'aresample=44100,highpass=f=90,afade=t=in:d=0.012,afade=t=out:st={max(0, d - 0.06):.2f}:d=0.06',
         '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', tmp])
    mean, mx = vol(tmp)
    # sfx 按 RMS 对齐人声档 + gain，但最大只抬 +12 dB：安静的拟音/气声素材不会被连底噪一起放大
    scale = min((VOICE_RMS + gain) - mean, 12.0)
    run([FF, '-y', '-hide_banner', '-loglevel', 'error', '-i', tmp, '-af', f'volume={scale:.2f}dB',
         '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', out])
    os.remove(tmp)
    return d


def make_say_seg(seg, out):
    """念白段：seg['wav'] 存在时直接用本地生成的 wav（Qwen3-TTS VoiceDesign / Base），
       否则回落 edge-tts（旧 v3 路径）。两者都走同一套首尾静音裁剪 + 归一。"""
    use_wav = bool(seg.get('wav'))
    raw = out + ('.raw.wav' if use_wav else '.raw.mp3')
    if use_wav:
        src = os.path.join(HERE, seg['wav'])
        if not os.path.exists(src):
            raise RuntimeError('missing say wav: ' + src)
        run([FF, '-y', '-hide_banner', '-loglevel', 'error', '-i', src,
             '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', raw])
    else:
        tts(seg['text'], seg['voice'], seg.get('rate', ''), seg.get('pitch', ''), raw)
    fx = (seg.get('fx') or '').strip().strip(',')
    # 本地生成的人声自带语气与气声，不再叠加变声滤镜；只做首尾静音裁剪
    if use_wav:
        fx = ''
    trim = ('aresample=44100,'
            'silenceremove=start_periods=1:start_duration=0.02:start_threshold=-40dB:detection=peak,'
            'areverse,silenceremove=start_periods=1:start_duration=0.03:start_threshold=-34dB:detection=peak,areverse,'
            'areverse,apad=pad_dur=0.02,areverse')
    chain = trim + (',' + fx if fx else '')
    tmp = out + '.trim.wav'
    run([FF, '-y', '-hide_banner', '-loglevel', 'error', '-i', raw, '-af', chain,
         '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', tmp])
    mean, mx = vol(tmp)
    if use_wav:
        # 本地人声：拉到人声档 -19 dBFS，但最多抬 +8 dB、且峰值不超 -1.5 dBFS（气声/低语不硬抬爆）
        gain = min(VOICE_RMS - mean, 8.0, -1.5 - mx)
    else:
        gain = VOICE_RMS - mean
    run([FF, '-y', '-hide_banner', '-loglevel', 'error', '-i', tmp, '-af', f'volume={gain:.2f}dB',
         '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', out])
    os.remove(raw); os.remove(tmp)
    return dur_of(out)


def build_one(role, lang):
    rid = role['id']
    segs = role[lang]['segments']
    parts = []
    wdir = os.path.join(TMP, f'{rid}_{lang}')
    os.makedirs(wdir, exist_ok=True)
    prev_type = None
    for i, seg in enumerate(segs):
        out = os.path.join(wdir, f'{i:02d}_{seg["type"]}.wav')
        if seg['type'] == 'sfx':
            d = make_sfx_seg(seg, out)
        else:
            d = make_say_seg(seg, out)
        if parts:
            if prev_type == 'sfx' and seg['type'] == 'say':
                gap = 0.14
            elif prev_type == 'say' and seg['type'] == 'say':
                gap = 0.05
            elif prev_type == 'say':
                gap = 0.09
            else:
                gap = 0.12
            gapw = os.path.join(wdir, f'gap{i}.wav')
            sil_wav(gapw, gap)
            parts.append(gapw)
        parts.append(out)
        prev_type = seg['type']
    lst = os.path.join(wdir, 'list.txt')
    with open(lst, 'w', encoding='utf-8') as f:
        for p in parts:
            f.write("file '%s'\n" % p.replace('\\', '/').replace("'", "'\\''"))
    master = os.path.join(wdir, 'master.wav')
    run([FF, '-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst,
         '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', master])
    mean, mx = vol(master)
    lim = ''
    if mx > MASTER_PEAK:
        lim = f'volume={MASTER_PEAK - mx:.2f}dB,'
    outdir = os.path.join(WEB, 'quotes', lang)
    os.makedirs(outdir, exist_ok=True)
    out_mp3 = os.path.join(outdir, rid + '.mp3')
    run([FF, '-y', '-hide_banner', '-loglevel', 'error', '-i', master,
         '-af', f'{lim}alimiter=limit=0.80', '-ac', '1', '-ar', '44100', '-b:a', '96k', '-codec:a', 'libmp3lame', out_mp3])
    mean2, mx2 = vol(out_mp3)
    return dict(id=rid, lang=lang, dur=round(dur_of(out_mp3), 2), rms=mean2, peak=mx2,
                bytes=os.path.getsize(out_mp3), sfx=[s['id'] for s in segs if s['type'] == 'sfx'],
                text=' '.join(s['text'] for s in segs if s['type'] == 'say'), voice=[s['voice'] for s in segs if s['type'] == 'say'], wav=[bool(s.get('wav')) for s in segs if s['type'] == 'say'])


def main():
    only = None; langs = LANGS
    for i, a in enumerate(sys.argv):
        if a == '--only' and i + 1 < len(sys.argv):
            only = set(sys.argv[i + 1].split(','))
        if a == '--lang' and i + 1 < len(sys.argv):
            langs = (sys.argv[i + 1],)
    spec = json.load(open(SPEC_PATH, encoding='utf-8'))
    os.makedirs(TMP, exist_ok=True)
    rep_path = os.path.join(HERE, 'build-report.json')
    report = json.load(open(rep_path, encoding='utf-8')) if os.path.exists(rep_path) else {}
    ok, fail = 0, []
    for role in spec['roles']:
        if role.get('skip'):
            continue
        rid = role['id']
        if only and rid not in only:
            continue
        for lang in langs:
            key = f'{rid}:{lang}'
            try:
                info = build_one(role, lang)
                report[key] = info
                ok += 1
                print(f"  {key:18s} {info['dur']:4.2f}s rms {info['rms']:6.1f} peak {info['peak']:5.1f}  {'+'.join(info['sfx']) or '-'} | {info['text']}")
            except Exception as e:  # noqa
                fail.append((key, str(e)[:160]))
                print(f'  {key}: FAIL {e}')
    json.dump(report, open(rep_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    # 对照副本（zh）
    newdir = os.path.join(PLAN, 'new-sfx'); os.makedirs(newdir, exist_ok=True)
    for k, v in report.items():
        if k.endswith(':zh'):
            src = os.path.join(WEB, 'quotes', 'zh', v['id'] + '.mp3')
            if os.path.exists(src):
                shutil.copyfile(src, os.path.join(newdir, v['id'] + '.mp3'))
    print(f'done ok={ok} fail={len(fail)}')
    for k, e in fail:
        print('  FAIL', k, e)


if __name__ == '__main__':
    main()
