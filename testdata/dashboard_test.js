const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const html = fs.readFileSync(process.argv[2], 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const bodyScript = scripts[scripts.length - 1];

class ClassList {
  constructor(el) { this.el = el; this.set = new Set(); }
  add(...cs) { cs.forEach(c => this.set.add(c)); this.sync(); }
  remove(...cs) { cs.forEach(c => this.set.delete(c)); this.sync(); }
  toggle(c, force) {
    const on = force === undefined ? !this.set.has(c) : !!force;
    if (on) this.set.add(c); else this.set.delete(c);
    this.sync();
    return on;
  }
  contains(c) { return this.set.has(c); }
  sync() { this.el._className = [...this.set].join(' '); }
  [Symbol.iterator]() { return this.set[Symbol.iterator](); }
}

class El {
  constructor(tag = 'div', id = '') {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this._className = '';
    this.classList = new ClassList(this);
    this.style = {};
    this.dataset = {};
    this.attrs = {};
    this.children = [];
    this.parentNode = null;
    this.innerHTML = '';
    this.textContent = '';
    this.hidden = false;
    this.title = '';
    this.value = '';
    this.width = 0;
    this.height = 0;
    this.offsetWidth = 0;
    this._ql = new Map();
    this.isConnected = true;
  }
  get className() { return this._className; }
  set className(v) { this._className = v; this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get lastElementChild() {
    if (!this.children.length) this.children.push(new El());
    return this.children[this.children.length - 1];
  }
  addEventListener() {}
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  querySelector(sel) {
    if (!this._ql.has(sel)) {
      const c = new El();
      c.parentNode = this;
      this._ql.set(sel, c);
    }
    return this._ql.get(sel);
  }
  querySelectorAll() { return []; }
  appendChild(c) { this.children.push(c); c.parentNode = this; return c; }
  insertBefore(c, ref) { this.children.unshift(c); c.parentNode = this; return c; }
  insertAdjacentHTML(pos, html) { this.children.push(new El()); }
  contains() { return false; }
  remove() { this.parentNode = null; this.isConnected = false; }
  closest() { return null; }
  click() { this._clicked = (this._clicked || 0) + 1; }
  getContext() { return { clearRect() {}, fillRect() {}, fillText() {} }; }
  get children_() { return this.children; }
}

const byId = new Map();
function makeEl(tag, id) { return new El(tag, id); }
function getById(id) {
  if (!byId.has(id)) byId.set(id, makeEl('div', id));
  return byId.get(id);
}
const qCache = new Map();
function query(sel) {
  if (!qCache.has(sel)) qCache.set(sel, makeEl('div'));
  return qCache.get(sel);
}
const document = {
  documentElement: makeEl('html'),
  body: makeEl('body'),
  hidden: false,
  getElementById: getById,
  querySelector: query,
  querySelectorAll: () => [],
  createElement: (tag) => makeEl(tag),
  addEventListener: () => {},
};
const window = {
  addEventListener: () => {},
  innerWidth: 1280,
  innerHeight: 800,
  matchMedia: () => ({ matches: false }),
};
const pending = new Promise(() => {});
const ctx = vm.createContext({
  document,
  window,
  navigator: { hardwareConcurrency: 8, deviceMemory: 8 },
  localStorage: { getItem: () => null, setItem: () => {} },
  matchMedia: window.matchMedia,
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => {},
  setInterval: () => 1,
  clearInterval: () => {},
  setTimeout: () => 1,
  clearTimeout: () => {},
  AbortSignal: { timeout: () => undefined },
  fetch: () => pending,
  URL,
  console,
});
vm.runInContext(bodyScript, ctx, { filename: 'index.html' });





function run(expr) { return vm.runInContext(expr, ctx); }

// Every column class used by a card must have a .grid > .col-N CSS rule,
// otherwise the card silently falls back to the default half width.
{
  const cssText = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const used = new Set();
  for (const m of html.matchAll(/class="[^"]*\b(col-\d+)\b[^"]*"/g)) used.add(m[1]);
  for (const col of used) {
    assert.ok(new RegExp('\\.grid > \\.' + col + '\\b').test(cssText),
      'missing CSS rule for ' + col);
  }
}

// 1. renderATA must not claim SELF-TEST FAILED when no self-test log exists.
{
  const attr = { id: 1, name: 'Raw_Read_Error_Rate', value: 100, worst: 100, thresh: 50, raw: 0, raw_string: '0' };
  const noLog = ctx.renderATA({ ata: { attributes: [attr], self_test: { passed: false, status: '' } } });
  assert.ok(!noLog.includes('SELF-TEST FAILED'), 'no-log ATA details showed SELF-TEST FAILED');
  const failed = ctx.renderATA({ ata: { attributes: [attr], self_test: { passed: false, status: 'Completed: read failure' } } });
  assert.ok(failed.includes('SELF-TEST FAILED'), 'real self-test failure not shown');
  const passed = ctx.renderATA({ ata: { attributes: [attr], self_test: { passed: true, status: 'Completed without error' } } });
  assert.ok(passed.includes('SELF-TEST PASSED'), 'passing self-test not shown');
}

// 2. updateDonut applies the segment colors (pool capacity ring).
{
  const circle = { style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  const svg = { querySelector: (sel) => sel === '.dseg-0' ? circle : null };
  const donut = { querySelector: (sel) => sel === 'svg' ? svg : null };
  ctx.updateDonut(donut, [{ value: 42, color: 'var(--c-red)' }]);
  assert.strictEqual(circle.style.stroke, 'var(--c-red)', 'updateDonut did not set the segment stroke color');
}

// 3. renderStream with no data clears stale bars and resets the badge.
{
  run("activeTab = 'arc'; state.latest.arc = null; streamBuckets.length = 0;");
  const cell = () => ({ style: {}, classList: { remove() {}, add() {} }, offsetWidth: 0 });
  const cells = Array.from({ length: 48 }, () => ({ hit: cell(), miss: cell() }));
  const badge = getById('arc-stream-badge');
  badge.textContent = '99.00% hit';
  badge._className = 'badge b-online';
  ctx.__cells = cells;
  vm.runInContext('streamCols = __cells;', ctx);
  ctx.renderStream();
  assert.strictEqual(badge.textContent, '— hit', 'stale hit ratio badge after stream reset');
  assert.strictEqual(cells[47].hit.style.height, '0%', 'stale stream bar not cleared');
  assert.strictEqual(cells[47].miss.style.height, '0%', 'stale miss bar not cleared');
}

// 3a. A drive without temperature limits shows a bare em dash, not "—°".
{
  const pane = new El();
  ctx.renderSmartPane({ name: '/dev/sda', details: {
    model_name: 'X', protocol: 'SCSI', smart_passed: true, temperature_current: 30,
  } }, pane);
  assert.ok(!pane.innerHTML.includes('—°'), 'rendered em dash with degree symbol');
  assert.ok(pane.innerHTML.includes('30°'), 'missing current temperature');
}

// 3b. Both live indicators flip together when an endpoint fails.
{
  const nav = getById('nav-live');
  const dash = getById('dash-live');
  nav.textContent = 'live'; dash.textContent = 'live';
  nav.classList.remove('err'); dash.classList.remove('err');
  ctx.setLive(false);
  assert.ok(nav.classList.contains('err') && nav.textContent === 'offline', 'nav live pill not offline');
  assert.ok(dash.classList.contains('err') && dash.textContent === 'offline', 'header live pill not offline');
  ctx.setLive(true);
  assert.ok(!nav.classList.contains('err') && nav.textContent === 'live', 'nav live pill not restored');
  assert.ok(!dash.classList.contains('err') && dash.textContent === 'live', 'header live pill not restored');
}

// 3c. api() resolves endpoints under every proxy subpath shape.
{
  const cases = [
    ['http://host/', 'http://host/api/zpool'],
    ['http://host/zdash/', 'http://host/zdash/api/zpool'],
    ['http://host/zdash', 'http://host/zdash/api/zpool'],
    ['http://host/zdash/index.html', 'http://host/zdash/api/zpool'],
    ['http://host/zdash?x=1', 'http://host/zdash/api/zpool'],
  ];
  for (const [base, want] of cases) {
    vm.runInContext('document.baseURI = ' + JSON.stringify(base), ctx);
    assert.strictEqual(ctx.api('zpool'), want, 'api() base ' + base);
  }
}

// 3d. Failed SMART probes must not report "All healthy" in the KPI strip.
{
  run("activeTab = 'smart-dev'; state.latest.smart = { devices: [{ name: '/dev/sda', ok: false, error: 'denied', details: null }] }; renderKPIs();");
  const health = vm.runInContext("kpiSlots[1].querySelector('.js-kvalue').textContent", ctx);
  assert.notStrictEqual(health, 'All healthy', 'failed probes reported as healthy');
  assert.ok(health.includes('1'), 'unhealthy probe not counted: ' + health);
  run("activeTab = 'system';");
}

// 4. Removing the active SMART device tab falls back to the system tab.
(async () => {
  const dev = (name) => ({ name, type: 'scsi', protocol: 'SCSI', ok: true, details: null, error: 'x' });
  ctx.getJSON = async () => ({
    smartctl_available: true,
    devices: [dev('/dev/sda')],
  });
  await ctx.fetchSmart();
  run("activeTab = 'smart-dev-sda';");
  const sysTab = query('.tab[data-tab="system"]');
  sysTab._clicked = 0;
  ctx.getJSON = async () => ({
    smartctl_available: true,
    devices: [dev('/dev/sdb')],
  });
  await ctx.fetchSmart();
  assert.strictEqual(sysTab._clicked, 1, 'active SMART tab removal did not fall back to system tab');
  console.log('js tests ok');
})().catch((e) => { console.error(e); process.exit(1); });
