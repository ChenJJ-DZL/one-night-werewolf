# -*- coding: utf-8 -*-
"""合成/拼装两个没有现成素材的音效（CC0 源或纯合成）：
   pipi.wav   —— 守夜人起手「pi-pi」两声短哨（从 referee whistle 素材切两段稳态，加淡入淡出）
   pi_mix.wav —— 研究员：激烈键盘敲击（keyboard CC0）叠加延迟 1.0s 的「电波嘀嘀嘀」（1100Hz 三连短音）
输出到 sfx-src/
"""
import os, subprocess, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'sfx-src')
FF = r'C:/Users/chenj/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe'
SR = 44100


def load_mono(name):
    raw = subprocess.run([FF, '-v', 'error', '-i', os.path.join(SRC, name), '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         capture_output=True).stdout
    return np.frombuffer(raw, dtype='<i2').astype(np.float32) / 32768.0


def save(name, x):
    x = np.clip(x, -1.0, 1.0)
    p = os.path.join(SRC, name)
    with wave.open(p, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    print('wrote', p, round(len(x) / SR, 2), 's')


def fade(x, in_ms=10, out_ms=12):
    i = int(SR * in_ms / 1000); o = int(SR * out_ms / 1000)
    y = x.copy()
    if i > 0: y[:i] *= np.linspace(0, 1, i, dtype=np.float32)
    if o > 0: y[-o:] *= np.linspace(1, 0, o, dtype=np.float32)
    return y


def make_pipi():
    w = load_mono('whistle.mp3')
    a = fade(w[int(0.18 * SR):int(0.30 * SR)] * 0.55)
    b = fade(w[int(0.42 * SR):int(0.54 * SR)] * 0.55)
    gap = np.zeros(int(0.09 * SR), dtype=np.float32)
    tail = np.zeros(int(0.12 * SR), dtype=np.float32)
    save('pipi.wav', np.concatenate([a, gap, b, tail]))


def make_pi_mix():
    kb = load_mono('keyboard.mp3')
    kb = fade(kb[int(0.20 * SR):int(0.20 * SR) + int(2.4 * SR)])
    n = len(kb)
    # 三段嘀：1100Hz 正弦 90ms，起点 1.0s / 1.2s / 1.4s
    for t0 in (1.0, 1.2, 1.4):
        d = int(0.09 * SR)
        t = np.arange(d, dtype=np.float32) / SR
        beep = 0.34 * np.sin(2 * np.pi * 1100 * t) * np.minimum(1.0, np.minimum(t / 0.006, (t[-1] - t) / 0.012 + 0.3))
        s = int(t0 * SR); e = min(n, s + d)
        if s < n:
            kb[s:e] += beep[:e - s]
    save('pi_mix.wav', kb)



def make_yawn_hi():
    """高调渐强哈欠：取 Windwalk_Entertainment「Yawn/Yawning」(CC0) 0.80–2.22s 的高调/明亮哈欠，
       把前 0.72s 的起音按 dB 线性抬高 9 dB（-9 dB → 0 dB），做出明显的「渐强」爬坡。"""
    y = load_mono('yawn_f6.mp3')[int(0.80 * SR):int(2.22 * SR)].copy()
    n = len(y)
    ramp = int(0.72 * SR)
    g = np.ones(n, dtype=np.float32)
    db = np.linspace(-9.0, 0.0, ramp, dtype=np.float32)
    g[:ramp] = np.power(10.0, db / 20.0)
    y = fade(y * g, in_ms=8, out_ms=25)
    save('yawn_hi.wav', y)


if __name__ == '__main__':
    make_pipi()
    make_pi_mix()
    make_yawn_hi()
