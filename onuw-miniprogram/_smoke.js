/* 本地模拟 wx 环境，跑一遍配板页与播报数据生成（不进开发者工具也能查逻辑） */
const store = {};
let appObj = null;
global.wx = {
  getStorageSync: (k) => store[k],
  setStorageSync: (k, v) => { store[k] = v; },
  showToast: (o) => console.log('[toast]', o.title),
  showModal: (o) => console.log('[modal]', o.title, '|', o.content),
  navigateTo: (o) => console.log('[nav]', o.url),
  navigateBack: () => console.log('[back]'),
  request: (o) => { if (o.fail) o.fail(); },
  createInnerAudioContext: () => ({ onError: () => {}, onEnded: () => {}, play: () => {}, stop: () => {}, pause: () => {} })
};
global.App = (o) => { appObj = o; if (o.onLaunch) o.onLaunch.call(o); };
global.getApp = () => appObj;
let pageObj = null;
global.Page = (o) => { pageObj = o; };

require('./app.js');
require('./pages/setup/setup.js');
require('./pages/narrate/narrate.js');

const page = Object.assign({}, pageObj, {
  data: JSON.parse(JSON.stringify(pageObj.data)),
  setData(p) { Object.assign(this.data, p); }
});
page.onLoad();

const d = page.data;
console.log('模式', d.mode, '| 人数', d.players, '| 需牌', d.need, '| 现有', d.total, '| 可开局', d.canDeal);
console.log('分组', d.groups.map((g) => g.label + ':' + g.subtotal).join(' / '));
console.log('预设', d.presets.length, '| 音色', d.voices.length, '| 音色默认', d.voices.filter((v) => v.def)[0].name);
console.log('首行', d.groups[0].rows[0].zh, '上限', d.groups[0].rows[0].max, '| 提示', (d.groups[0].rows[0].hint || '').slice(0, 18));

/* 加一张牌 → 校验变超额；再减回 */
page.onQty({ currentTarget: { dataset: { id: 'villager', delta: 1 } } });
console.log('村民+1 后', page.data.total, page.data.deckText, '预设', page.data.presetId);

/* 发牌（注入一个合法板子） */
const g = getApp().globalData;
g.counts = { villager: 3, werewolf: 2, seer: 1, robber: 1, troublemaker: 1, insomniac: 1 };
g.players = 6;
page.render();
console.log('合法板', page.data.total + '/' + page.data.need, page.data.canDeal ? 'OK' : 'FAIL');
page.onDeal();
console.log('步数', g.steps.length, '| 首幕', g.steps[0].type, '|', g.steps[0].open.zh.slice(0, 16));
const roles = g.steps.filter((s) => s.type === 'role').map((s) => s.roleId);
console.log('角色幕', roles.join(','));

/* 播报页初始化 */
const np = Object.assign({}, pageObj, {
  data: JSON.parse(JSON.stringify(pageObj.data)),
  setData(p) { Object.assign(this.data, p); }
});
