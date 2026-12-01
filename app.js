/* Miteinander A1 Wortschatz — v2 */
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DAY = 864e5;
const today = () => new Date().toISOString().slice(0, 10);

/* ---------- storage ---------- */
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch (e) { return d } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} };
let P = load('mwa1-progress', {});            // id -> {b, d, s(star), w(weak), n(note), st(studied)}
let LOG = load('mwa1-log', {});               // yyyy-mm-dd -> reviews
let S = Object.assign({ voice: '', rate: 0.9, auto: false, font: 17, ipa: true, view: 'compact' }, load('mwa1-settings', {}));
const U = Object.assign({ ch: 'all', tab: 'list' }, load('mwa1-ui', {}));
const save = () => { store('mwa1-progress', P); store('mwa1-log', LOG); store('mwa1-settings', S); store('mwa1-ui', { ch: U.ch, tab: U.tab }) };
const pr = id => P[id] || (P[id] = {});
const box = id => P[id]?.b ?? -1;
const status = id => { const p = P[id]; if (!p || (p.b ?? -1) < 0) return p?.st ? 'learn' : 'new'; return p.b >= 3 ? 'known' : 'learn' };
const isWeak = id => !!P[id]?.w;
const logRev = () => { const d = today(); LOG[d] = (LOG[d] || 0) + 1 };

let W = [], CH = {}, BYID = {};
let ui = { limit: 60, fcQueue: [], fcIdx: 0, fcFlip: false, undo: null, ctx: [], di: -1, drill: null };
const POSN = { n:'Nomen', v:'Verb', adj:'Adjektiv', adv:'Adverb', prep:'Präposition', phr:'Ausdruck', pron:'Pronomen', num:'Zahl', q:'Fragewort', art:'Artikelwort', conj:'Konjunktion', pre:'Präfix' };

/* ---------- speech ---------- */
const TTS = {
  v: null, list: [],
  load() { try { this.list = speechSynthesis.getVoices().filter(v => /^de/i.test(v.lang)); this.v = this.list.find(v => v.name === S.voice) || this.list.find(v => /de-DE/i.test(v.lang) && /Google|Anna|Petra|Helena|Katja|Markus|Yannick/i.test(v.name)) || this.list[0] || null } catch (e) {} },
  say(t, slow) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(t).replace(/·/g, '').replace(/\(.*?\)/g, '')); u.lang = 'de-DE'; if (this.v) u.voice = this.v; u.rate = slow ? 0.55 : +S.rate || 0.9; speechSynthesis.speak(u) } catch (e) { toast('ဒီ browser မှာ အသံထွက်စနစ် မရှိပါ') } }
};
try { speechSynthesis.onvoiceschanged = () => { TTS.load(); if (U.tab === 'set') render() } } catch (e) {}

let tt;
function toast(m) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t) } t.textContent = m; clearTimeout(tt); tt = setTimeout(() => t.remove(), 2200) }

/* ---------- filtering ---------- */
function filtered(opts = {}) {
  const q = $('#q').value.trim().toLowerCase(), pos = $('#pos').value, art = $('#art').value, src = $('#src').value, st = opts.ignoreStatus ? '' : $('#st').value;
  let a = W.filter(w => (U.ch === 'all' || w.ch == U.ch) && (!src || w.src === src) &&
    (!pos || (pos === 'other' ? !['n','v','adj','adv','prep','phr'].includes(w.pos) : w.pos === pos)) &&
    (!art || w.g === art) &&
    (!st || (st === 'star' ? P[w.id]?.s : st === 'weak' ? isWeak(w.id) : status(w.id) === st)) &&
    (!q || (w.de + ' ' + w.lemma + ' ' + w.en + ' ' + w.my + ' ' + w.fam + ' ' + (P[w.id]?.n || '')).toLowerCase().includes(q)));
  const s = $('#sort').value;
  if (s === 'freq') a.sort((x, y) => y.z - x.z); else if (s === 'az') a.sort((x, y) => x.lemma.localeCompare(y.lemma, 'de')); else a.sort((x, y) => x.ch - y.ch || x.id - y.id);
  return a;
}
const gcls = w => w.g.includes('/') ? '' : w.g;
const head = w => { const m = w.de.match(/^(der\/die|der|die|das)\s+(.*)$/); return m ? `<span class="art">${esc(m[1])}</span> ${esc(m[2])}` : esc(w.de) };
const plural = w => w.pos === 'n' ? (w.forms === 'Sg.' ? 'nur Sg.' : w.forms === 'Pl.' ? 'nur Pl.' : w.forms ? 'die ' + w.forms : '') : w.forms;
const stTag = id => { if (P[id]?.w) return '<span class="tag wk">weak</span>'; const s = status(id); return s === 'known' ? '<span class="tag k">✓</span>' : s === 'learn' ? '<span class="tag l">…</span>' : '' };
const dueIds = () => { const n = Date.now(); return W.filter(w => P[w.id] && (P[w.id].b ?? -1) >= 0 && P[w.id].d <= n).map(w => w.id) };

