# -*- coding: utf-8 -*-
"""对 VoiceDesign 候选 wav 做客观声学体检（无法替代人耳，只用来排查坏样本与比较候选）。
指标：时长、RMS、峰值、削波数、首尾静音、F0 中位/标准差(半音)/动态范围、能量包络起伏。
输出：out/vd/analysis.json
用法：python analyze_vd.py [--langs zh,en]
"""
import argparse, glob, json, math, os

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
VD = os.path.join(HERE, 'out', 'vd')


def f0_track(x, sr, fmin=60, fmax=450, hop=0.01, win=0.04):
    """自相关法粗测 F0（只取浊音帧）。返回 Hz 列表。"""
    n_win = int(win * sr)
    n_hop = int(hop * sr)
    out = []
    for i in range(0, len(x) - n_win, n_hop):
        seg = x[i:i + n_win]
        if np.sqrt(np.mean(seg * seg)) < 0.02:
            continue
        seg = seg - np.mean(seg)
        corr = np.correlate(seg, seg, 'full')[n_win - 1:]
        if corr[0] <= 0:
            continue
        lo = int(sr / fmax)
        hi = min(len(corr) - 1, int(sr / fmin))
        segc = corr[lo:hi]
        if len(segc) == 0:
            continue
        k = int(np.argmax(segc)) + lo
        # 倍频纠错：若 2k 处相关度仍很高，说明 argmax 落在半周期上，取真实基频（更低频）
        while 2 * k < len(corr) - 1 and corr[2 * k] > 0.72 * corr[k]:
            k *= 2
        if corr[k] / corr[0] > 0.45:
            out.append(sr / k)
    return out


def analyze(path):
    x, sr = sf.read(path, dtype='float64')
    if x.ndim > 1:
        x = x.mean(axis=1)
    dur = len(x) / sr
    rms = 20 * math.log10(max(1e-9, float(np.sqrt(np.mean(x * x)))))
    peak = 20 * math.log10(max(1e-9, float(np.max(np.abs(x)))))
    clip = int(np.sum(np.abs(x) >= 0.985))
    # 首尾静音（-40 dB 相对阈值）
    thr = 10 ** (-40 / 20) * max(1e-9, float(np.max(np.abs(x))))
    nz = np.where(np.abs(x) > thr)[0]
    lead = float(nz[0] / sr) if len(nz) else dur
    tail = float((len(x) - 1 - nz[-1]) / sr) if len(nz) else dur
    f0 = f0_track(x, sr)
    if len(f0) >= 3:
        f0a = np.array(f0)
        med = float(np.median(f0a))
        st = 12 * np.log2(f0a / med)
        f0_sd_st = float(np.std(st))
        f0_rng_st = float(np.percentile(st, 90) - np.percentile(st, 10))
        f0_med = float(med)
        voiced_ratio = float(len(f0) / max(1, int(dur / 0.01)))
    else:
        f0_med = f0_sd_st = f0_rng_st = voiced_ratio = 0.0
    # 能量包络起伏（20ms 帧）
    hop = int(0.02 * sr)
    env = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) for i in range(0, len(x) - hop, hop)])
    env_db = 20 * np.log10(np.maximum(env, 1e-5))
    env_db = env_db[env_db > env_db.max() - 40]
    env_sd = float(np.std(env_db)) if len(env_db) else 0.0
    return dict(dur=round(dur, 2), rms=round(rms, 1), peak=round(peak, 1), clip=clip,
                lead=round(lead, 2), tail=round(tail, 2),
                f0=round(f0_med, 1), f0_sd=round(f0_sd_st, 2), f0_range=round(f0_rng_st, 2),
                voiced=round(voiced_ratio, 2), env_sd=round(env_sd, 1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--langs', default='zh,en')
    a = ap.parse_args()
    langs = [x for x in a.langs.split(',') if x]
    res = {}
    for p in sorted(glob.glob(os.path.join(VD, '*_*.wav'))):
        base = os.path.basename(p)[:-4]
        parts = base.rsplit('_', 2)
        if len(parts) != 3:
            continue
        rid, lang, cs = parts
        if lang not in langs:
            continue
        r = analyze(p)
        r['seed'] = cs[1:]
        res.setdefault(rid, {}).setdefault(lang, {})[r['seed']] = r
    json.dump(res, open(os.path.join(VD, 'analysis.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for rid, d in res.items():
        for lang in ('zh', 'en'):
            if lang not in d:
                continue
            for seed, r in sorted(d[lang].items()):
                print(f"{rid:13s} {lang} c{seed:>2s}  {r['dur']:4.2f}s  rms {r['rms']:6.1f} peak {r['peak']:5.1f} clip {r['clip']:3d} "
                      f"f0 {r['f0']:5.1f} sd {r['f0_sd']:4.2f}st rng {r['f0_range']:4.1f}st env {r['env_sd']:4.1f}dB "
                      f"lead {r['lead']:.2f} tail {r['tail']:.2f}")


if __name__ == '__main__':
    main()
