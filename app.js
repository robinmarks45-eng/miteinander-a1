/* Miteinander A1 Wortschatz — v3.3 (Schreiben / spelling lab) */
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DAY = 864e5;
// local calendar day (not UTC): a review at 00:30 in Germany/Myanmar counts for that day, so streaks don't break
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => ymd(new Date());
const daysAgo = i => { const d = new Date(); return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() - i)) };

/* ---------- storage ---------- */
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch (e) { return d } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} };
let P = load('mwa1-progress', {});            // id -> {b, d, s(star), w(weak), n(note), st(studied)}
let LOG = load('mwa1-log', {});               // yyyy-mm-dd -> reviews
let ERR = load('mwa1-errs', {});              // spelling mistake type -> count
let S = Object.assign({ voice: '', rate: 0.9, auto: false, font: 17, ipa: true, view: 'compact', theme: 'system', strictCase: true, strictUml: true, askArt: true, retry: true, newPerDay: 20, lastBackup: 0 }, load('mwa1-settings', {}));
let NEWD = load('mwa1-new', {});              // yyyy-mm-dd -> new cards introduced in Karten
const U = Object.assign({ ch: 'all', tab: 'list' }, load('mwa1-ui', {}));
if (!['list', 'fc', 'drill', 'prog', 'set'].includes(U.tab)) U.tab = 'list';
const save = () => { store('mwa1-progress', P); store('mwa1-log', LOG); store('mwa1-new', NEWD); store('mwa1-errs', ERR); store('mwa1-settings', S); store('mwa1-ui', { ch: U.ch, tab: U.tab, fcDir: U.fcDir }) };
/* spelling track (separate from recognition so a der/die/das click or a flashcard never counts as "can spell it") */
const spBox = id => P[id]?.sb ?? -1;
const spDue = id => spBox(id) >= 0 && P[id].sd <= Date.now();
const spWeak = id => (P[id]?.se || 0) > 0 && spBox(id) < 3;
const spSure = id => spBox(id) >= 3;
const artWeak = id => (P[id]?.ae || 0) > 0 && (P[id]?.aok || 0) < 2;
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
  say(t, slow) {
    try {
      const busy = speechSynthesis.speaking || speechSynthesis.pending; speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(t).replace(/·/g, '').replace(/\(.*?\)/g, '').replace(/\s*\/\s*/g, ', ')); u.lang = 'de-DE'; if (this.v) u.voice = this.v; u.rate = slow ? 0.55 : +S.rate || 0.9;
      // Chrome/Android can drop an utterance queued in the same tick as cancel()
      if (busy) setTimeout(() => speechSynthesis.speak(u), 60); else speechSynthesis.speak(u);
    } catch (e) { toast('ဒီ browser မှာ အသံထွက်စနစ် မရှိပါ') }
  }
};
try { speechSynthesis.onvoiceschanged = () => { TTS.load(); if (U.tab === 'set') render() } } catch (e) {}

let tt;
function toast(m) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t) } t.textContent = m; clearTimeout(tt); tt = setTimeout(() => t.remove(), Math.max(2200, m.length * 70)) }