/* ---------- list ---------- */
function renderList() {
  const a = filtered(); ui.ctx = a.map(w => w.id);
  const known = a.filter(w => status(w.id) === 'known').length;
  let h = `<div class="bar2"><span class="meta">${a.length} words · ${known} known</span>
   <span style="display:flex;gap:8px;flex-wrap:wrap"><span class="seg" role="group" aria-label="View">${[['compact','Compact'],['full','Full']].map(([v,n]) => `<button data-view="${v}" aria-pressed="${S.view===v}">${n}</button>`).join('')}</span>
   <span class="seg" role="group" aria-label="Text size"><button data-font="-1" aria-label="စာလုံး သေး">A−</button><button data-font="1" aria-label="စာလုံး ကြီး">A+</button></span></span></div>`;
  if (!a.length) { $('#view').innerHTML = h + '<p class="empty">ဒီ filter နဲ့ စကားလုံး မတွေ့ပါ။</p>'; return }
  h += a.slice(0, ui.limit).map((w, i) => `<div class="row ${gcls(w)}">
    <button class="rmain" data-open="${i}" aria-label="${esc(w.de)} — details">
      <div class="w">${head(w)}${w.pos === 'n' && w.forms ? ` <span class="pl">· ${esc(plural(w))}</span>` : ''}${w.src === 'supp' ? '<span class="tag s" title="Ergänzung — Miteinander စာအုပ်ထဲ မပါ">+</span>' : ''}${stTag(w.id)}</div>
      <div class="mm my">${esc(w.my)} <span class="pl">· ${esc(w.en)}</span></div>
      ${S.view === 'full' ? `<div class="exl">${w.pos === 'v' ? esc(w.forms) + ' · ' : ''}${esc(w.ex)}${w.exen ? ' — ' + esc(w.exen) : ''}</div>` : ''}
    </button>
    <div class="ract"><button class="ib" data-say="${esc(w.de)}" aria-label="${esc(w.de)} အသံထွက်">🔊</button><button class="ib ${P[w.id]?.s ? 'on' : ''}" data-star="${w.id}" aria-label="Star">${P[w.id]?.s ? '★' : '☆'}</button></div>
  </div>`).join('');
  if (a.length > ui.limit) h += `<button class="chip more" id="more">နောက်ထပ် ${Math.min(60, a.length - ui.limit)} ခု (${a.length - ui.limit} ကျန်)</button>`;
  $('#view').innerHTML = h;
}

/* ---------- detail sheet with Back / Next ---------- */
function openDetail(i, ctx) { if (ctx) ui.ctx = ctx; ui.di = i; renderDetail(); const w = BYID[ui.ctx[i]]; if (S.auto && w) TTS.say(w.de) }
function closeDetail() { ui.di = -1; $('#sheet').innerHTML = ''; document.body.style.overflow = ''; if (U.tab === 'list') renderList(); else render() }
function renderDetail() {
  const w = BYID[ui.ctx[ui.di]]; if (!w) return closeDetail();
  const p = P[w.id] || {}, c = w.conj, s = status(w.id);
  const statBtn = (k, l) => `<button data-mark="${k}" aria-pressed="${k === 'weak' ? !!p.w : (!p.w && s === k)}">${l}</button>`;
  document.body.style.overflow = 'hidden';
  $('#sheet').innerHTML = `<div class="ov" id="ov"><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(w.de)}">
  <div class="shead"><button class="btn" data-close>← Liste</button><span class="hint">${ui.di + 1} / ${ui.ctx.length}</span>
    <span><button class="ib ${p.s ? 'on' : ''}" data-star="${w.id}" aria-label="Star">${p.s ? '★' : '☆'}</button><button class="ib" data-close aria-label="Close">✕</button></span></div>
  <div class="sbody" id="sbody">
    <div class="hint">${esc(CH[w.ch] || '')} · ${POSN[w.pos] || w.pos} · ${w.src === 'book' ? 'Miteinander Lernwortschatz' : 'Ergänzung'} · Frequency #${w.rank}</div>
    <div class="dword ${gcls(w)}">${head(w)}</div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${S.ipa ? `<span class="ipa">${esc(w.ipa)}</span>` : ''}<button class="btn" data-say="${esc(w.de)}">🔊 Listen</button><button class="btn" data-slow="${esc(w.de)}">🐢 Slow</button></div>
    <div><div class="my" style="font-size:20px">${esc(w.my)}</div><div>${esc(w.en)}</div></div>
    ${w.forms ? `<div class="sec"><h4>${w.pos === 'n' ? 'PLURAL' : w.pos === 'v' ? 'FORMEN (er/sie/es · Perfekt)' : 'FORMEN'}</h4>${esc(plural(w))}</div>` : ''}
    ${c ? `<div class="sec"><h4>PRÄSENS${c.pret ? ' · Präteritum: ' + esc(c.pret) : ''}</h4><table class="cj">${c.table.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}${c.perf ? `<tr><td>Perfekt</td><td>${esc(c.perf)}</td></tr>` : ''}</table></div>` : ''}
    ${w.ex ? `<div class="sec"><h4>BEISPIEL</h4><div class="ex"><span>${esc(w.ex)}${w.exen ? `<br><span class="pl">${esc(w.exen)}</span>` : ''}</span><button class="ib" data-say="${esc(w.ex)}" aria-label="Beispiel vorlesen">🔊</button></div></div>` : ''}
    ${w.gr?.length ? `<div class="sec"><h4>GRAMMATIK</h4><ul class="gr my">${w.gr.map(g => `<li>${esc(g)}</li>`).join('')}</ul></div>` : ''}
    ${w.mn ? `<div class="sec"><h4>MNEMONIC · မှတ်ဉာဏ်ချိတ်</h4><div class="my">${esc(w.mn)}</div></div>` : ''}
    ${w.fam ? `<div class="sec"><h4>WORTFAMILIE · ဆက်စပ်စကားလုံး</h4>${esc(w.fam)}</div>` : ''}
    ${w.assoc ? `<div class="sec"><h4>ASSOZIATION · ↔ / collocation</h4><span class="my">${esc(w.assoc)}</span></div>` : ''}
    <div class="sec"><h4>STATUS — ကိုယ်တိုင် မှတ်ပါ</h4><div class="stat">${statBtn('new', 'New')}${statBtn('learn', '✓ Studied')}${statBtn('known', '★ Known')}${statBtn('weak', '! Weak')}</div>
      ${p.d && (p.b ?? -1) >= 0 ? `<div class="hint" style="margin-top:6px">နောက်တစ်ကြိမ် ပြန်လေ့ကျင့်ရန်: ${new Date(p.d).toLocaleDateString()}</div>` : ''}</div>
    <div class="sec"><h4>MY NOTES · ကိုယ်ပိုင်မှတ်စု (auto-save)</h4><textarea id="note" placeholder="ကိုယ်ပိုင်ဝါကျ၊ အမှားများ၊ မှတ်ချက်…">${esc(p.n || '')}</textarea></div>
  </div>
  <div class="sfoot"><button class="btn" data-prev ${ui.di <= 0 ? 'disabled' : ''}>← Back</button><button class="btn" data-say="${esc(w.de)}" aria-label="Listen">🔊</button><button class="btn pri" data-next ${ui.di >= ui.ctx.length - 1 ? 'disabled' : ''}>Next →</button></div>
  </section></div>`;
  $('#sbody').scrollTop = 0;
  $('#note').addEventListener('input', e => { pr(w.id).n = e.target.value; save() });
}
function step(d) { const n = ui.di + d; if (n < 0 || n >= ui.ctx.length) return; ui.di = n; renderDetail(); if (S.auto) TTS.say(BYID[ui.ctx[n]].de) }
function mark(id, k) {
  const p = pr(id);
  if (k === 'new') { delete p.b; delete p.d; delete p.w; delete p.st }
  else if (k === 'learn') { p.st = 1; p.w = 0; if ((p.b ?? -1) >= 3 || (p.b ?? -1) < 0) { p.b = 1; p.d = Date.now() + DAY } }
  else if (k === 'known') { p.b = 5; p.d = Date.now() + 30 * DAY; p.w = 0 }
  else if (k === 'weak') { p.w = p.w ? 0 : 1; if (p.w) { p.b = 0; p.d = Date.now() } }
  save(); renderDue();
}

