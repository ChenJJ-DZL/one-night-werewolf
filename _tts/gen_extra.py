# -*- coding: utf-8 -*-
"""为变形幽灵生成一块「呵」气声冷笑（zh 呵。/ en Heh.）——作为片头独立短音，存 out/vd/extra/。
用法：python gen_extra.py
"""
import json, os, time

import numpy as np
import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, 'models', 'qwen3-tts-1.7b-voicedesign')
OUT = os.path.join(HERE, 'out', 'vd', 'extra')

CASES = [
    dict(lang='zh', language='Chinese', text='呵。',
         instruct='一声轻轻呵出的气声冷笑，短促，像幽灵在耳边吹了一口气。'),
    dict(lang='en', language='English', text='Heh.',
         instruct='A short breathy ghostly chuckle, barely above a whisper.'),
]


def main():
    os.makedirs(OUT, exist_ok=True)
    model = Qwen3TTSModel.from_pretrained(MODEL, device_map='cpu', dtype=torch.float32, attn_implementation='sdpa')
    meta = {}
    for c in CASES:
        for seed in (11, 22, 33):
            torch.manual_seed(seed)
            t0 = time.time()
            wavs, sr = model.generate_voice_design(text=[c['text']], instruct=[c['instruct']], language=[c['language']])
            w = wavs[0]
            fn = f"he_{c['lang']}_c{seed}.wav"
            sf.write(os.path.join(OUT, fn), w, sr)
            dur = round(len(w) / float(sr), 2)
            rms = round(float(20 * np.log10(max(1e-9, float(np.sqrt(np.mean(np.square(w.astype(np.float64)))))))), 1)
            meta[f"{c['lang']}:{seed}"] = dict(file=fn, dur=dur, rms=rms)
            print(f"  he {c['lang']} seed{seed}  {dur:4.2f}s  rms {rms}  {round(time.time()-t0,1)}s", flush=True)
    json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
