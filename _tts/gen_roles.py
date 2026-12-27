# -*- coding: utf-8 -*-
"""用 Qwen3-TTS-1.7B-VoiceDesign（CPU）为 12 个有台词的角色批量生成候选声线。
每个角色 1 段声线描述（中文/英文各一份 instruct）+ 3 个随机种子候选。
输出：out/vd/<id>_<lang>_c<k>.wav 与 out/vd/meta.json
用法：python gen_roles.py [--langs zh,en] [--seeds 11,22,33] [--batch 4] [--only drunk,prince]
"""
import argparse, json, os, sys, time

import numpy as np
import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, 'models', 'qwen3-tts-1.7b-voicedesign')
OUT = os.path.join(HERE, 'out', 'vd')

# id, 台词文真源（voiceover-spec.json v3 的 say.text），中/英声线描述
from vd_roles import ROLES



def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--langs', default='zh,en')
    ap.add_argument('--seeds', default='11,22,33')
    ap.add_argument('--batch', type=int, default=4)
    ap.add_argument('--only', default='')
    ap.add_argument('--threads', type=int, default=0)
    a = ap.parse_args()
    langs = [x for x in a.langs.split(',') if x]
    seeds = [int(x) for x in a.seeds.split(',') if x]
    only = set(x for x in a.only.split(',') if x)
    roles = [r for r in ROLES if (not only or r['id'] in only)]
    if a.threads:
        torch.set_num_threads(a.threads)

    os.makedirs(OUT, exist_ok=True)
    meta_path = os.path.join(OUT, 'meta.json')
    meta = json.load(open(meta_path, encoding='utf-8')) if os.path.exists(meta_path) else {}

    t0 = time.time()
    model = Qwen3TTSModel.from_pretrained(MODEL, device_map='cpu', dtype=torch.float32, attn_implementation='sdpa')
    print('loaded in %.1fs, threads %d' % (time.time() - t0, torch.get_num_threads()), flush=True)

    for lang in langs:
        language = 'Chinese' if lang == 'zh' else 'English'
        for seed in seeds:
            for b in range(0, len(roles), a.batch):
                chunk = roles[b:b + a.batch]
                texts = [r[lang] for r in chunk]
                ins = [r[lang + '_ins'] for r in chunk]
                torch.manual_seed(seed)
                t1 = time.time()
                wavs, sr = model.generate_voice_design(text=texts, instruct=ins, language=[language] * len(texts))
                dt = time.time() - t1
                for r, w in zip(chunk, wavs):
                    fn = f"{r['id']}_{lang}_c{seed}.wav"
                    sf.write(os.path.join(OUT, fn), w, sr)
                    dur = round(len(w) / float(sr), 2)
                    meta[f"{r['id']}:{lang}:{seed}"] = dict(
                        id=r['id'], lang=lang, seed=seed, file=fn, dur=dur, sr=int(sr),
                        rms=round(float(20 * np.log10(max(1e-9, float(np.sqrt(np.mean(np.square(w.astype(np.float64)))))))), 2),
                        peak=round(float(20 * np.log10(max(1e-9, float(np.max(np.abs(w)))))), 2),
                    )
                    print(f"  {r['id']:13s} {lang} seed{seed}  {dur:4.2f}s  batch {dt:4.1f}s  {fn}", flush=True)
                json.dump(meta, open(meta_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