/* ---------- flashcards ---------- */
function buildQueue() { const a = filtered(), n = Date.now(); const due = a.filter(w => !P[w.id] || (P[w.id].b ?? -1) < 0 || P[w.id].d <= n); due.sort((x, y) => (isWeak(y.id) - isWeak(x.id)) || box(x.id) - box(y.id) || y.z - x.z); ui.fcQueue = (due.length ? due : a).map(w => w.id); ui.fcIdx = 0; ui.fcFlip = false }
function renderFC() {
  if (!ui.fcQueue.length) buildQueue();
  const a = filtered(), known = a.filter(w => status(w.id) === 'known').length;
  const dir = U.fcDir || 'de';
  const w = BYID[ui.fcQueue[ui.fcIdx]];
  let h = `<div class="bar2"><span class="meta">${ui.fcQueue.length - ui.fcIdx} cards left · ${known}/${a.length} known</span><span style="display:flex;gap:6px;flex-wrap:wrap">
   <button class="chip" id="dir">${dir === 'de' ? 'Deutsch → မြန်မာ' : 'မြန်မာ → Deutsch'}</button><button class="chip" id="reset">Shuffle</button>${ui.undo ? '<button class="chip" id="undo">↶ Undo</button>' : ''}</span></div>`;
  if (!w) { $('#view').innerHTML = h + '<p class="empty">ဒီအုပ်စုမှာ ကတ်တွေ အကုန်ပြီးပါပြီ 🎉 — Shuffle နှိပ်ပြီး ထပ်လေ့ကျင့်နိုင်ပါတယ်။</p>'; return }
  const g = gcls(w);
  const de = `<div class="big ${g ? g + '-t' : ''}">${esc(w.de)}</div>${S.ipa ? `<div class="ipa">${esc(w.ipa)}</div>` : ''}${w.pos === 'n' && w.forms ? `<div class="hint">Pl.: ${esc(plural(w))}</div>` : ''}${w.pos === 'v' ? `<div class="hint">${esc(w.forms)}</div>` : ''}`;
  const myf = `<div class="big my" style="font-size:clamp(22px,5.5vw,32px)">${esc(w.my)}</div><div class="hint">${esc(w.en)} · ${POSN[w.pos] || ''}</div>`;
  const back = `<div style="text-align:center">${dir === 'de' ? myf : de}</div>
   ${w.ex ? `<div class="ex"><span>${esc(w.ex)}${w.exen ? `<br><span class="pl">${esc(w.exen)}</span>` : ''}</span><button class="ib" data-say="${esc(w.ex)}" aria-label="Beispiel">🔊</button></div>` : ''}
   ${w.mn ? `<div class="my">💡 ${esc(w.mn)}</div>` : ''}${w.gr?.[0] ? `<div class="my hint">${esc(w.gr[0])}</div>` : ''}${w.fam ? `<div class="hint">↳ ${esc(w.fam)}</div>` : ''}`;
  h += `<div class="fc"><div class="prog"><i style="width:${a.length ? known / a.length * 100 : 0}%"></i></div>
   <div class="card ${g} ${ui.fcFlip ? 'f' : ''}" id="card" role="button" tabindex="0" aria-label="Karte umdrehen">
    <div class="inner"><div class="face">${dir === 'de' ? de : myf}<div class="hint">နှိပ်ပြီး လှန်ပါ · Space</div></div><div class="face back">${back}</div></div></div>
   <div class="rate"><button class="ib" data-say="${esc(w.de)}" aria-label="Listen">🔊</button><button class="a" data-r="0">Nochmal</button><button class="g" data-r="1">Gut</button><button class="e" data-r="2">Gewusst</button><button class="ib" data-info="${w.id}" aria-label="Details">ⓘ</button></div>
   <div class="hint">1 / 2 / 3 = rate · Space = flip · P = listen · ${esc(CH[w.ch] || '')}</div></div>`;
  $('#view').innerHTML = h;
  if (S.auto && !ui.fcFlip && dir === 'de') TTS.say(w.de);
}
function srs(id, r) { // r: 0 again, 1 good, 2 easy
  const p = pr(id), b = p.b ?? -1;
  const nb = r === 0 ? 0 : r === 1 ? Math.min(5, Math.max(1, b + 1)) : Math.min(5, Math.max(2, b + 2));
  p.b = nb; p.d = Date.now() + [0, 1, 3, 7, 14, 30][nb] * DAY;
  if (r === 0) p.w = 1; else if (r === 2) p.w = 0;
  logRev();
}
function rate(r) {
  const id = ui.fcQueue[ui.fcIdx]; if (id == null) return;
  ui.undo = { id, prev: JSON.stringify(P[id] || null), idx: ui.fcIdx, q: ui.fcQueue.slice(), d: today() };
  srs(id, r); save();
  if (r === 0) ui.fcQueue.splice(Math.min(ui.fcQueue.length, ui.fcIdx + 5), 0, id);
  ui.fcIdx++; ui.fcFlip = false; renderDue(); renderFC();
}
function undo() { const u = ui.undo; if (!u) return; const pv = JSON.parse(u.prev); if (pv) P[u.id] = pv; else delete P[u.id]; if (LOG[u.d]) LOG[u.d]--; ui.fcQueue = u.q; ui.fcIdx = u.idx; ui.fcFlip = false; ui.undo = null; save(); renderDue(); renderFC() }

