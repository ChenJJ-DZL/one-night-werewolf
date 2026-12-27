# -*- coding: utf-8 -*-
"""把选中的 VoiceDesign 候选写进配音流水线：
   - 读 picks.json（{role: {zh: seed, en: seed}}；不存在则按与预览页一致的综合评分自动选）
   - 复制为 _onuw-sfx-plan/voiceover/qwen/<lang>/<id>.wav
   - 改写 voiceover-spec.json：该角色唯一的 say 段加 `wav` / `instruct` 字段（voice 标 qwen3-tts-1.7b-voicedesign）
用法：python apply_picks.py [--write-defaults]
"""
import argparse, json, os, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PLAN = os.path.abspath(os.path.join(HERE, '..', '_onuw-sfx-plan'))
VO = os.path.join(PLAN, 'voiceover')
VD = os.path.join(HERE, 'out', 'vd')
sys.path.insert(0, HERE)
from vd_roles import ROLES  # noqa: E402

NAMES = {r['id']: r for r in ROLES}


def auto_score(c):
    pen = 0.0
    if c.get('clip'): pen += 10
    if c.get('peak') is not None and c['peak'] > -2: pen += 3
    d = c['dur']
    if d < 0.7: pen += (0.7 - d) * 12
    if d > 2.6: pen += (d - 2.6) * 5
    if (c.get('tail') or 0) > 0.45: pen += ((c.get('tail') or 0) - 0.45) * 4
    return min(c.get('f0_sd') or 0, 6.0) * 0.5 + min(c.get('env_sd') or 0, 12.0) * 0.25 - pen


def auto_pick():
    meta = json.load(open(os.path.join(VD, 'meta.json'), encoding='utf-8'))
    ana = json.load(open(os.path.join(VD, 'analysis.json'), encoding='utf-8'))
    picks = {}
    for r in ROLES:
        rid = r['id']; picks[rid] = {}
        for lang in ('zh', 'en'):
            seeds = sorted({k.split(':')[2] for k in meta if k.startswith(f'{rid}:{lang}:')})
            cands = []
            for sd in seeds:
                m = meta[f'{rid}:{lang}:{sd}']; a = ana.get(rid, {}).get(lang, {}).get(sd, {})
                cands.append(dict(seed=sd, dur=m['dur'], rms=m['rms'], peak=m['peak'], f0_sd=a.get('f0_sd'),
                                  env_sd=a.get('env_sd'), tail=a.get('tail'), clip=a.get('clip', 0)))
            best = max(cands, key=auto_score)
            picks[rid][lang] = int(best['seed'])
    return picks


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--write-defaults', action='store_true')
    a = ap.parse_args()
    pick_path = os.path.join(VD, 'picks.json')
    if a.write_defaults or not os.path.exists(pick_path):
        picks = auto_pick()
        json.dump(picks, open(pick_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('wrote default picks ->', pick_path)
    else:
        picks = json.load(open(pick_path, encoding='utf-8'))
        print('using', pick_path)

    # 复制 wav
    meta = json.load(open(os.path.join(VD, 'meta.json'), encoding='utf-8'))
    qdir = os.path.join(VO, 'qwen')
    for rid, langs in picks.items():
        for lang in ('zh', 'en'):
            sd = str(langs[lang])
            src = os.path.join(VD, meta[f'{rid}:{lang}:{sd}']['file'])
            dst = os.path.join(qdir, lang, rid + '.wav')
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(src, dst)
    print('copied wavs ->', qdir)

    # 备份 v3 并改写 spec
    spec_path = os.path.join(PLAN, 'voiceover-spec.json')
    spec = json.load(open(spec_path, encoding='utf-8'))
    v3 = os.path.join(PLAN, 'voiceover-spec.v3.json')
    if spec['meta'].get('version') == 'v3' and not os.path.exists(v3):
        shutil.copyfile(spec_path, v3)
    n = 0
    for role in spec['roles']:
        rid = role['id']
        if rid not in NAMES or role.get('skip'):
            continue
        for lang in ('zh', 'en'):
            says = [s for s in role[lang]['segments'] if s['type'] == 'say']
            assert len(says) == 1, f'{rid} {lang} say count {len(says)}'
            s = says[0]
            s['text'] = NAMES[rid][lang]
            s['wav'] = f'qwen/{lang}/{rid}.wav'
            s['voice'] = 'qwen3-tts-1.7b-voicedesign'
            s['instruct'] = NAMES[rid][lang + '_ins']
            s['seed'] = picks[rid][lang]
            s['rate'] = ''
            s['pitch'] = ''
            s['fx'] = ''
            n += 1
    spec['meta']['version'] = 'v5'
    spec['meta']['note'] = ('台词唯一真源 = audio-spec.json 的 title/sequence。v5（v1.0.16）：18 个角色按用户逐条意见重排拟声/台词'
                            '（villager 去被褥、alphawolf 去落印改短嚎、mysticwolf 三嗅+满意嗯、minion 轻声请命、mason pi-pi+两声嗯、'
                            'seer 空灵女声、apprentice 童声、pi 键盘+电波、robber 去嘿、idiot 整句哎呀、doppelganger 呵+吸+台词、'
                            'insomniac 门吱呀+哈欠、hunter 上膛+有胆子就来、cursed 只留倒吸+别看我、prince 哼并入念白、tanner 小丑狂笑+有本事投我）；'
                            '14 个有台词角色的 say 段由 Qwen3-TTS-12Hz-1.7B-VoiceDesign（本机 CPU）生成，中英同候选号。v4 存档 voiceover-spec.v4.json。')
    json.dump(spec, open(spec_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('spec updated v4, say segments:', n)


if __name__ == '__main__':
    main()
