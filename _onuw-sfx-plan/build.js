/* 把 audio-spec.json + old-meta.json 注入 template.html → index.html（单文件，离线可开） */
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const tpl = fs.readFileSync(path.join(dir, 'template.html'), 'utf8');
const spec = JSON.parse(fs.readFileSync(path.join(dir, 'audio-spec.json'), 'utf8'));
const oldMeta = JSON.parse(fs.readFileSync(path.join(dir, 'old-meta.json'), 'utf8'));

if (!spec.roles || spec.roles.length !== 22) throw new Error('roles != 22');
const ids = new Set(spec.roles.map(r => r.id));
if (ids.size !== 22) throw new Error('duplicate role ids');
const fams = new Set((spec.meta.families || []).map(f => f.key));
spec.roles.forEach(r => { if (!fams.has(r.family)) throw new Error('bad family ' + r.id); });

/* 新版成片清单：扫 new-sfx/，时长与句意取 voiceover/build-report.json 的 zh 条目 */
const newDir = path.join(dir, 'new-sfx');
const newMeta = {};
if (fs.existsSync(newDir)) {
  let rep = {};
  try { rep = JSON.parse(fs.readFileSync(path.join(dir, 'voiceover', 'build-report.json'), 'utf8')); } catch (e) {}
  fs.readdirSync(newDir).filter(f => f.endsWith('.mp3')).forEach(f => {
    const id = f.replace('.mp3', '');
    const r = rep[id + ':zh'] || {};
    newMeta[id] = { dur: r.dur || null, rms: r.rms || null, peak: r.peak || null, sfx: r.sfx || [], text: r.text || '', voice: r.voice || [] };
  });
}

const out = tpl
  .replace('/*__SPEC__*/null', JSON.stringify(spec).replace(/</g, '\\u003c'))
  .replace('/*__OLDMETA__*/null', JSON.stringify(oldMeta).replace(/</g, '\\u003c'))
  .replace('/*__NEWMETA__*/null', JSON.stringify(newMeta).replace(/</g, '\\u003c'));

fs.writeFileSync(path.join(dir, 'index.html'), out);
console.log('index.html', (out.length / 1024).toFixed(1) + 'KB', 'roles', spec.roles.length, 'new', Object.keys(newMeta).length);