/* ---------- drills ---------- */
const DRILLS = {
  type: ['✎ Meaning → Deutsch', 'မြန်မာ/English အဓိပ္ပာယ်ကြည့်ပြီး German (article အပါ) ရိုက်ပါ'],
  listen: ['🎧 Hören → Bedeutung', 'အသံကြားပြီး အဓိပ္ပာယ်မှန် ရွေးပါ (၄ ခုထဲက)'],
  cloze: ['▢ Lückentext', 'Example ဝါကျထဲ ပျောက်နေတဲ့ စကားလုံး ဖြည့်ပါ'],
  art: ['der · die · das', 'Nomen တွေရဲ့ article ရွေးပါ'],
};
const norm = s => String(s).toLowerCase().replace(/·/g, '').replace(/\(sich\)\s*/g, '').replace(/[!?.…,;:"„“]/g, '').replace(/\s+/g, ' ').trim();
const translit = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
const same = (a, b) => norm(a) === norm(b) || translit(norm(a)) === translit(norm(b));
function clozeOf(w) {
  if (!w.ex || !['n', 'v', 'adj', 'adv', 'prep', 'q', 'pron', 'conj', 'num'].includes(w.pos)) return null;
  const forms = new Set([w.lemma.toLowerCase()]);
  if (w.pos === 'n' && w.forms && !/^(Sg|Pl)\.$/.test(w.forms)) forms.add(w.forms.toLowerCase());
  if (w.conj) { w.conj.table.forEach(r => forms.add(r[1].split(' ')[0].toLowerCase())); if (w.conj.perf) forms.add(w.conj.perf.split(' ').pop().toLowerCase()) }
  const toks = w.ex.match(/[A-Za-zÄÖÜäöüß-]+/g) || [];
  const core = w.lemma.toLowerCase();
  const hit = toks.find(t => forms.has(t.toLowerCase())) || (w.pos === 'adj' && core.length > 3 ? toks.find(t => t.toLowerCase().startsWith(core) && t.length - core.length <= 3) : null);
  if (!hit) return null;
  return { ans: hit, text: w.ex.replace(new RegExp('(^|[^A-Za-zÄÖÜäöüß])' + hit.replace(/[-]/g, '\\-') + '(?![A-Za-zÄÖÜäöüß])'), '$1_____') };
}
function startDrill(mode, n) {
  let pool = filtered();
  if (mode === 'art') pool = pool.filter(w => /^(der|die|das)$/.test(w.g) && w.forms !== 'Pl.');
  if (mode === 'cloze') pool = pool.filter(w => clozeOf(w));
  if (mode === 'type') pool = pool.filter(w => w.de.length < 40 && !/…/.test(w.de));
  if (pool.length < (mode === 'listen' ? 4 : 1)) { toast('ဒီ filter မှာ ဒီလေ့ကျင့်ခန်းအတွက် စကားလုံး မလုံလောက်ပါ'); return }
  const now = Date.now();
  const pri = w => (isWeak(w.id) ? 0 : status(w.id) === 'learn' && P[w.id]?.d <= now ? 1 : status(w.id) === 'new' ? 2 : status(w.id) === 'learn' ? 3 : 4) + Math.random() * 1.5;
  pool.sort((a, b) => pri(a) - pri(b));
  ui.drill = { mode, items: pool.slice(0, n).map(w => w.id), i: 0, ok: 0, wrong: [], ans: null, all: filtered({ ignoreStatus: true }) };
  renderDrill();
}
function renderDrillHome() {
  const n = filtered().length;
  $('#view').innerHTML = `<p class="meta">ရွေးထားတဲ့ chapter/filter ထဲက စကားလုံး ${n} လုံးနဲ့ လေ့ကျင့်ပါမယ်။ Weak နဲ့ due ဖြစ်နေတာတွေကို ဦးစားပေးပါတယ်။</p>
  <div class="modes">${Object.entries(DRILLS).map(([k, [t, d]]) => `<div class="mode"><b>${t}</b><span class="hint my">${d}</span><span style="display:flex;gap:6px;margin-top:6px"><button class="chip" data-drill="${k}" data-n="10">10 ခု</button><button class="chip" data-drill="${k}" data-n="20">20 ခု</button></span></div>`).join('')}</div>`;
}
function renderDrill() {
  const D = ui.drill; if (!D) return renderDrillHome();
  if (D.i >= D.items.length) {
    $('#view').innerHTML = `<div class="drill"><div class="qbox"><div class="big">${D.ok} / ${D.items.length}</div><div class="hint">${DRILLS[D.mode][0]}</div>
    ${D.wrong.length ? `<div style="text-align:left"><b>ပြန်လေ့လာရန်:</b>${D.wrong.map((id, i) => `<div><button class="chip" data-wopen="${i}" style="margin:3px 0">${esc(BYID[id].de)}</button> <span class="my hint">${esc(BYID[id].my)}</span></div>`).join('')}</div>` : '<div class="verdict ok">အကုန်မှန်ပါတယ် 🎉</div>'}
    </div><div class="rate"><button class="g" data-drill="${D.mode}" data-n="${D.items.length}">ထပ်လုပ်မယ်</button><button class="a" id="dhome">← Modes</button></div></div>`;
    return;
  }
  const w = BYID[D.items[D.i]], top = `<div class="bar2"><span class="meta">${DRILLS[D.mode][0]} · ${D.i + 1}/${D.items.length} · ✓ ${D.ok}</span><button class="chip" id="dhome">✕ ရပ်မယ်</button></div>`;
  let body = '';
  const fb = D.ans ? `<div class="verdict ${D.ans.ok ? 'ok' : 'no'}">${D.ans.ok ? 'Richtig! ✓' : 'Falsch ✗'}</div>
    <div class="dword ${gcls(w)}" style="font-size:26px">${head(w)} <button class="ib" data-say="${esc(w.de)}" aria-label="Listen">🔊</button></div>
    <div class="my">${esc(w.my)} <span class="pl">· ${esc(w.en)}</span></div>${D.ans.note ? `<div class="hint my">${esc(D.ans.note)}</div>` : ''}` : '';
  if (D.mode === 'type' || D.mode === 'cloze') {
    const cz = D.mode === 'cloze' ? clozeOf(w) : null;
    body = `<div class="qbox">${cz ? `<div style="font-size:20px">${esc(cz.text)}</div><div class="hint">${esc(w.exen || '')}</div><div class="my hint">${esc(w.my)} · ${esc(w.en)}</div>`
      : `<div class="my" style="font-size:22px">${esc(w.my)}</div><div class="hint">${esc(w.en)} · ${POSN[w.pos] || ''}${w.pos === 'n' ? ' · article ထည့်ရေးပါ' : ''}</div>`}
      ${fb}</div>
      ${D.ans ? `<div class="rate">${!D.ans.ok ? '<button class="g" id="override">ကျွန်တော့်အဖြေလည်း မှန်တယ်</button>' : ''}<button class="e" id="dnext">Weiter → (Enter)</button></div>`
      : `<form class="ans" id="aform"><input id="ain" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${cz ? 'ပျောက်နေတဲ့ စကားလုံး…' : 'Deutsch…'}" aria-label="Antwort"><button class="btn pri">Check</button></form>
      <div class="uml">${['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'].map(c => `<button data-ch2="${c}" type="button">${c}</button>`).join('')}</div><button class="chip" id="skip" style="justify-self:center">မသိဘူး — အဖြေပြပါ</button>`}`;
  } else if (D.mode === 'listen') {
    if (!D.opts) { const others = D.all.filter(x => x.id !== w.id && x.my !== w.my); const same = others.filter(x => x.pos === w.pos); const src = same.length >= 3 ? same : others; const pick = []; while (pick.length < 3 && src.length) { const c = src.splice(Math.floor(Math.random() * src.length), 1)[0]; if (!pick.find(p => p.my === c.my)) pick.push(c) } D.opts = [...pick, w].sort(() => Math.random() - .5).map(x => x.id) }
    body = `<div class="qbox"><button class="btn pri" data-say="${esc(w.de)}" style="justify-self:center;font-size:20px">🔊 ထပ်နားထောင်</button><button class="chip" data-slow="${esc(w.de)}" style="justify-self:center">🐢 Slow</button>${D.ans ? fb : '<div class="hint">ကြားရတဲ့ စကားလုံးရဲ့ အဓိပ္ပာယ် ရွေးပါ</div>'}</div>
      <div class="opts">${D.opts.map(id => `<button data-opt="${id}" class="my ${D.ans ? (id === w.id ? 'ok' : id === D.ans.pick ? 'no' : '') : ''}" ${D.ans ? 'disabled' : ''}>${esc(BYID[id].my)} <span class="pl">· ${esc(BYID[id].en)}</span></button>`).join('')}</div>
      ${D.ans ? '<div class="rate"><button class="e" id="dnext">Weiter →</button></div>' : ''}`;
    if (!D.ans && !D.spoken) { D.spoken = 1; setTimeout(() => TTS.say(w.de), 200) }
  } else {
    body = `<div class="qbox"><div class="big">${D.ans ? `<span class="${w.g}-t">${w.g}</span>` : '___'} ${esc(w.lemma)}</div><div class="my">${esc(w.my)}</div>${D.ans ? `<div class="verdict ${D.ans.ok ? 'ok' : 'no'}">${D.ans.ok ? 'Richtig! ✓' : 'Falsch ✗'}</div><div class="hint my">${esc((w.gr || []).find(g => g.startsWith('Gender')) || '')}</div>` : ''}</div>
      <div class="opts art">${['der', 'die', 'das'].map(x => `<button class="${x}-t ${D.ans ? (x === w.g ? 'ok' : x === D.ans.pick ? 'no' : '') : ''}" data-art="${x}" ${D.ans ? 'disabled' : ''}>${x}</button>`).join('')}</div>
      ${D.ans ? '<div class="rate"><button class="e" id="dnext">Weiter →</button></div>' : ''}`;
  }
  $('#view').innerHTML = top + `<div class="drill">${body}</div>`;
  const inp = $('#ain'); if (inp) inp.focus({ preventScroll: true });
}
function answer(ok, extra = {}) {
  const D = ui.drill, id = D.items[D.i];
  D.ans = Object.assign({ ok }, extra);
  if (ok) D.ok++; else D.wrong.push(id);
  srs(id, ok ? 1 : 0); save(); renderDue(); renderDrill();
  if (D.mode !== 'listen') TTS.say(BYID[id].de);
}
function checkTyped(v) {
  const D = ui.drill, w = BYID[D.items[D.i]];
  if (D.mode === 'cloze') { const cz = clozeOf(w); return answer(same(v, cz.ans), { note: same(v, cz.ans) ? '' : 'အဖြေ: ' + cz.ans }) }
  const targets = [w.de];
  const m = w.de.match(/^(der\/die)\s+(.*)$/); if (m) targets.push('der ' + m[2], 'die ' + m[2]);
  if (targets.some(t => same(v, t))) return answer(true);
  if (w.g && same(v, w.lemma)) return answer(false, { note: 'Article မပါပါဘူး — Nomen ကို article နဲ့ အမြဲ မှတ်ပါ' });
  const art = v.trim().split(/\s+/)[0].toLowerCase();
  if (w.g && ['der', 'die', 'das'].includes(art) && same(v.trim().split(/\s+/).slice(1).join(' '), w.lemma)) return answer(false, { note: 'စကားလုံးမှန်တယ်၊ article မှားတယ် → ' + w.g });
  answer(false, { note: 'သင့်အဖြေ: ' + v });
}
function nextQ() { const D = ui.drill; D.i++; D.ans = null; D.opts = null; D.spoken = 0; renderDrill() }

/* ---------- progress ---------- */
function renderProg() {
  const tot = W.length, k = W.filter(w => status(w.id) === 'known').length, l = W.filter(w => status(w.id) === 'learn').length, wk = W.filter(w => isWeak(w.id)).length, st = W.filter(w => P[w.id]?.s).length;
  const days = [...Array(14)].map((_, i) => { const d = new Date(Date.now() - (13 - i) * DAY).toISOString().slice(0, 10); return [d, LOG[d] || 0] });
  const mx = Math.max(1, ...days.map(d => d[1]));
  let streak = 0; for (let i = 0; ; i++) { const d = new Date(Date.now() - i * DAY).toISOString().slice(0, 10); if (LOG[d]) streak++; else if (i > 0) break; if (i > 400) break }
  const rows = Object.keys(CH).map(c => { const ws = W.filter(w => w.ch == c), kk = ws.filter(w => status(w.id) === 'known').length, ll = ws.filter(w => status(w.id) === 'learn').length; return `<div class="chrow"><button class="chip" data-gotoch="${esc(c)}" title="${esc(CH[c])}">${c == 0 ? 'Start' : 'L' + c}</button><div class="sbar" aria-label="${kk} known, ${ll} learning of ${ws.length}"><i class="k" style="width:${kk / ws.length * 100}%"></i><i class="l" style="width:${ll / ws.length * 100}%"></i></div><span class="hint">${kk}/${ws.length}</span></div>` }).join('');
  $('#view').innerHTML = `<div class="kpis"><div class="kpi"><b>${k}</b><span class="hint">Known / ${tot}</span></div><div class="kpi"><b>${l}</b><span class="hint">Learning</span></div><div class="kpi"><b>${dueIds().length}</b><span class="hint">ဒီနေ့ due</span></div><div class="kpi"><b>${wk}</b><span class="hint">Weak</span></div><div class="kpi"><b>${streak}</b><span class="hint">ရက်ဆက် streak</span></div><div class="kpi"><b>${st}</b><span class="hint">★ Starred</span></div></div>
  <h3 style="margin:8px 0">လွန်ခဲ့သော ၁၄ ရက် reviews</h3><div class="days">${days.map(d => `<div style="height:${d[1] / mx * 100}%" title="${d[0]}: ${d[1]}"></div>`).join('')}</div><div class="dl">${days.map((d, i) => `<span>${i % 2 ? '' : d[0].slice(8)}</span>`).join('')}</div>
  <h3 style="margin:18px 0 6px">Chapter အလိုက် <span class="hint">(<span class="das-t">■</span> known · <span class="der-t">■</span> learning)</span></h3>${rows}
  <div class="rate" style="margin-top:16px"><button class="g" data-quick="weak">Weak words ပြန်လေ့ကျင့်</button><button class="e" data-quick="due">Due cards (${dueIds().length})</button></div>`;
}

/* ---------- settings ---------- */
function renderSet() {
  TTS.load();
  $('#view').innerHTML = `<div class="set">
   <div class="field"><b>Voice · အသံ</b><select id="sVoice">${TTS.list.length ? TTS.list.map(v => `<option value="${esc(v.name)}" ${TTS.v && v.name === TTS.v.name ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('') : '<option>Default (de-DE)</option>'}</select>
     <span class="hint my">German voice မရှိရင် — iPhone: Settings → Accessibility → Spoken Content → Voices → German (Anna)။ Android: Google TTS → German ထည့်ပါ။</span></div>
   <div class="field"><b>Speech rate · အမြန်နှုန်း: <span id="rv">${(+S.rate).toFixed(2)}</span></b><input id="sRate" type="range" min="0.5" max="1.2" step="0.05" value="${S.rate}"><button class="chip" data-say="Guten Tag! Ich lerne Deutsch." style="justify-self:start">🔊 Test</button></div>
   <div class="field"><label><input type="checkbox" id="sAuto" ${S.auto ? 'checked' : ''}> Auto-play — ကတ်/detail ဖွင့်တာနဲ့ အသံထွက်</label><label><input type="checkbox" id="sIpa" ${S.ipa ? 'checked' : ''}> IPA ပြမယ်</label></div>
   <div class="field"><b>Backup · Progress သိမ်းရန်</b><span class="hint my">Progress က ဒီ browser ထဲမှာပဲ ရှိပါတယ်။ ဖုန်းပြောင်းရင် (ဒါမှမဟုတ် artifact ↔ GitHub Pages) backup ကူးပါ။</span>
     <span style="display:flex;gap:6px;flex-wrap:wrap"><button class="chip" id="bCopy">📋 Copy backup</button><button class="chip" id="bDown">⬇ Download</button><label class="chip" style="display:inline-grid;place-items:center">📂 File ဖွင့်<input type="file" id="bFile" accept=".json,application/json" hidden></label></span>
     <textarea id="bText" placeholder="Backup JSON ကို ဒီမှာ paste လုပ်ပြီး Restore နှိပ်ပါ"></textarea><button class="chip" id="bLoad" style="justify-self:start">♻ Restore</button></div>
   <div class="field"><b>Reset</b><span class="hint">Progress, stars, notes အားလုံး ဖျက်မယ်။ ပြန်ယူလို့ မရပါ။</span><button class="chip" id="bReset" style="justify-self:start;color:var(--die)">${ui.resetArm ? 'သေချာလား? ထပ်နှိပ်ပါ' : 'Reset all progress'}</button></div>
   <div class="hint">Miteinander A1.1 + A1.2 (L1–16) Lernwortschatz + Ergänzung · ${W.length} words · Data/IPA/frequency: wordfreq, espeak-ng · Source: <a href="https://github.com/robinmarks45-eng/miteinander-a1">GitHub</a></div></div>`;
}
const backup = () => JSON.stringify({ app: 'miteinander-a1', v: 2, date: new Date().toISOString(), P, LOG, S });
function restore(txt) { try { const d = JSON.parse(txt); if (!d.P) throw 0; P = d.P; LOG = d.LOG || {}; Object.assign(S, d.S || {}); save(); applyS(); toast('Restore ပြီးပါပြီ ✓'); render() } catch (e) { toast('Backup ဖိုင် မမှန်ပါ') } }

/* ---------- shell ---------- */
function applyS() { document.documentElement.style.setProperty('--fs', S.font + 'px'); TTS.load() }
function renderDue() { const n = dueIds().length; $('#due').textContent = n ? `↺ ${n} due` : '✓ 0 due' }
function render() {
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === U.tab));
  document.querySelectorAll('#rail button').forEach(b => b.setAttribute('aria-pressed', b.dataset.ch == U.ch));
  $('#filters').hidden = U.tab === 'prog' || U.tab === 'set' || (U.tab === 'drill' && ui.drill);
  $('#art').hidden = $('#pos').value !== 'n';
  $('#cht').textContent = U.ch === 'all' ? 'Alle Kapitel · အခန်းအားလုံး' : CH[U.ch];
  ({ list: renderList, fc: renderFC, drill: renderDrill, prog: renderProg, set: renderSet })[U.tab]();
  renderDue();
}
function reset() { ui.limit = 60; ui.fcQueue = []; ui.undo = null; render() }

document.addEventListener('click', e => {
  const t = e.target.closest('button,[data-open],label.chip'); if (!t) { if (e.target.id === 'ov') closeDetail(); return }
  const d = t.dataset;
  if (d.say !== undefined) { e.stopPropagation(); TTS.say(d.say); return }
  if (d.slow !== undefined) { TTS.say(d.slow, true); return }
  if (d.star) { const p = pr(+d.star); p.s = p.s ? 0 : 1; save(); if (ui.di >= 0) renderDetail(); else renderList(); return }
  if (d.open !== undefined) { openDetail(+d.open); return }
  if (d.close !== undefined) { closeDetail(); return }
  if (d.prev !== undefined) { step(-1); return }
  if (d.next !== undefined) { step(1); return }
  if (d.mark) { mark(ui.ctx[ui.di], d.mark); renderDetail(); return }
  if (d.ch !== undefined) { U.ch = d.ch; ui.drill = null; save(); reset(); return }
  if (d.tab) { U.tab = d.tab; save(); reset(); window.scrollTo(0, 0); return }
  if (d.view) { S.view = d.view; save(); renderList(); return }
  if (d.font) { S.font = Math.max(14, Math.min(23, S.font + +d.font)); save(); applyS(); toast('စာလုံးအရွယ် ' + S.font + 'px'); return }
  if (t.id === 'more') { ui.limit += 60; renderList(); return }
  if (d.r !== undefined) { rate(+d.r); return }
  if (d.info) { openDetail(0, [+d.info]); return }
  if (t.id === 'undo') { undo(); return }
  if (t.id === 'dir') { U.fcDir = (U.fcDir || 'de') === 'de' ? 'my' : 'de'; ui.fcFlip = false; renderFC(); return }
  if (t.id === 'reset') { const a = filtered().map(w => w.id); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } ui.fcQueue = a; ui.fcIdx = 0; ui.fcFlip = false; renderFC(); return }
  if (d.drill) { startDrill(d.drill, +d.n); render(); return }
  if (t.id === 'dhome') { ui.drill = null; render(); return }
  if (t.id === 'dnext') { nextQ(); return }
  if (t.id === 'skip') { answer(false, { note: 'အဖြေ: ' + (ui.drill.mode === 'cloze' ? clozeOf(BYID[ui.drill.items[ui.drill.i]]).ans : BYID[ui.drill.items[ui.drill.i]].de) }); return }
  if (t.id === 'override') { const D = ui.drill, id = D.items[D.i]; D.wrong = D.wrong.filter(x => x !== id); D.ok++; srs(id, 1); save(); D.ans.ok = true; D.ans.note = ''; renderDrill(); return }
  if (d.ch2) { const i = $('#ain'); if (i) { const s = i.selectionStart ?? i.value.length; i.value = i.value.slice(0, s) + d.ch2 + i.value.slice(i.selectionEnd ?? s); i.focus(); i.setSelectionRange(s + 1, s + 1) } return }
  if (d.opt) { const w = BYID[ui.drill.items[ui.drill.i]]; answer(+d.opt === w.id, { pick: +d.opt }); TTS.say(w.de); return }
  if (d.art) { const w = BYID[ui.drill.items[ui.drill.i]]; answer(d.art === w.g, { pick: d.art }); return }
  if (d.wopen !== undefined) { openDetail(+d.wopen, ui.drill.wrong.slice()); return }
  if (d.gotoch !== undefined) { U.ch = d.gotoch; U.tab = 'list'; save(); reset(); return }
  if (d.quick) { $('#st').value = d.quick === 'weak' ? 'weak' : ''; U.ch = 'all'; U.tab = d.quick === 'weak' ? 'drill' : 'fc'; save(); if (d.quick === 'weak') { startDrill('type', 20) } reset(); return }
  if (t.id === 'bCopy') { navigator.clipboard?.writeText(backup()).then(() => toast('Backup copy ပြီးပါပြီ — Notes/Files ထဲ paste လုပ်ထားပါ'), () => { $('#bText').value = backup(); toast('Copy မရလို့ အောက်က box ထဲ ထည့်ပေးထားပါတယ်') }); return }
  if (t.id === 'bDown') { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([backup()], { type: 'application/json' })); a.download = 'miteinander-a1-backup-' + today() + '.json'; a.click() } catch (er) {} $('#bText').value = backup(); return }
  if (t.id === 'bLoad') { restore($('#bText').value); return }
  if (t.id === 'bReset') { if (!ui.resetArm) { ui.resetArm = 1; renderSet(); setTimeout(() => { ui.resetArm = 0 }, 4000); return } P = {}; LOG = {}; ui.resetArm = 0; save(); toast('Reset ပြီးပါပြီ'); render(); return }
});
document.addEventListener('click', e => { const c = e.target.closest('#card'); if (c && U.tab === 'fc' && !e.target.closest('button')) { ui.fcFlip = !ui.fcFlip; c.classList.toggle('f') } });
document.addEventListener('submit', e => { if (e.target.id === 'aform') { e.preventDefault(); const v = $('#ain').value; if (v.trim()) checkTyped(v) } });
document.addEventListener('change', e => {
  const id = e.target.id;
  if (['sort', 'pos', 'art', 'src', 'st'].includes(id)) { if (id === 'pos') $('#art').value = ''; ui.drill = null; reset(); return }
  if (id === 'sVoice') { S.voice = e.target.value; save(); TTS.load(); TTS.say('Hallo! Ich bin ' + S.voice.split(' ')[0]) }
  if (id === 'sAuto') { S.auto = e.target.checked; save() }
  if (id === 'sIpa') { S.ipa = e.target.checked; save() }
  if (id === 'sRate') { S.rate = +e.target.value; save() }
  if (id === 'bFile') { const f = e.target.files[0]; if (f) f.text().then(restore) }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { ui.drill = null; reset() } if (e.target.id === 'sRate') $('#rv').textContent = (+e.target.value).toFixed(2) });
document.addEventListener('keydown', e => {
  if (ui.di >= 0) { if (e.target.matches('textarea')) return; if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'Escape') closeDetail(); else if (e.key.toLowerCase() === 'p') TTS.say(BYID[ui.ctx[ui.di]].de); return }
  if (e.target.matches('input,select,textarea')) return;
  if (U.tab === 'fc') { if (e.key === ' ') { e.preventDefault(); ui.fcFlip = !ui.fcFlip; $('#card')?.classList.toggle('f') } else if (['1', '2', '3'].includes(e.key)) rate(+e.key - 1); else if (e.key.toLowerCase() === 'p') { const w = BYID[ui.fcQueue[ui.fcIdx]]; if (w) TTS.say(w.de) } }
  if (U.tab === 'drill' && ui.drill?.ans && e.key === 'Enter') nextQ();
});
// swipe left/right in detail sheet
let sx = null, sy = null;
document.addEventListener('touchstart', e => { if (ui.di >= 0 && e.target.closest('.sheet')) { sx = e.touches[0].clientX; sy = e.touches[0].clientY } }, { passive: true });
document.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5 && !e.target.closest('textarea,table')) step(dx < 0 ? 1 : -1) }, { passive: true });

window.__mwa = { BYID: () => BYID, ui };
applyS();
fetch('words.json').then(r => r.json()).then(d => {
  W = d.words; CH = d.chapters; W.forEach(w => BYID[w.id] = w);
  $('#rail').innerHTML = `<button class="chip" data-ch="all">Alle</button>` + Object.keys(CH).map(k => `<button class="chip" data-ch="${esc(k)}" title="${esc(CH[k])}">${k == 0 ? 'Start' : 'L' + k}</button>`).join('');
  const nb = W.filter(w => w.src === 'book').length;
  $('#sub').textContent = `${W.length} words · Miteinander ${nb} + Ergänzung ${W.length - nb} · 🔊 · IPA · မြန်မာ / English`;
  render();
}).catch(() => { $('#sub').textContent = 'words.json ဖွင့်လို့ မရပါ — internet စစ်ပြီး reload လုပ်ပါ။' });
if ('serviceWorker' in navigator && location.protocol === 'https:' && /github\.io$/.test(location.hostname)) { navigator.serviceWorker.register('sw.js').catch(() => {}) }
}
