# -*- coding: utf-8 -*-
"""Qwen3-TTS 本机 CPU 试跑：CustomVoice / VoiceDesign 两个变体通用。
用法:
  python try_qwen.py --model <dir> --mode custom --speaker Eric --text "全乱套啦！！" --instruct "用慌乱、着急、大嗓门的语气说" --out out.wav
  python try_qwen.py --model <dir> --mode design --text "全乱套啦！！" --instruct "一个毛躁的少年声音，语速快，带着慌乱" --out out.wav
"""
import argparse, json, os, sys, time

import torch
import soundfile as sf
from qwen_tts import Qwen3TTSModel


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', required=True)
    ap.add_argument('--mode', choices=['custom', 'design'], required=True)
    ap.add_argument('--text', required=True)
    ap.add_argument('--speaker', default='Vivian')
    ap.add_argument('--instruct', default='')
    ap.add_argument('--language', default='Chinese')
    ap.add_argument('--out', required=True)
    ap.add_argument('--dtype', default='float32', choices=['float32', 'bfloat16'])
    ap.add_argument('--threads', type=int, default=0)
    ap.add_argument('--seed', type=int, default=0)
    a = ap.parse_args()

    if a.threads:
        torch.set_num_threads(a.threads)
    if a.seed:
        torch.manual_seed(a.seed)

    dtype = torch.bfloat16 if a.dtype == 'bfloat16' else torch.float32
    t0 = time.time()
    model = Qwen3TTSModel.from_pretrained(
        a.model, device_map='cpu', dtype=dtype, attn_implementation='sdpa',
    )
    load_s = time.time() - t0
    print('load_seconds', round(load_s, 1), 'threads', torch.get_num_threads(), flush=True)

    t1 = time.time()
    if a.mode == 'custom':
        wavs, sr = model.generate_custom_voice(
            text=a.text, language=a.language, speaker=a.speaker, instruct=(a.instruct or None),
        )
    else:
        wavs, sr = model.generate_voice_design(
            text=a.text, language=a.language, instruct=a.instruct,
        )
    gen_s = time.time() - t1
    w = wavs[0]
    dur = len(w) / float(sr)
    sf.write(a.out, w, sr)
    print(json.dumps({
        'out': a.out, 'sr': sr, 'dur': round(dur, 2),
        'gen_seconds': round(gen_s, 1), 'rtf': round(gen_s / max(dur, 1e-6), 2),
    }, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