/* ---------- filtering ---------- */
// search ignores umlauts: "mude", "muede" and "müde" all find müde
const base = s => s.replace(/[äàâ]/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/·/g, '');
const HAY = new Map();
const hay = w => { let h = HAY.get(w.id); if (!h) { h = (w.de + ' ' + w.lemma + ' ' + w.en + ' ' + w.my + ' ' + w.fam).toLowerCase(); h += ' ' + base(h); HAY.set(w.id, h) } const n = P[w.id]?.n; return n ? h + ' ' + n.toLowerCase() + ' ' + base(n.toLowerCase()) : h };
function filtered(opts = {}) {
  const q = $('#q').value.trim().toLowerCase(), qs = q ? [...new Set([q, base(q), base(q.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u'))])] : [], pos = $('#pos').value, art = $('#art').value, src = $('#src').value, st = opts.ignoreStatus ? '' : $('#st').value;
  let a = W.filter(w => (U.ch === 'all' || w.ch == U.ch) && (!src || w.src === src) &&
    (!pos || (pos === 'other' ? !['n','v','adj','adv','prep','phr'].includes(w.pos) : w.pos === pos)) &&
    (!art || w.g === art) &&
    (!st || (st === 'star' ? P[w.id]?.s : st === 'weak' ? isWeak(w.id) : st === 'spdue' ? spDue(w.id) : st === 'spweak' ? spWeak(w.id) : st === 'artweak' ? artWeak(w.id) : status(w.id) === st)) &&
    (!q || qs.some(x => hay(w).includes(x))));
  const s = $('#sort').value;
  if (s === 'freq') a.sort((x, y) => y.z - x.z); else if (s === 'az') a.sort((x, y) => x.lemma.localeCompare(y.lemma, 'de')); else a.sort((x, y) => x.ch - y.ch || (x.o ?? x.id) - (y.o ?? y.id));
  return a;
}
const gcls = w => w.g.includes('/') ? '' : w.g;
const head = w => { const m = w.de.match(/^(der\/die|der|die|das)\s+(.*)$/); return m ? `<span class="art">${esc(m[1])}</span> ${esc(m[2])}` : esc(w.de) };
const plural = w => w.pos === 'n' ? (w.forms === 'Sg.' ? 'nur Sg.' : w.forms === 'Pl.' ? 'nur Pl.' : w.forms ? 'die ' + w.forms : '') : w.forms;
const stTag = id => { const s = status(id); return (P[id]?.w ? '<span class="tag wk">weak</span>' : s === 'known' ? '<span class="tag k">✓</span>' : s === 'learn' ? '<span class="tag l">…</span>' : '') + (spWeak(id) ? '<span class="tag wk" title="Spelling mistakes">✍!</span>' : spSure(id) ? '<span class="tag k" title="Spelling sicher">✍</span>' : '') };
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
// phone Back button / swipe-back closes the sheet (or leaves a drill) instead of leaving the app
const pushNav = k => { try { if (history.state?.mwa !== k) history.pushState({ mwa: k }, '') } catch (e) {} };
const popNav = k => { try { if (history.state?.mwa === k) history.back() } catch (e) {} };
function openDetail(i, ctx) {
  if (ctx) ui.ctx = ctx; ui.di = i; ui.retFocus = document.activeElement; pushNav('sheet'); renderDetail();
  $('.sheet')?.focus({ preventScroll: true });
  const w = BYID[ui.ctx[i]]; if (S.auto && w) TTS.say(w.de);
}
function closeDetail(fromPop) {
  if (ui.di < 0) return;
  const i = ui.di; ui.di = -1; $('#sheet').innerHTML = ''; document.body.style.overflow = '';
  if (!fromPop) popNav('sheet');
  if (U.tab === 'list') renderList(); else render();
  const f = U.tab === 'list' ? $(`[data-open="${i}"]`) : ui.retFocus; if (f && document.contains(f)) f.focus({ preventScroll: true });
}
window.addEventListener('popstate', () => {
  if (ui.di >= 0) { closeDetail(true); return }
  if (U.tab === 'drill' && ui.drill) { ui.drill = null; render() }
});
function renderDetail() {
  const w = BYID[ui.ctx[ui.di]]; if (!w) return closeDetail();
  const p = P[w.id] || {}, c = w.conj, s = status(w.id);
  const statBtn = (k, l) => `<button data-mark="${k}" aria-pressed="${k === 'weak' ? !!p.w : (!p.w && s === k)}">${l}</button>`;
  document.body.style.overflow = 'hidden';
  $('#sheet').innerHTML = `<div class="ov" id="ov"><section class="sheet" tabindex="-1" role="dialog" aria-modal="true" aria-label="${esc(w.de)}">
  <div class="shead"><button class="btn" data-close>← Liste</button><span class="hint">${ui.di + 1} / ${ui.ctx.length}</span>
    <span><button class="ib ${p.s ? 'on' : ''}" data-star="${w.id}" aria-label="Star">${p.s ? '★' : '☆'}</button><button class="ib" data-close aria-label="Close">✕</button></span></div>
  <div class="sbody" id="sbody">
    <div class="hint">${esc(CH[w.ch] || '')} · ${POSN[w.pos] || w.pos} · ${w.src === 'book' ? 'Miteinander Lernwortschatz' : 'Ergänzung'} · Frequency #${w.rank}</div>
    <div class="dword ${gcls(w)}">${head(w)}</div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${S.ipa ? `<span class="ipa">${esc(w.ipa)}</span>` : ''}<button class="btn" data-say="${esc(w.de)}">🔊 Listen</button><button class="btn" data-slow="${esc(w.de)}">🐢 Slow</button></div>
    <div><div class="my" style="font-size:20px">${esc(w.my)}</div><div>${esc(w.en)}</div></div>
    ${w.forms ? `<div class="sec"><h4>${w.pos === 'n' ? 'PLURAL' : w.pos === 'v' ? 'FORMEN (er/sie/es · Perfekt)' : 'FORMEN'}</h4>${esc(plural(w))}</div>` : ''}
    ${c ? `<div class="sec"><h4>${c.tense ? esc(c.tense.toUpperCase()) + ' (' + esc(c.inf) + ')' : 'PRÄSENS'}${c.pret ? ' · Präteritum: ' + esc(c.pret) : ''}</h4><table class="cj">${c.table.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}${c.perf ? `<tr><td>Perfekt</td><td>${esc(c.perf)}</td></tr>` : ''}</table></div>` : ''}
    ${w.ex ? `<div class="sec"><h4>BEISPIEL</h4><div class="ex"><span>${esc(w.ex)}${w.exen ? `<br><span class="pl">${esc(w.exen)}</span>` : ''}</span><button class="ib" data-say="${esc(w.ex)}" aria-label="Beispiel vorlesen">🔊</button></div></div>` : ''}
    ${w.gr?.length ? `<div class="sec"><h4>GRAMMATIK</h4><ul class="gr my">${w.gr.map(g => `<li>${esc(g)}</li>`).join('')}</ul></div>` : ''}
    ${w.mn ? `<div class="sec"><h4>MNEMONIC · မှတ်ဉာဏ်ချိတ်</h4><div class="my">${esc(w.mn)}</div></div>` : ''}
    ${w.fam ? `<div class="sec"><h4>WORTFAMILIE · ဆက်စပ်စကားလုံး</h4>${esc(w.fam)}</div>` : ''}
    ${w.assoc ? `<div class="sec"><h4>ASSOZIATION · ↔ / collocation</h4><span class="my">${esc(w.assoc)}</span></div>` : ''}
    <div class="sec"><h4>STATUS — ကိုယ်တိုင် မှတ်ပါ</h4><div class="stat">${statBtn('new', 'New')}${statBtn('learn', '✓ Studied')}${statBtn('known', '★ Known')}${statBtn('weak', '! Weak')}</div>
      ${p.d && (p.b ?? -1) >= 0 ? `<div class="hint" style="margin-top:6px">နောက်တစ်ကြိမ် ပြန်လေ့ကျင့်ရန်: ${new Date(p.d).toLocaleDateString()}</div>` : ''}</div>
    <div class="sec"><h4>✍ SCHREIBEN · စာလုံးပေါင်း</h4><div class="spst"><span>${spBox(w.id) < 0 ? 'မရေးရသေး' : spSure(w.id) ? '✓ sicher · Box ' + p.sb : 'Box ' + p.sb}</span>${p.se ? `<span class="tag wk">${p.se}× မှား</span>` : ''}${w.g && p.ae != null ? `<span class="hint">Artikel ✗${p.ae || 0} · ✓${p.aok || 0} ဆက်တိုက်</span>` : ''}
      ${spellTarget(w, 'sm') ? `<button class="btn" data-spellone="${w.id}">✍ ရေးကြည့်မယ်</button>` : ''}</div></div>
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
// daily cap on NEW cards, so reviews don't pile up (Leitner works only if due cards get done); 0 = no cap
const newToday = () => NEWD[today()] || 0;
const newLeft = () => { const cap = +S.newPerDay || 0; return cap ? Math.max(0, cap + (ui.extraNew || 0) - newToday()) : Infinity };
const isNewCard = id => box(id) < 0;
function buildQueue() {
  const a = filtered(), n = Date.now();
  const rev = a.filter(w => !isNewCard(w.id) && P[w.id].d <= n).sort((x, y) => (isWeak(y.id) - isWeak(x.id)) || box(x.id) - box(y.id) || y.z - x.z);
  // new words keep the list's sort order (Frequency / Buch-Reihenfolge / A–Z), weak-marked first
  const nw = a.filter(w => isNewCard(w.id)).sort((x, y) => isWeak(y.id) - isWeak(x.id)).slice(0, newLeft());
  ui.fcQueue = [...rev, ...nw].map(w => w.id); ui.fcIdx = 0; ui.fcFlip = false; ui.fcBuilt = true;
}
function renderFC() {
  if (!ui.fcBuilt) buildQueue();
  const a = filtered(), known = a.filter(w => status(w.id) === 'known').length;
  const dir = U.fcDir || 'de';
  const w = BYID[ui.fcQueue[ui.fcIdx]];
  const cap = +S.newPerDay || 0;
  let h = `<div class="bar2"><span class="meta">${Math.max(0, ui.fcQueue.length - ui.fcIdx)} cards left · ${known}/${a.length} known${cap ? ` · New ဒီနေ့ ${newToday()}/${cap + (ui.extraNew || 0)}` : ''}</span><span style="display:flex;gap:6px;flex-wrap:wrap">
   <button class="chip" id="dir">${dir === 'de' ? 'Deutsch → မြန်မာ' : 'မြန်မာ → Deutsch'}</button><button class="chip" id="reset">Shuffle</button>${ui.undo ? '<button class="chip" id="undo">↶ Undo</button>' : ''}</span></div>`;
  if (!w) {
    const newLeftInSet = a.filter(x => isNewCard(x.id)).length;
    const capHit = newLeftInSet && newLeft() === 0;
    $('#view').innerHTML = h + `<div class="empty"><p>${capHit ? `ဒီနေ့ due ကတ်တွေ ပြီးပါပြီ ✓ · New စကားလုံး ${newToday()} ခု လေ့လာပြီးပြီ (တစ်နေ့ limit ${cap + (ui.extraNew || 0)})။ မနက်ဖြန် ပြန်လာရင် due ကတ်တွေ ပေါ်လာပါမယ်။` : 'ဒီအုပ်စုမှာ ကတ်တွေ အကုန်ပြီးပါပြီ 🎉 — Shuffle နှိပ်ပြီး ထပ်လေ့ကျင့်နိုင်ပါတယ်။'}</p>
      <p style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">${newLeftInSet ? `<button class="chip" id="morenew">+10 new words</button>` : ''}<button class="chip" id="reset">Shuffle — အကုန် ပြန်လှန်မယ်</button></p></div>`;
    return;
  }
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
  const wasNew = isNewCard(id);
  ui.undo = { id, prev: JSON.stringify(P[id] || null), idx: ui.fcIdx, q: ui.fcQueue.slice(), d: today(), wasNew };
  if (wasNew) NEWD[ui.undo.d] = newToday() + 1;
  srs(id, r); save();
  if (r === 0) ui.fcQueue.splice(Math.min(ui.fcQueue.length, ui.fcIdx + 5), 0, id);
  ui.fcIdx++; ui.fcFlip = false; renderDue(); renderFC();
}
function undo() { const u = ui.undo; if (!u) return; const pv = JSON.parse(u.prev); if (pv) P[u.id] = pv; else delete P[u.id]; if (LOG[u.d]) LOG[u.d]--; if (u.wasNew && NEWD[u.d]) NEWD[u.d]--; ui.fcQueue = u.q; ui.fcIdx = u.idx; ui.fcFlip = false; ui.undo = null; save(); renderDue(); renderFC() }

/* ---------- drills ---------- */
// kind: 'spell' = typed, strict, own SRS track · 'rec' = recognition
const DRILLS = {
  sm:  ['✍ Bedeutung → Schreiben', 'မြန်မာ/English ကြည့်ပြီး German ကို တိတိကျကျ ရေးပါ — Nomen ဆို article + စာလုံးကြီး', 'spell'],
  sd:  ['🎧 Diktat', 'အသံကြားတဲ့အတိုင်း ရေးပါ (Goethe Hören + Schreiben)', 'spell'],
  sc:  ['▢ Lückentext', 'Beispiel ဝါကျထဲ ပျောက်နေတဲ့ စကားလုံးကို ရေးဖြည့်ပါ', 'spell'],
  spl: ['🔢 Plural', 'Nomen ရဲ့ အများကိန်းကို ရေးပါ (Umlaut, -e, -en, -er, -s)', 'spell'],
  spf: ['⏱ Perfekt', 'hat / ist + Partizip II ကို ရေးပါ', 'spell'],
  listen: ['👂 Hören → Bedeutung', 'အသံကြားပြီး အဓိပ္ပာယ်မှန် ရွေးပါ (၄ ခုထဲက)', 'rec'],
  art: ['der · die · das', 'Nomen ရဲ့ article ရွေးပါ (Pl.-only Nomen မပါ)', 'rec'],
};
const isSpell = m => DRILLS[m]?.[2] === 'spell';
const ERRN = { art: 'Article မှား', noart: 'Article မပါ', case: 'Groß/klein — စာလုံးကြီး/သေး', uml: 'ä ö ü ß', ieei: 'ie ↔ ei', double: 'Doppelkonsonant (mm, tt, ss…)', other: 'Spelling' };
const norm = s => String(s).toLowerCase().replace(/·/g, '').replace(/\(sich\)\s*/g, '').replace(/[!?.…,;:"„“]/g, '').replace(/\s+/g, ' ').trim();
const translit = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
const fold = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss');
const sp = s => String(s).replace(/[„“"!?.,;:…]/g, '').replace(/\s+/g, ' ').trim();
const cleanDe = s => s.replace(/^\(sich\)\s*/, '').replace(/\s*\([^)]*\)/g, '').replace(/·/g, '').replace(/[!?.]+$/, '').trim();
function strictEq(v, t) { let a = sp(v), b = sp(t); if (!S.strictUml) { a = fold(a); b = fold(b) } if (!S.strictCase) { a = a.toLowerCase(); b = b.toLowerCase() } return a === b }
function clozeOf(w) {
  if (!w.ex || !['n', 'v', 'adj', 'adv', 'prep', 'q', 'pron', 'conj', 'num'].includes(w.pos)) return null;
  const forms = new Set([w.lemma.toLowerCase()]);
  if (w.pos === 'n' && w.forms && !/^(Sg|Pl)\./.test(w.forms)) forms.add(w.forms.toLowerCase());
  if (w.conj) { w.conj.table.forEach(r => forms.add(r[1].split(' ')[0].toLowerCase())); if (w.conj.perf) forms.add(w.conj.perf.split(' ').pop().toLowerCase()) }
  const toks = w.ex.match(/[A-Za-zÄÖÜäöüß-]+/g) || [];
  const core = w.lemma.toLowerCase();
  const hit = toks.find(t => forms.has(t.toLowerCase())) || (w.pos === 'adj' && core.length > 3 ? toks.find(t => t.toLowerCase().startsWith(core) && t.length - core.length <= 3) : null);
  if (!hit) return null;
  return { ans: hit, text: w.ex.replace(new RegExp('(^|[^A-Za-zÄÖÜäöüß])' + hit.replace(/[-]/g, '\\-') + '(?![A-Za-zÄÖÜäöüß])'), '$1_____') };
}
// what must be typed for word w in spelling mode m → {main, alts[], art?, body?, say}
function spellTarget(w, m) {
  if (m === 'spl') { if (w.pos !== 'n' || !w.forms || /^(Sg|Pl)\./.test(w.forms) || /\s|\//.test(w.forms)) return null; return { main: w.forms, alts: ['die ' + w.forms], say: 'die ' + w.forms } }
  if (m === 'spf') {
    const x = w.pos === 'v' && (w.forms || '').match(/\b((?:hat|ist|hat\/ist)\s+[^,()]+?)\s*(?:\(|,|$)/); if (!x) return null;
    let t = x[1].trim(); const alts = [];
    if (t.startsWith('hat/ist')) { const pp = t.slice(8); t = 'hat ' + pp; alts.push('ist ' + pp) }
    if (/^\(sich\)/.test(w.de)) alts.push(t.replace(/^(hat|ist) /, '$1 sich '));
    return { main: t, alts, say: t };
  }
  if (m === 'sc') { const cz = clozeOf(w); return cz ? { main: cz.ans, alts: [], cz, say: w.ex } : null }
  if (/…|\.\.\./.test(w.de)) return null;
  const s = cleanDe(w.de);
  const g = s.match(/^(der\/die|der|die|das)\s+(.+)$/);
  if (g) {
    const body = g[2]; if (body.includes('/')) return null;
    const arts = g[1].split('/');
    const alts = arts.slice(1).map(a => a + ' ' + body); if (!S.askArt) alts.push(body);
    return { main: arts[0] + ' ' + body, alts, art: arts, body, say: w.de };
  }
  if (s.includes('/') || s.length > 34) return null;
  const alts = [];
  if (/^\(sich\)/.test(w.de)) alts.push('sich ' + s);
  if (s.endsWith('-')) alts.push(s.slice(0, -1));
  return { main: s, alts, say: s.replace(/-$/, '') };
}
function diagnose(v, T) {
  const out = []; let a = sp(v), b = sp(T.main);
  if (T.art) {
    const parts = a.split(' '), ta = parts[0].toLowerCase();
    if (['der', 'die', 'das'].includes(ta)) { if (!T.art.includes(ta)) out.push('art'); a = parts.slice(1).join(' ') } else if (S.askArt) out.push('noart');
    b = T.body;
  }
  if (a === b) return out;
  // find the smallest set of "forgivable" differences that makes the two equal → can report 2 types at once
  const TR = {
    case: s => s.toLowerCase(),
    uml: s => s.replace(/ä|ae/g, 'a').replace(/ö|oe/g, 'o').replace(/ü|ue/g, 'u').replace(/Ä|Ae/g, 'A').replace(/Ö|Oe/g, 'O').replace(/Ü|Ue/g, 'U').replace(/ß/g, 'ss'),
    ieei: s => s.replace(/ie|ei/g, 'Ɛ'),
    double: s => s.replace(/([A-Za-zÄÖÜäöüß])\1/g, '$1'),
  };
  const keys = Object.keys(TR);
  const sets = []; for (let m = 1; m < 16; m++) sets.push(keys.filter((_, i) => m & (1 << i)));
  sets.sort((x, y) => x.length - y.length);
  const hit = sets.find(ks => { let x = a, y = b; ks.forEach(k => { x = TR[k](x); y = TR[k](y) }); return x === y });
  return out.concat(hit || ['other']);
}
// character diff (LCS, case-insensitive match; case differences marked)
function charDiff(typed, target) {
  const n = typed.length, m = target.length, dp = Array.from({ length: n + 1 }, () => new Int16Array(m + 1));
  const eq = (x, y) => x.toLowerCase() === y.toLowerCase();
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = eq(typed[i], target[j]) ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (eq(typed[i], target[j])) { out.push([typed[i] === target[j] ? 'eq' : 'case', target[j]]); i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push(['del', typed[i++]]);
    else out.push(['ins', target[j++]]);
  }
  while (i < n) out.push(['del', typed[i++]]); while (j < m) out.push(['ins', target[j++]]);
  return out.map(([t, c]) => `<span class="d-${t}">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('');
}
function maskHint(t, lvl) {
  if (lvl <= 0) return '';
  return [...t].map((c, i) => (c === ' ' || c === '-' || i === 0 || (lvl >= 2 && (i % 2 === 0 || 'äöüßÄÖÜ'.includes(c))) || (lvl >= 3 && i === t.length - 1)) ? c : '_').join(' ') + `   (${t.replace(/\s/g, '').length})`;
}
const SPI = [0, 1, 3, 7, 14, 30];
function srsSpell(id, ok, hinted) {
  const p = pr(id), b = p.sb ?? -1;
  if (ok) p.sb = hinted ? Math.max(0, b) : b < 0 ? 2 : Math.min(5, b + 1);
  else { p.sb = 0; p.se = (p.se || 0) + 1 }
  p.sd = Date.now() + (ok ? SPI[p.sb] * DAY : 10 * 60 * 1000);
  logRev();
}
function poolFor(mode) {
  const a = filtered();
  if (mode === 'art') return a.filter(w => /^(der|die|das)$/.test(w.g) && w.forms !== 'Pl.');
  if (isSpell(mode)) return a.filter(w => spellTarget(w, mode));
  return a;
}
function startDrill(mode, n, ids) {
  let pool = ids ? ids.map(i => BYID[i]).filter(Boolean) : poolFor(mode);
  if (ids && isSpell(mode)) pool = pool.filter(w => spellTarget(w, mode));
  if (pool.length < (mode === 'listen' ? 4 : 1)) { toast('ဒီ filter မှာ ဒီလေ့ကျင့်ခန်းအတွက် စကားလုံး မလုံလောက်ပါ'); return false }
  const now = Date.now();
  const pri = w => {
    const p = P[w.id] || {};
    if (isSpell(mode)) return (spDue(w.id) ? 0 : spWeak(w.id) ? 1 : spBox(w.id) < 0 ? 2 + (status(w.id) === 'new' ? 0.5 : 0) : 3.5) + Math.random() * 1.2;
    if (mode === 'art') return (artWeak(w.id) ? 0 : p.ae == null ? 1 : 2.5) + Math.random() * 1.5;
    return (isWeak(w.id) ? 0 : status(w.id) === 'learn' && p.d <= now ? 1 : status(w.id) === 'new' ? 2 : status(w.id) === 'learn' ? 3 : 4) + Math.random() * 1.5;
  };
  if (!ids) pool.sort((a, b) => pri(a) - pri(b));
  ui.drill = { mode, items: pool.slice(0, n).map(w => w.id), i: 0, ok: 0, wrong: [], ans: null, hint: 0, failed: false, errs: {}, rq: {}, rqOk: 0, rqN: 0, all: filtered({ ignoreStatus: true }) };
  ui.drill.n0 = ui.drill.items.length; pushNav('drill');
  if (ui.drill.all.length < 4) ui.drill.all = W;
  renderDrill(); return true;
}
function toggles() {
  const t = (id, on, l) => `<label class="tg"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${l}</label>`;
  return `<div class="tgs">${t('oCase', S.strictCase, 'Groß/klein strict')}${t('oUml', S.strictUml, 'ä ö ü ß strict')}${t('oArt', S.askArt, 'Nomen + article')}${t('oRetry', S.retry, 'မှားရင် ပြန်ရေး')}</div>`;
}
function renderDrillHome() {
  const a = filtered(), ids = a.map(w => w.id);
  const due = dueIds().filter(id => BYID[id] && ids.includes(id)).length, sd = ids.filter(spDue).length, sw = ids.filter(spWeak).length, sure = ids.filter(spSure).length;
  const card = k => { const [t, d] = DRILLS[k], n = poolFor(k).length; return `<div class="mode"><b>${t}</b><span class="hint my">${d}</span><span class="hint">${n} words${isSpell(k) ? ' · ✍ due ' + poolFor(k).filter(w => spDue(w.id)).length : ''}</span><span style="display:flex;gap:6px;margin-top:6px"><button class="chip" data-drill="${k}" data-n="10" ${n ? '' : 'disabled'}>10 ခု</button><button class="chip" data-drill="${k}" data-n="20" ${n ? '' : 'disabled'}>20 ခု</button></span></div>` };
  $('#view').innerHTML = `<div class="today">
    <div class="kpi"><b>${sd}</b><span class="hint">✍ ဒီနေ့ ပြန်ရေးရန်</span></div>
    <div class="kpi"><b>${sw}</b><span class="hint">✍ မှားဖူးတဲ့ စကားလုံး</span></div>
    <div class="kpi"><b>${sure}<small>/${a.length}</small></b><span class="hint">✍ ရေးတတ်ပြီ (Box 3+)</span></div>
    <div class="kpi"><b>${due}</b><span class="hint">↺ Karten due</span></div>
    <button class="btn pri go" data-drill="sm" data-n="20">✍ ဒီနေ့ Schreiben စမယ် →</button></div>
  <p class="meta">ရွေးထားတဲ့ chapter/filter: ${a.length} words · due → မှားဖူး → မရေးရသေး အစဉ်လိုက် ဦးစားပေးပါတယ်။</p>
  <h3 class="sect">✍ Schreiben · စာလုံးပေါင်း</h3>${toggles()}
  <div class="modes">${['sm', 'sd', 'sc', 'spl', 'spf'].map(card).join('')}</div>
  <h3 class="sect">👁 Erkennen · မှတ်မိမှု</h3>
  <div class="modes">${['listen', 'art'].map(card).join('')}</div>`;
}
function drillTop(D) {
  return `<div class="bar2"><span class="meta">${DRILLS[D.mode][0]} · ${Math.min(D.i + 1, D.items.length)}/${D.items.length} · ✓ ${D.ok}${D.isRetest ? ' · <b class="rqb">↺ ပြန်မေးခွန်း — ခုနက မှားခဲ့တာ</b>' : ''}</span><button class="chip" id="dhome">✕ ရပ်မယ်</button></div><div class="prog wide"><i style="width:${D.i / D.items.length * 100}%"></i></div>`;
}
function renderDrill() {
  const D = ui.drill; if (!D) return renderDrillHome();
  if (D.i >= D.items.length) {
    const et = Object.entries(D.errs).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]);
    $('#view').innerHTML = `<div class="drill"><div class="qbox"><div class="big">${D.ok} / ${D.n0 || D.items.length}</div><div class="hint">${DRILLS[D.mode][0]}${isSpell(D.mode) ? ' · ပထမအကြိမ်နဲ့ မှန်တာ' : ''}</div>${D.rqN ? `<div class="hint">↺ နောက်မှ ပြန်မေးတာ (အဖြေမပြဘဲ): <b>${D.rqOk} / ${D.rqN}</b> မှန်</div>` : ''}
    ${et.length ? `<div class="echips">${et.map(([k, n]) => `<span class="echip">${ERRN[k]} ×${n}</span>`).join('')}</div>` : ''}
    ${D.wrong.length ? `<div style="text-align:left"><b>ပြန်လေ့လာရန်:</b>${D.wrong.map((id, i) => { const T = isSpell(D.mode) ? spellTarget(BYID[id], D.mode) : null; return `<div><button class="chip" data-wopen="${i}" style="margin:3px 0">${esc(T ? T.main : BYID[id].de)}</button> <span class="my hint">${esc(BYID[id].my)}</span></div>` }).join('')}</div>` : '<div class="verdict ok">အကုန်မှန်ပါတယ် 🎉</div>'}
    </div><div class="rate">${D.wrong.length ? `<button class="a" id="dwrong">မှားတာတွေ ပြန်ရေးမယ် (${D.wrong.length})</button>` : ''}<button class="g" data-drill="${D.mode}" data-n="${D.items.length}">နောက်တစ်စု</button><button class="e" id="dhome">← Modes</button></div></div>`;
    return;
  }
  if (isSpell(D.mode)) return renderSpell();
  const w = BYID[D.items[D.i]];
  let body = '';
  const fb = D.ans ? `<div class="verdict ${D.ans.ok ? 'ok' : 'no'}">${D.ans.ok ? 'Richtig! ✓' : 'Falsch ✗'}</div>
    <div class="dword ${gcls(w)}" style="font-size:26px">${head(w)} <button class="ib" data-say="${esc(w.de)}" aria-label="Listen">🔊</button></div>
    <div class="my">${esc(w.my)} <span class="pl">· ${esc(w.en)}</span></div>` : '';
  if (D.mode === 'listen') {
    if (!D.opts) { const others = D.all.filter(x => x.id !== w.id && x.my !== w.my); const same = others.filter(x => x.pos === w.pos); const src = same.length >= 3 ? same : others; const pick = []; while (pick.length < 3 && src.length) { const c = src.splice(Math.floor(Math.random() * src.length), 1)[0]; if (!pick.find(p => p.my === c.my)) pick.push(c) } D.opts = [...pick, w].sort(() => Math.random() - .5).map(x => x.id) }
    body = `<div class="qbox"><button class="btn pri" data-say="${esc(w.de)}" style="justify-self:center;font-size:20px">🔊 ထပ်နားထောင်</button><button class="chip" data-slow="${esc(w.de)}" style="justify-self:center">🐢 Slow</button>${D.ans ? fb : '<div class="hint">ကြားရတဲ့ စကားလုံးရဲ့ အဓိပ္ပာယ် ရွေးပါ · 1–4</div>'}</div>
      <div class="opts">${D.opts.map((id, k) => `<button data-opt="${id}" class="my ${D.ans ? (id === w.id ? 'ok' : id === D.ans.pick ? 'no' : '') : ''}" ${D.ans ? 'disabled' : ''}><span class="pl">${k + 1}</span> ${esc(BYID[id].my)} <span class="pl">· ${esc(BYID[id].en)}</span></button>`).join('')}</div>
      ${D.ans ? '<div class="rate"><button class="e" id="dnext">Weiter → (Enter)</button></div>' : ''}`;
    if (!D.ans && !D.spoken) { D.spoken = 1; setTimeout(() => TTS.say(w.de), 200) }
  } else {
    body = `<div class="qbox"><div class="big">${D.ans ? `<span class="${w.g}-t">${w.g}</span>` : '___'} ${esc(w.lemma)}</div><div class="my">${esc(w.my)}</div>${D.ans ? `<div class="verdict ${D.ans.ok ? 'ok' : 'no'}">${D.ans.ok ? 'Richtig! ✓' : 'Falsch ✗'}</div><div class="hint my">${esc((w.gr || []).find(g => g.startsWith('Gender')) || '')}</div>` : '<div class="hint">1 = der · 2 = die · 3 = das</div>'}</div>
      <div class="opts art">${['der', 'die', 'das'].map(x => `<button class="${x}-t ${D.ans ? (x === w.g ? 'ok' : x === D.ans.pick ? 'no' : '') : ''}" data-art="${x}" ${D.ans ? 'disabled' : ''}>${x}</button>`).join('')}</div>
      ${D.ans ? '<div class="rate"><button class="e" id="dnext">Weiter → (Enter)</button></div>' : ''}`;
  }
  $('#view').innerHTML = drillTop(D) + `<div class="drill">${body}</div>`;
}
function renderSpell() {
  const D = ui.drill, w = BYID[D.items[D.i]], T = spellTarget(w, D.mode), g = gcls(w);
  let q = '';
  if (D.mode === 'sm') q = `<div class="my" style="font-size:24px">${esc(w.my)}</div><div class="hint">${esc(w.en)} · ${POSN[w.pos] || ''}${T.art && S.askArt ? ' · <b>der/die/das</b> + Nomen' : ''}</div>`;
  else if (D.mode === 'sd') q = `<div style="display:flex;gap:8px;justify-content:center"><button class="btn pri" data-say="${esc(T.say)}" style="font-size:20px">🔊 နားထောင်</button><button class="btn" data-slow="${esc(T.say)}">🐢</button></div>${D.hint || D.ans ? `<div class="my">${esc(w.my)} <span class="pl">· ${esc(w.en)}</span></div>` : '<div class="hint">Ctrl+Space = ထပ်နားထောင် · Hint = အဓိပ္ပာယ်</div>'}`;
  else if (D.mode === 'sc') q = `<div style="font-size:21px;line-height:1.5">${esc(T.cz.text)}</div><div class="hint">${esc(w.exen || '')}</div><div class="my hint">${esc(w.my)} · ${esc(w.en)}</div>`;
  else if (D.mode === 'spl') q = `<div class="big ${g ? g + '-t' : ''}" style="font-size:30px">${esc(cleanDe(w.de))}</div><div class="big" style="font-size:24px"><span class="die-t">die</span> _____ ?</div><div class="my hint">${esc(w.my)} · ${esc(w.en)}</div>`;
  else q = `<div class="big" style="font-size:30px">${esc(cleanDe(w.de))} → <span class="pl">ich habe / bin …</span></div><div class="my hint">${esc(w.my)} · ${esc(w.en)}</div><div class="hint">hat / ist + Partizip II</div>`;
  const hint = D.hint && !D.ans?.ok ? `<div class="prompt-hint">${esc(maskHint(T.main, D.hint))}</div>` : '';
  let fb = '';
  if (D.ans) {
    const A = D.ans;
    fb = `<div class="verdict ${A.ok ? 'ok' : 'no'}">${A.ok ? (A.retry ? 'ဒီတစ်ခါ မှန်ပြီ ✓ — လက်က မှတ်သွားပြီ' : 'Richtig! ✓') : A.reveal ? 'အဖြေ' : 'Falsch ✗'}</div>
      ${!A.ok && A.v ? `<div class="diff" aria-label="your answer compared to the correct one">${charDiff(sp(A.v), T.main)}</div><div class="hint">🟢 မှန် · <s>အနီ</s> = ပို/မှား · <u>ဝါ</u> = ကျန်ခဲ့ · ခရမ်း = case</div>` : ''}
      ${A.diags?.length ? `<div class="echips">${A.diags.map(k => `<span class="echip">${ERRN[k]}</span>`).join('')}</div>` : ''}
      <div class="dword ${g}" style="font-size:26px">${D.mode === 'sm' || D.mode === 'sd' ? head(w) : esc(T.main)} <button class="ib" data-say="${esc(T.say)}" aria-label="Listen">🔊</button></div>
      <div class="hint">${D.mode === 'sm' || D.mode === 'sd' ? (w.forms ? esc(w.pos === 'n' ? plural(w) : w.forms) + ' · ' : '') : esc(w.de) + ' · '}<span class="my">${esc(w.my)}</span></div>`;
  }
  const waiting = !D.ans || (!D.ans.ok && D.failed && S.retry && !D.ans.skip);
  $('#view').innerHTML = drillTop(D) + `<div class="drill"><div class="qbox">${q}${hint}${fb}</div>
    ${waiting ? `<form class="ans" id="aform"><input id="ain" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${D.ans ? 'အမှန်ကို ပြန်ရေးပါ…' : D.mode === 'spl' ? 'die …' : D.mode === 'spf' ? 'hat … / ist …' : 'Deutsch…'}" aria-label="Antwort"><button class="btn pri">${D.ans ? 'Retry' : 'Check'}</button></form>
      <div class="uml">${['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'].map(c => `<button data-ch2="${c}" type="button">${c}</button>`).join('')}</div>
      <div class="rate small">${D.ans
        ? `${D.ans.v ? '<button class="g" id="override">ကျွန်တော့်အဖြေ မှန်တယ်</button>' : ''}<button class="e" id="dskipnext">ကျော်မယ် →</button>`
        : `<button class="g" id="hint">💡 Hint${D.hint ? ' ' + D.hint + '/3' : ''}</button><button class="a" id="skip">မသိဘူး — အဖြေပြ</button>`}</div>`
    : `<div class="rate">${D.ans && !D.ans.ok && D.ans.v ? '<button class="g" id="override">ကျွန်တော့်အဖြေ မှန်တယ်</button>' : ''}<button class="e" id="dnext">Weiter → (Enter)</button></div>`}
    ${D.ans && w.ex && D.mode !== 'sc' ? `<div class="ex"><span>${esc(w.ex)}${w.exen ? `<br><span class="pl">${esc(w.exen)}</span>` : ''}</span><button class="ib" data-say="${esc(w.ex)}" aria-label="Beispiel">🔊</button></div>` : ''}</div>`;
  const inp = $('#ain'); if (inp) inp.focus({ preventScroll: true });
  if (D.mode === 'sd' && !D.ans && !D.spoken) { D.spoken = 1; setTimeout(() => TTS.say(T.say), 250) }
}
// a missed word comes back 4 questions later, answer hidden → real retrieval, not just copying
function requeue(D, id) { if (D.rq[id] || D.isRetest) return; D.rq[id] = 1; D.items.splice(Math.min(D.items.length, D.i + 4), 0, id) }
function checkSpell(v) {
  const D = ui.drill, id = D.items[D.i], w = BYID[id], T = spellTarget(w, D.mode);
  const ok = [T.main, ...T.alts].some(t => strictEq(v, t));
  if (D.isRetest) {
    if (!D.failed) { D.rqN++; if (ok) { D.rqOk++; const p = pr(id); p.sb = Math.max(p.sb ?? 0, 1); p.sd = Date.now() + DAY } else D.failed = true }
    D.ans = ok ? { ok: true, retry: D.failed } : { ok: false, v, diags: diagnose(v, T) };
    save(); renderDue(); renderSpell(); TTS.say(T.say); return;
  }
  if (ok) {
    if (!D.failed) { srsSpell(id, true, D.hint > 0); if (!D.hint) D.ok++; else D.wrong.push(id) }
    D.ans = { ok: true, retry: D.failed };
  } else {
    const diags = diagnose(v, T);
    if (!D.failed) {
      D.prev = JSON.stringify(P[id] || null);
      srsSpell(id, false); D.failed = true; D.wrong.push(id); requeue(D, id);
      diags.forEach(k => { ERR[k] = (ERR[k] || 0) + 1; D.errs[k] = (D.errs[k] || 0) + 1 }); D.lastDiags = diags;
    }
    D.ans = { ok: false, v, diags };
  }
  save(); renderDue(); renderSpell();
  TTS.say(T.say);
}
function overrideSpell() {
  const D = ui.drill, id = D.items[D.i];
  if (D.isRetest) { if (D.failed) { D.rqOk++; const p = pr(id); p.sb = Math.max(p.sb ?? 0, 1); p.sd = Date.now() + DAY } D.failed = false; D.ans = { ok: true }; save(); renderSpell(); return }
  if (D.failed) {
    const pv = JSON.parse(D.prev || 'null'); if (pv) P[id] = pv; else delete P[id];
    (D.lastDiags || []).forEach(k => { if (ERR[k]) ERR[k]--; if (D.errs[k]) D.errs[k]-- });
    D.wrong = D.wrong.filter(x => x !== id); srsSpell(id, true, false); D.ok++;
    if (D.rq[id]) { const k = D.items.indexOf(id, D.i + 1); if (k > 0) D.items.splice(k, 1); delete D.rq[id] }
  }
  D.failed = false; D.ans = { ok: true, retry: false }; save(); renderDue(); renderSpell();
}
function revealSpell() {
  const D = ui.drill, id = D.items[D.i], T = spellTarget(BYID[id], D.mode);
  if (D.isRetest) { if (!D.failed) { D.rqN++; D.failed = true } }
  else if (!D.failed) { D.prev = JSON.stringify(P[id] || null); srsSpell(id, false); D.failed = true; D.wrong.push(id); D.lastDiags = []; requeue(D, id) }
  D.ans = { ok: false, reveal: true }; save(); renderDue(); renderSpell(); TTS.say(T.say);
}
function answer(ok, extra = {}) {
  const D = ui.drill, id = D.items[D.i];
  D.ans = Object.assign({ ok }, extra);
  if (ok) D.ok++; else D.wrong.push(id);
  if (D.mode === 'art') { const p = pr(id); if (ok) p.aok = (p.aok || 0) + 1; else { p.ae = (p.ae || 0) + 1; p.aok = 0 } logRev() }
  else srs(id, ok ? 1 : 0);
  save(); renderDue(); renderDrill();
  if (D.mode !== 'listen') TTS.say(BYID[id].de);
}
function nextQ() { const D = ui.drill; D.i++; D.ans = null; D.opts = null; D.spoken = 0; D.hint = 0; D.failed = false; D.prev = null; D.lastDiags = null; D.isRetest = isSpell(D.mode) && D.i < D.items.length && D.items.indexOf(D.items[D.i]) < D.i; renderDrill(); window.scrollTo(0, 0) }

/* ---------- progress ---------- */
function renderProg() {
  const tot = W.length, k = W.filter(w => status(w.id) === 'known').length, l = W.filter(w => status(w.id) === 'learn').length, wk = W.filter(w => isWeak(w.id)).length, st = W.filter(w => P[w.id]?.s).length;
  const ss = W.filter(w => spSure(w.id)).length, sdue = W.filter(w => spDue(w.id)).length, sw = W.filter(w => spWeak(w.id)).length, aw = W.filter(w => artWeak(w.id)).length;
  const errs = Object.entries(ERR).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]), emx = Math.max(1, ...errs.map(e => e[1]));
  const days = [...Array(14)].map((_, i) => { const d = daysAgo(13 - i); return [d, LOG[d] || 0] });
  const mx = Math.max(1, ...days.map(d => d[1]));
  let streak = 0; for (let i = 0; ; i++) { const d = daysAgo(i); if (LOG[d]) streak++; else if (i > 0) break; if (i > 400) break }
  const rows = Object.keys(CH).map(c => { const ws = W.filter(w => w.ch == c), kk = ws.filter(w => status(w.id) === 'known').length, ll = ws.filter(w => status(w.id) === 'learn').length, sk = ws.filter(w => spSure(w.id)).length; return `<div class="chrow"><button class="chip" data-gotoch="${esc(c)}" title="${esc(CH[c])}">${c == 0 ? 'Start' : 'L' + c}</button><div class="sbar" aria-label="${kk} known, ${ll} learning of ${ws.length}"><i class="k" style="width:${kk / ws.length * 100}%"></i><i class="l" style="width:${ll / ws.length * 100}%"></i></div><span class="hint">${kk}/${ws.length} · ✍${sk}</span></div>` }).join('');
  $('#view').innerHTML = `${needsBackup() ? `<div class="warnbox my">⚠ Progress backup ${S.lastBackup ? backupAge() + ' ရက် မလုပ်ရသေး' : 'တစ်ခါမှ မလုပ်ရသေး'}ပါ — ဖုန်းပျောက်/browser data ဖျက်ရင် progress အကုန် ပျောက်ပါမယ်။ <button class="chip" data-tab="set">⚙ Backup လုပ်မယ်</button></div>` : ''}<div class="kpis"><div class="kpi"><b>${k}</b><span class="hint">Known / ${tot}</span></div><div class="kpi"><b>${l}</b><span class="hint">Learning</span></div><div class="kpi"><b>${dueIds().length}</b><span class="hint">ဒီနေ့ due</span></div><div class="kpi"><b>${wk}</b><span class="hint">Weak</span></div><div class="kpi"><b>${streak}</b><span class="hint">ရက်ဆက် streak</span></div><div class="kpi"><b>${st}</b><span class="hint">★ Starred</span></div></div>
  <h3 class="sect">✍ Schreiben</h3>
  <div class="kpis"><div class="kpi"><b>${ss}</b><span class="hint">ရေးတတ်ပြီ (Box 3+) / ${tot}</span></div><div class="kpi"><b>${sdue}</b><span class="hint">ဒီနေ့ ပြန်ရေးရန်</span></div><div class="kpi"><b>${sw}</b><span class="hint">မှားဖူး · မခိုင်သေး</span></div><div class="kpi"><b>${aw}</b><span class="hint">Artikel weak</span></div></div>
  ${errs.length ? `<h3 style="margin:8px 0 6px">ကိုယ့်အမှား ပုံစံ <span class="hint">(spelling mistake types — အများဆုံးကို အရင်ပြင်)</span></h3><div class="ferr">${errs.map(([t, n]) => `<div class="frow"><span>${ERRN[t] || t}</span><div class="sbar"><i class="d" style="width:${n / emx * 100}%"></i></div><span class="hint">${n}</span></div>`).join('')}</div>` : '<p class="hint">Schreiben drills လုပ်ရင် ကိုယ့်အမှားပုံစံ (article, Groß/klein, Umlaut, ie/ei, Doppelkonsonant) ဒီမှာ ပေါ်လာပါမယ်။</p>'}
  <h3 style="margin:8px 0">လွန်ခဲ့သော ၁၄ ရက် reviews</h3><div class="days">${days.map(d => `<div style="height:${d[1] / mx * 100}%" title="${d[0]}: ${d[1]}"></div>`).join('')}</div><div class="dl">${days.map((d, i) => `<span>${i % 2 ? '' : d[0].slice(8)}</span>`).join('')}</div>
  <h3 style="margin:18px 0 6px">Chapter အလိုက် <span class="hint">(<span class="das-t">■</span> known · <span class="der-t">■</span> learning · ✍ = ရေးတတ်ပြီ)</span></h3>${rows}
  <div class="rate" style="margin-top:16px"><button class="a" data-quick="spweak">✍ မှားဖူးတာ ပြန်ရေး (${sw})</button><button class="g" data-quick="weak">Weak words (${wk})</button><button class="e" data-quick="due">Due cards (${dueIds().length})</button></div>`;
}

/* ---------- settings ---------- */
function renderSet() {
  TTS.load();
  $('#view').innerHTML = `<div class="set">
   <div class="field"><b>Voice · အသံ</b><select id="sVoice">${TTS.list.length ? TTS.list.map(v => `<option value="${esc(v.name)}" ${TTS.v && v.name === TTS.v.name ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('') : '<option>Default (de-DE)</option>'}</select>
     <span class="hint my">German voice မရှိရင် — iPhone: Settings → Accessibility → Spoken Content → Voices → German (Anna)။ Android: Google TTS → German ထည့်ပါ။</span></div>
   <div class="field"><b>Speech rate · အမြန်နှုန်း: <span id="rv">${(+S.rate).toFixed(2)}</span></b><input id="sRate" type="range" min="0.5" max="1.2" step="0.05" value="${S.rate}"><button class="chip" data-say="Guten Tag! Ich lerne Deutsch." style="justify-self:start">🔊 Test</button></div>
   <div class="field"><b>Theme · အရောင်</b><span class="seg" role="group" aria-label="Theme">${[['system', 'Auto'], ['light', '☀ Light'], ['dark', '☾ Dark']].map(([v, n]) => `<button data-theme="${v}" aria-pressed="${S.theme === v}">${n}</button>`).join('')}</span></div>
   <div class="field"><b>✍ Schreiben</b>${toggles()}<span class="hint my">Goethe A1 Schreiben အတွက် strict ကို ဖွင့်ထားဖို့ အကြံပြုပါတယ် — ae/oe/ue, စာလုံးသေး Nomen တွေကို အမှားလို့ စစ်ပါတယ်။</span></div>
   <div class="field"><b>Karten · New words / ရက်</b><select id="sNew">${[10, 15, 20, 30, 50, 0].map(n => `<option value="${n}" ${+S.newPerDay === n ? 'selected' : ''}>${n || 'Limit မထား'}</option>`).join('')}</select><span class="hint my">တစ်နေ့ စကားလုံးအသစ် ဘယ်နှလုံး ထည့်မလဲ။ များလွန်းရင် နောက်ရက်တွေမှာ due ကတ် ပုံလာပါမယ်။ A1 အတွက် ၁၅–၂၀ လောက် အကြံပြုပါတယ်။</span></div>
   <div class="field"><label><input type="checkbox" id="sAuto" ${S.auto ? 'checked' : ''}> Auto-play — ကတ်/detail ဖွင့်တာနဲ့ အသံထွက်</label><label><input type="checkbox" id="sIpa" ${S.ipa ? 'checked' : ''}> IPA ပြမယ်</label></div>
   <div class="field"><b>Backup · Progress သိမ်းရန်</b><span class="hint my">Progress က ဒီ browser ထဲမှာပဲ ရှိပါတယ်။ ဖုန်းပြောင်းရင် (ဒါမှမဟုတ် artifact ↔ GitHub Pages) backup ကူးပါ။ iPhone Safari က app ကို ကြာကြာ မဖွင့်ရင် data ဖျက်တတ်လို့ Home Screen ထဲ ထည့်ပြီး သုံးပါ။</span>
     <span class="hint">နောက်ဆုံး backup: <b>${S.lastBackup ? new Date(S.lastBackup).toLocaleDateString() : 'မလုပ်ရသေး'}</b>${storageNote ? ' · ' + storageNote : ''}</span>
     <span style="display:flex;gap:6px;flex-wrap:wrap"><button class="chip" id="bCopy">📋 Copy backup</button><button class="chip" id="bDown">⬇ Download</button><label class="chip" style="display:inline-grid;place-items:center">📂 File ဖွင့်<input type="file" id="bFile" accept=".json,application/json" hidden></label></span>
     <textarea id="bText" placeholder="Backup JSON ကို ဒီမှာ paste လုပ်ပြီး Restore နှိပ်ပါ"></textarea><button class="chip" id="bLoad" style="justify-self:start">♻ Restore</button></div>
   <div class="field"><b>Reset</b><span class="hint">Progress, stars, notes အားလုံး ဖျက်မယ်။ ပြန်ယူလို့ မရပါ။</span><button class="chip" id="bReset" style="justify-self:start;color:var(--die)">${ui.resetArm ? 'သေချာလား? ထပ်နှိပ်ပါ' : 'Reset all progress'}</button></div>
   <div class="hint">Miteinander A1.1 + A1.2 (L1–16) Lernwortschatz + Ergänzung · ${W.length} words · Data/IPA/frequency: wordfreq, espeak-ng · Source: <a href="https://github.com/robinmarks45-eng/miteinander-a1">GitHub</a></div></div>`;
}
function backedUp() { S.lastBackup = Date.now(); save(); if (U.tab === 'set') renderSet() }
const backupAge = () => S.lastBackup ? Math.floor((Date.now() - S.lastBackup) / DAY) : Infinity;
const needsBackup = () => Object.keys(P).length >= 30 && backupAge() >= 14;
let storageNote = '';
const backup = () => JSON.stringify({ app: 'miteinander-a1', v: 3, date: new Date().toISOString(), P, LOG, ERR, NEWD, S });
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
function restore(txt) {
  try {
    const d = JSON.parse(txt); if (!isObj(d) || !isObj(d.P)) throw 0;
    P = d.P; LOG = isObj(d.LOG) ? d.LOG : {}; ERR = isObj(d.ERR) ? d.ERR : {}; NEWD = isObj(d.NEWD) ? d.NEWD : {}; if (isObj(d.S)) Object.assign(S, d.S);
    ui.fcBuilt = false; save(); applyS(); toast('Restore ပြီးပါပြီ ✓'); render();
  } catch (e) { toast('Backup ဖိုင် မမှန်ပါ') }
}

/* ---------- shell ---------- */
function applyS() { const r = document.documentElement; r.style.setProperty('--fs', S.font + 'px'); if (S.theme === 'system') r.removeAttribute('data-theme'); else r.dataset.theme = S.theme; TTS.load() }
function renderDue() { const n = dueIds().length, m = W.filter(w => spDue(w.id)).length; $('#due').innerHTML = `${n ? '↺ ' + n : '✓ 0'} <span class="pl">Karten</span> · ${m ? '✍ ' + m : '✍ 0'}`; $('#due').title = `${n} cards due · ${m} spelling due — နှိပ်ပြီး Üben သွားမယ်` }
function render() {
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === U.tab));
  document.querySelectorAll('#rail button').forEach(b => b.setAttribute('aria-pressed', b.dataset.ch == U.ch));
  $('#filters').hidden = U.tab === 'prog' || U.tab === 'set' || (U.tab === 'drill' && ui.drill);
  $('#art').hidden = $('#pos').value !== 'n';
  $('#cht').textContent = U.ch === 'all' ? 'Alle Kapitel · အခန်းအားလုံး' : CH[U.ch];
  ({ list: renderList, fc: renderFC, drill: renderDrill, prog: renderProg, set: renderSet })[U.tab]();
  renderDue();
}
function reset() { ui.limit = 60; ui.fcQueue = []; ui.fcBuilt = false; ui.undo = null; render() }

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
  if (t.id === 'morenew') { ui.extraNew = (ui.extraNew || 0) + 10; buildQueue(); renderFC(); return }
  if (t.id === 'reset') { const a = filtered().map(w => w.id); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } ui.fcQueue = a; ui.fcIdx = 0; ui.fcFlip = false; renderFC(); return }
  if (d.drill) { if (startDrill(d.drill, +d.n)) render(); return }
  if (t.id === 'dhome') { ui.drill = null; popNav('drill'); render(); return }
  if (t.id === 'dnext') { nextQ(); return }
  if (t.id === 'skip') { revealSpell(); return }
  if (t.id === 'hint') { const D = ui.drill; D.hint = Math.min(3, D.hint + 1); renderSpell(); if (D.hint === 3) TTS.say(spellTarget(BYID[D.items[D.i]], D.mode).say, true); return }
  if (t.id === 'override') { overrideSpell(); return }
  if (t.id === 'dskipnext') { nextQ(); return }
  if (t.id === 'dwrong') { const D = ui.drill; startDrill(D.mode, D.wrong.length, D.wrong.slice()); return }
  if (d.spellone) { const id = +d.spellone; ui.di = -1; $('#sheet').innerHTML = ''; document.body.style.overflow = ''; try { if (history.state?.mwa === 'sheet') history.replaceState({ mwa: 'drill' }, '') } catch (er) {} U.tab = 'drill'; save(); render(); startDrill('sm', 1, [id]); render(); return }
  if (d.theme) { S.theme = d.theme; save(); applyS(); renderSet(); return }
  if (d.ch2) { const i = $('#ain'); if (i) { const s = i.selectionStart ?? i.value.length; i.value = i.value.slice(0, s) + d.ch2 + i.value.slice(i.selectionEnd ?? s); i.focus(); i.setSelectionRange(s + 1, s + 1) } return }
  if (d.opt) { const w = BYID[ui.drill.items[ui.drill.i]]; answer(+d.opt === w.id, { pick: +d.opt }); TTS.say(w.de); return }
  if (d.art) { const w = BYID[ui.drill.items[ui.drill.i]]; answer(d.art === w.g, { pick: d.art }); return }
  if (d.wopen !== undefined) { openDetail(+d.wopen, ui.drill.wrong.slice()); return }
  if (d.gotoch !== undefined) { U.ch = d.gotoch; U.tab = 'list'; save(); reset(); return }
  if (d.quick) { const q = d.quick; $('#st').value = q === 'due' ? '' : q; U.ch = 'all'; U.tab = q === 'due' ? 'fc' : 'drill'; save(); reset(); if (q !== 'due') { startDrill('sm', 20); render() } return }
  if (t.id === 'bCopy') { navigator.clipboard?.writeText(backup()).then(() => backedUp() || toast('Backup copy ပြီးပါပြီ — Notes/Files ထဲ paste လုပ်ထားပါ'), () => { $('#bText').value = backup(); toast('Copy မရလို့ အောက်က box ထဲ ထည့်ပေးထားပါတယ်') }); return }
  if (t.id === 'bDown') { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([backup()], { type: 'application/json' })); a.download = 'miteinander-a1-backup-' + today() + '.json'; a.click(); backedUp() } catch (er) {} $('#bText').value = backup(); return }
  if (t.id === 'bLoad') { restore($('#bText').value); return }
  if (t.id === 'bReset') { if (!ui.resetArm) { ui.resetArm = 1; renderSet(); setTimeout(() => { ui.resetArm = 0 }, 4000); return } P = {}; LOG = {}; ERR = {}; NEWD = {}; ui.fcBuilt = false; ui.resetArm = 0; save(); toast('Reset ပြီးပါပြီ'); render(); return }
});
document.addEventListener('click', e => { const c = e.target.closest('#card'); if (c && U.tab === 'fc' && !e.target.closest('button')) { ui.fcFlip = !ui.fcFlip; c.classList.toggle('f') } });
document.addEventListener('submit', e => { if (e.target.id === 'aform') { e.preventDefault(); const v = $('#ain').value; if (v.trim()) checkSpell(v) } });
document.addEventListener('change', e => {
  const id = e.target.id;
  if (['sort', 'pos', 'art', 'src', 'st'].includes(id)) { if (id === 'pos') $('#art').value = ''; ui.drill = null; reset(); return }
  if (id === 'sVoice') { S.voice = e.target.value; save(); TTS.load(); TTS.say('Hallo! Ich bin ' + S.voice.split(' ')[0]) }
  if (id === 'sAuto') { S.auto = e.target.checked; save() }
  if (id === 'sNew') { S.newPerDay = +e.target.value; ui.fcBuilt = false; save() }
  if (id === 'sIpa') { S.ipa = e.target.checked; save() }
  if (id === 'sRate') { S.rate = +e.target.value; save() }
  const tg = { oCase: 'strictCase', oUml: 'strictUml', oArt: 'askArt', oRetry: 'retry' }[id]; if (tg) { S[tg] = e.target.checked; save(); document.querySelectorAll('#' + id).forEach(x => x.checked = S[tg]); if (U.tab === 'drill' && !ui.drill) renderDrillHome() }
  if (id === 'bFile') { const f = e.target.files[0]; if (f) f.text().then(restore) }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { ui.drill = null; reset() } if (e.target.id === 'sRate') $('#rv').textContent = (+e.target.value).toFixed(2) });
document.addEventListener('keydown', e => {
  if (ui.di >= 0) { if (e.target.matches('textarea')) return; if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'Escape') closeDetail(); else if (e.key.toLowerCase() === 'p') TTS.say(BYID[ui.ctx[ui.di]].de); return }
  if (U.tab === 'drill' && ui.drill && isSpell(ui.drill.mode) && e.ctrlKey && e.code === 'Space') { e.preventDefault(); const D = ui.drill; TTS.say(spellTarget(BYID[D.items[D.i]], D.mode).say); return }
  if (U.tab === 'drill' && ui.drill && isSpell(ui.drill.mode) && e.ctrlKey && e.key.toLowerCase() === 'h' && !ui.drill.ans) { e.preventDefault(); $('#hint')?.click(); return }
  if (e.target.matches('input,select,textarea')) return;
  if (U.tab === 'fc') { if (e.key === ' ') { e.preventDefault(); ui.fcFlip = !ui.fcFlip; $('#card')?.classList.toggle('f') } else if (['1', '2', '3'].includes(e.key)) rate(+e.key - 1); else if (e.key.toLowerCase() === 'p') { const w = BYID[ui.fcQueue[ui.fcIdx]]; if (w) TTS.say(w.de) } }
  if (U.tab === 'drill' && ui.drill?.ans && !$('#ain') && e.key === 'Enter') { e.preventDefault(); nextQ(); return }
  if (U.tab === 'drill' && ui.drill && !ui.drill.ans) { const D = ui.drill, k = e.key;
    if (D.mode === 'art' && ['1', '2', '3'].includes(k)) $(`[data-art="${['der', 'die', 'das'][+k - 1]}"]`)?.click();
    if (D.mode === 'listen' && ['1', '2', '3', '4'].includes(k)) document.querySelectorAll('[data-opt]')[+k - 1]?.click() }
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
  if (needsBackup() && load('mwa1-bkrem', '') !== today()) { store('mwa1-bkrem', today()); setTimeout(() => toast('⚠ Progress backup မလုပ်ရသေးပါ — Settings → Backup'), 1200) }
}).catch(() => { $('#sub').textContent = 'words.json ဖွင့်လို့ မရပါ — internet စစ်ပြီး reload လုပ်ပါ။' });
// ask the browser not to evict localStorage (Safari/Chrome may clear data of sites not opened for a while)
try { navigator.storage?.persisted?.().then(p => p || (Object.keys(P).length ? navigator.storage.persist() : p)).then(p => { storageNote = p ? 'storage: persistent ✓' : '' }) } catch (e) {}
if ('serviceWorker' in navigator && location.protocol === 'https:' && /github\.io$/.test(location.hostname)) { navigator.serviceWorker.register('sw.js').catch(() => {}) }
}
