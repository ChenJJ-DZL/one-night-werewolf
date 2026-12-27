# -*- coding: utf-8 -*-
"""生成 VoiceDesign 候选试听页 out/vd/preview.html（12 角色 × 中英 × 3 候选，可试听、可标记选用）。"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vd_roles import ROLES  # noqa: E402

VD = os.path.join(HERE, 'out', 'vd')
NAMES = {
    'villager': '村民', 'drunk': '酒鬼', 'mysticwolf': '神秘狼人', 'dreamwolf': '睡狼',
    'apprentice': '见习预言家', 'robber': '强盗', 'idiot': '傻瓜', 'sentinel': '哨兵',
    'doppelganger': '变形幽灵', 'cursed': '受诅咒者', 'prince': '王子', 'tanner': '厌世者',
}

meta = json.load(open(os.path.join(VD, 'meta.json'), encoding='utf-8'))
ana_path = os.path.join(VD, 'analysis.json')
ana = json.load(open(ana_path, encoding='utf-8')) if os.path.exists(ana_path) else {}

items = []
for r in ROLES:
    rid = r['id']
    for lang in ('zh', 'en'):
        cands = []
        seeds = sorted({k.split(':')[2] for k in meta if k.startswith(rid + ':' + lang + ':')})
        for sd in seeds:
            m = meta[f'{rid}:{lang}:{sd}']
            a = (ana.get(rid, {}).get(lang, {}) or {}).get(sd, {})
            cands.append(dict(seed=sd, file=m['file'], dur=m['dur'], rms=m['rms'], peak=m['peak'],
                              f0=a.get('f0'), f0_sd=a.get('f0_sd'), f0_range=a.get('f0_range'),
                              env_sd=a.get('env_sd'), tail=a.get('tail'), clip=a.get('clip', 0)))
        # 推荐：无削波、峰值不顶格、时长 0.7–2.6s、尾静音<0.9s，再按 音高起伏*0.6+能量起伏*0.25 打分
        def score(c):
            pen = 0.0
            if c.get('clip'): pen += 10
            if c.get('peak') is not None and c['peak'] > -2: pen += 3
            d = c['dur']
            if d < 0.7: pen += (0.7 - d) * 12
            if d > 2.6: pen += (d - 2.6) * 5
            if (c.get('tail') or 0) > 0.45: pen += ((c.get('tail') or 0) - 0.45) * 4
            s = min(c.get('f0_sd') or 0, 6.0) * 0.5 + min(c.get('env_sd') or 0, 12.0) * 0.25 - pen
            return s
        best = max(cands, key=score)['seed'] if cands else None
        try:
            _picks = json.load(open(os.path.join(VD, 'picks.json'), encoding='utf-8'))
            if rid in _picks and lang in _picks[rid]:
                best = int(_picks[rid][lang])
        except Exception:
            pass
        for c in cands:
            c['pick'] = (int(c['seed']) == int(best))
        items.append(dict(id=rid, name=NAMES.get(rid, rid), lang=lang, text=r[lang], instruct=r[lang + '_ins'], cands=cands))

HTML = r'''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<link rel="icon" href="data:," />
<title>壹夜狼 · 角色声线候选（VoiceDesign 1.7B）</title>
<style>
:root{--bg:#0b0712;--bg2:#120d1c;--card:#171122;--line:#2c2340;--text:#ece7f5;--muted:#9a92b3;--gold:#d8b25a;--red:#e2564e;--green:#4fb37a}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(1200px 600px at 50% -100px,#1d1530 0%,var(--bg) 60%);color:var(--text);font:14px/1.6 "PingFang SC","Microsoft YaHei",system-ui,sans-serif}
header{padding:28px 20px 12px;max-width:1180px;margin:0 auto}
h1{font-size:22px;margin:0 0 6px;letter-spacing:1px}
.sub{color:var(--muted);font-size:13px}
.bar{position:sticky;top:0;z-index:5;background:rgba(11,7,18,.92);backdrop-filter:blur(6px);border-bottom:1px solid var(--line);padding:10px 20px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.bar .sp{flex:1}
.tab{background:var(--card);border:1px solid var(--line);color:var(--text);border-radius:999px;padding:5px 14px;font-size:13px;cursor:pointer}
.tab[aria-selected="true"]{background:var(--gold);color:#1b1322;border-color:var(--gold);font-weight:700}
.btn{background:var(--gold);color:#1b1322;border:none;border-radius:999px;padding:6px 16px;font-size:13px;font-weight:700;cursor:pointer}
.btn.ghost{background:transparent;color:var(--gold);border:1px solid var(--gold)}
main{max-width:1180px;margin:0 auto;padding:14px 20px 60px;display:grid;gap:14px}
.role{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px}
.rhead{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
.rname{font-size:17px;font-weight:700;color:var(--gold)}
.rtext{font-size:15px}
.ins{color:var(--muted);font-size:12.5px;margin:4px 0 10px;border-left:2px solid var(--line);padding-left:8px}
.cands{display:grid;gap:8px}
.cand{display:grid;grid-template-columns:34px 54px 64px 1fr auto;gap:10px;align-items:center;background:var(--bg2);border:1px solid var(--line);border-radius:10px;padding:7px 10px;cursor:pointer}
.cand.sel{border-color:var(--gold);box-shadow:0 0 0 1px var(--gold) inset}
.play{width:30px;height:30px;border-radius:50%;border:1px solid var(--gold);background:transparent;color:var(--gold);cursor:pointer;font-size:12px}
.play.playing{background:var(--gold);color:#1b1322}
.tag{font-size:12px;color:var(--muted)}
.dur{font-variant-numeric:tabular-nums;font-weight:700}
.metrics{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
.badge{font-size:11px;background:rgba(216,178,90,.16);color:var(--gold);border:1px solid rgba(216,178,90,.5);border-radius:999px;padding:1px 8px}
.badge.ok{background:rgba(79,179,122,.12);color:var(--green);border-color:rgba(79,179,122,.45)}
footer{color:var(--muted);font-size:12px;text-align:center;padding:10px 20px 40px}
#out{display:none;white-space:pre-wrap;word-break:break-all;background:var(--bg2);border:1px solid var(--line);border-radius:10px;padding:10px;font-size:12px;max-height:160px;overflow:auto}
.audio{position:fixed;left:-9999px}
@media (max-width:640px){.cand{grid-template-columns:30px 48px 54px 1fr}.cand .badge{grid-column:4;justify-self:end}.metrics{grid-column:1/-1}.bar{padding:8px 12px}main{padding:10px 12px 40px}}
</style>
</head>
<body>
<header>
  <h1>角色声线候选 · VoiceDesign 1.7B（本机 CPU 生成）</h1>
  <div class="sub">12 个有台词的角色 × 中文 / 英文 × 3 个候选（seed 11 / 22 / 33）。每个角色用一段声线描述凭空造声，点 ▶ 试听，点整行标记「我选这条」。带「推荐」角标的是按 无削波 / 峰值余量 / 时长合理 / 音高与能量起伏 综合挑的默认候选。</div>
</header>
<div class="bar">
  <button class="tab" data-lang="zh" aria-selected="true">中文台词</button>
  <button class="tab" data-lang="en" aria-selected="false">English</button>
  <span class="sp"></span>
  <span id="picked" class="tag">已选 0 / 12</span>
  <button class="btn ghost" id="btn-clear">清空标记</button>
  <button class="btn" id="btn-export">导出我的选择</button>
</div>
<main id="main"></main>
<div id="out"></div>
<footer>音频路径：out/vd/&lt;id&gt;_&lt;lang&gt;_c&lt;seed&gt;.wav · 模型 Qwen3-TTS-12Hz-1.7B-VoiceDesign（Apache-2.0） · 生成脚本 _tts/gen_roles.py</footer>
<audio id="player" class="audio"></audio>
<script>
const ITEMS = /*__ITEMS__*/[];
const KEY = 'onuw.vd.pick.v2';
const state = { lang: 'zh', pick: JSON.parse(localStorage.getItem(KEY) || '{}') };
const player = document.getElementById('player');
let playing = null;
function esc(s){ return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

function save(){ localStorage.setItem(KEY, JSON.stringify(state.pick)); }
function play(c, btn){
  if (playing === c.file) { player.pause(); playing = null; syncBtns(); return; }
  playing = c.file; player.src = c.file; player.currentTime = 0;
  player.play().catch(()=>{ playing = null; syncBtns(); });
  syncBtns();
}
function syncBtns(){
  document.querySelectorAll('.play').forEach(b => b.classList.toggle('playing', b.dataset.file === playing && !player.paused));
}
player.addEventListener('ended', () => { playing = null; syncBtns(); });
player.addEventListener('pause', syncBtns);

function render(){
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-selected', b.dataset.lang === state.lang ? 'true' : 'false'));
  const main = document.getElementById('main');
  const list = ITEMS.filter(it => it.lang === state.lang);
  main.innerHTML = list.map(it => {
    const sel = state.pick[it.lang + ':' + it.id];
    const rows = it.cands.map(c => {
      const on = sel === c.seed;
      const metrics = [ '峰值 ' + (c.peak != null ? c.peak.toFixed(1) + ' dB' : '—'), 'F0 ' + (c.f0 || '—') + ' Hz', '音高起伏 ' + (c.f0_sd != null ? c.f0_sd.toFixed(1) + ' 半音' : '—'), '能量起伏 ' + (c.env_sd != null ? c.env_sd.toFixed(1) + ' dB' : '—') ].join(' · ');
      return '<div class="cand' + (on ? ' sel' : '') + '" data-id="' + it.id + '" data-lang="' + it.lang + '" data-seed="' + c.seed + '">'
        + '<button class="play" data-file="' + c.file + '" aria-label="播放">▶</button>'
        + '<span class="tag">候选 ' + c.seed + '</span>'
        + '<span class="dur">' + c.dur.toFixed(2) + 's</span>'
        + '<span class="metrics">' + metrics + '</span>'
        + (c.pick ? '<span class="badge">推荐</span>' : (on ? '<span class="badge ok">已选</span>' : '<span class="badge" style="visibility:hidden">.</span>'))
        + '</div>';
    }).join('');
    return '<section class="role"><div class="rhead"><span class="rname">' + esc(it.name) + '</span><span class="rtext">「' + esc(it.text) + '」</span>' + (sel ? '<span class="badge ok">已选 候选 ' + sel + '</span>' : '') + '</div>'
      + '<div class="ins">声线描述：' + esc(it.instruct) + '</div><div class="cands">' + rows + '</div></section>';
  }).join('');
  // bind
  main.querySelectorAll('.play').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    const row = b.closest('.cand'); const it = list.find(x => x.id === row.dataset.id); const c = it.cands.find(x => x.seed === row.dataset.seed);
    play(c, b);
  }));
  main.querySelectorAll('.cand').forEach(row => row.addEventListener('click', () => {
    const key = row.dataset.lang + ':' + row.dataset.id;
    state.pick[key] = row.dataset.seed; save(); render();
  }));
  const picked = Object.keys(state.pick).filter(k => k.startsWith('zh:')).length;
  const pickedEn = Object.keys(state.pick).filter(k => k.startsWith('en:')).length;
  document.getElementById('picked').textContent = '已选 中文 ' + picked + ' / 12 · 英文 ' + pickedEn + ' / 12';
}
document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => { state.lang = b.dataset.lang; render(); }));
document.getElementById('btn-clear').addEventListener('click', () => { state.pick = {}; save(); render(); });
document.getElementById('btn-export').addEventListener('click', () => {
  const out = {};
  ITEMS.forEach(it => { const s = state.pick[it.lang + ':' + it.id]; if (s) { (out[it.id] = out[it.id] || {})[it.lang] = Number(s); } });
  const txt = JSON.stringify(out, null, 1);
  const box = document.getElementById('out'); box.style.display = 'block'; box.textContent = txt;
  try { navigator.clipboard.writeText(txt); document.getElementById('btn-export').textContent = '已复制'; setTimeout(() => document.getElementById('btn-export').textContent = '导出我的选择', 1500); } catch (e) {}
});
render();
</script>
</body>
</html>
'''
html = HTML.replace('/*__ITEMS__*/[]', json.dumps(items, ensure_ascii=False).replace('</', '<\\/'))
out = os.path.join(VD, 'preview.html')
open(out, 'w', encoding='utf-8').write(html)
print('wrote', out, len(html) // 1024, 'KB', 'items', len(items))
