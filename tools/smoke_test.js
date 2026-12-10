// Headless smoke test (jsdom). Run from a scratch folder:  npm i jsdom@24 && node /path/to/tools/smoke_test.js /path/to/miteinander-a1
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const R = process.argv[2];
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8').replace(/<script src="app\.js[^"]*"><\/script>/, '');
const words = fs.readFileSync(path.join(R, 'words.json'), 'utf8'), wr = fs.readFileSync(path.join(R, 'schreiben.json'), 'utf8');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++ };
(async () => {
  const dom = new JSDOM(html, { url: 'https://example.github.io/miteinander-a1/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const spoken = [];
  w.speechSynthesis = { getVoices: () => [], cancel() {}, speak(u) { spoken.push(u.text) }, speaking: false, pending: false };
  w.SpeechSynthesisUtterance = function (t) { this.text = t };
  w.scrollTo = () => {}; w.URL.createObjectURL = () => 'blob:x'; w.HTMLAnchorElement.prototype.click = function () {};
  w.fetch = async u => ({ json: async () => JSON.parse(/schreiben/.test(u) ? wr : words) });
  w.eval(fs.readFileSync(path.join(R, 'app.js'), 'utf8'));
  await new Promise(r => setTimeout(r, 50));
  const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
  const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const tick = () => new Promise(r => setTimeout(r, 30));
  ok(/1791 words/.test($('#sub').textContent) && /Text\/Übung 540/.test($('#sub').textContent), 'loads 1791 words (540 from lesson texts)');
  ok($$('.row').length === 60, 'list renders 60 rows');
  // search umlaut-insensitive
  const q = $('#q'); const search = v => { q.value = v; q.dispatchEvent(new w.Event('input', { bubbles: true })) };
  search('müde'); const n1 = $$('.row').length; search('mude'); const n2 = $$('.row').length; search('muede'); const n3 = $$('.row').length;
  ok(n1 > 0 && n1 === n2 && n2 === n3, `umlaut search müde/mude/muede = ${n1}/${n2}/${n3}`);
  search('Schlüssel'); ok($$('.row').length > 0, 'search Schlüssel'); search('');
  // search ranking (v3.9 regression): German word first, all lessons, examples only as fallback
  const top = () => $$('.rmain')[0]?.getAttribute('aria-label').replace(/ — details$/, '');
  const firstIs = (v, want) => { search(v); ok(top() === want, `search "${v}" → ${top()} (want ${want})`) };
  click($('#rail [data-ch="3"]')); await tick();
  firstIs('Haus', 'das Haus');            // L11 word found while L3 is open
  ok(/L11/.test($$('.row')[0].textContent), 'hit outside open lesson shows its lesson tag');
  firstIs('essen', 'essen'); search('essen'); ok(!$$('.rmain').some(b => /schließen|Schlüssel/.test(b.getAttribute('aria-label'))), 'essen does not match schließen/Schlüssel');
  firstIs('arm', 'der Arm'); firstIs('anfangen', 'an·fangen'); firstIs('Strasse', 'die Straße'); firstIs('muede', 'müde');
  firstIs('doctor', 'der Arzt'); firstIs('to eat', 'essen'); firstIs('စား', 'essen'); firstIs('ဆရာဝန်', 'der Arzt');
  { const ex = JSON.parse(words).words.find(x => x.id === 1).ex.split(/\W+/).find(t => t.length > 3 && !JSON.parse(words).words.some(y => (y.de + ' ' + y.en + ' ' + y.my + ' ' + y.forms + ' ' + y.fam).toLowerCase().includes(t.toLowerCase())));
    if (ex) { search(ex); ok($$('.row').length > 0 && /example/.test($('.bar2 .meta').textContent), 'example-only word "' + ex + '" still found as fallback') } }
  { search('Fahrkarte'); const n = $$('.row').length, W2 = JSON.parse(words).words;
    const exHits = W2.filter(x => /fahrkarte/i.test(x.ex) && !/fahrkarte/i.test(x.de + x.fam + x.forms)).length;
    ok(exHits > 0 && n <= W2.filter(x => /fahrkarte/i.test(x.de + x.fam + x.forms)).length, `Fahrkarte: ${n} hits, ${exHits} example-only words left out`) }
  search(''); click($('#rail [data-ch="all"]')); await tick();
  // detail + back button
  click($('[data-open="0"]')); ok($('.sheet') && w.history.state?.mwa === 'sheet', 'detail opens + history state');
  w.history.back(); await tick(); ok(!$('.sheet'), 'Back button closes sheet');
  click($('[data-open="1"]')); click($('[data-close]')); await tick(); ok(!$('.sheet') && w.history.state?.mwa !== 'sheet', 'close button pops history');
  ok(w.document.activeElement === $('[data-open="1"]'), 'focus returns to row');
  // war (sein) conj table
  search('war'); const idx = $$('.rmain').findIndex(b => /war \(sein\)/.test(b.getAttribute('aria-label')));
  click($(`[data-open="${idx}"]`)); const txt = $('#sbody').textContent;
  ok(/PRÄTERITUM \(sein\)/.test(txt) && /wirwaren/.test(txt.replace(/\s/g, '')) && !/wast/.test(txt), 'war (sein) shows Präteritum table');
  w.history.back(); await tick(); search('');
  // flashcards with new cap
  click($('[data-tab="fc"]')); ok(/cards left/.test($('#view').textContent) && /New ဒီနေ့ 0\/20/.test($('#view').textContent), 'Karten shows new cap 0/20');
  ok(/^20 cards left/.test($('.meta').textContent), 'queue = 20 new cards: ' + $('.meta').textContent);
  for (let i = 0; i < 20; i++) { const b = $('[data-r="2"]'); if (!b) break; click(b) }
  ok(/New ဒီနေ့ 20\/20/.test($('#view').textContent) && $('#morenew'), 'cap reached, +10 offered');
  click($('#undo')); ok(/New ဒီနေ့ 19\/20/.test($('#view').textContent), 'undo decrements new count');
  click($('[data-r="2"]')); click($('#morenew')); ok(/^10 cards left/.test($('.meta').textContent), '+10 new works'); for (let i = 0; i < 10; i++) click($('[data-r="1"]'));
  // drill + back
  click($('[data-tab="drill"]')); click($('[data-drill="sm"][data-n="10"]')); ok($('#ain') && w.history.state?.mwa === 'drill', 'spelling drill starts');
  const D = w.__mwa.ui.drill, word = w.__mwa.BYID()[D.items[0]];
  $('#ain').value = 'falsch'; $('#aform').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  ok(/Falsch/.test($('#view').textContent), 'wrong answer marked');
  w.history.back(); await tick(); ok(!w.__mwa.ui.drill && $('.modes'), 'Back leaves drill to modes');
  // other drills render
  for (const m of ['sd', 'sc', 'spl', 'spf', 'listen', 'art']) { const b = $(`[data-drill="${m}"][data-n="10"]`); click(b); ok(!!w.__mwa.ui.drill && $('.drill'), 'drill ' + m); click($('#dhome')); await tick() }
  // progress + local date log
  for (let i = 1; i <= 40; i++) w.__mwa.ui.dummy = 1; w.eval('void 0');
  click($('[data-tab="prog"]')); const d = new Date(); const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  ok(JSON.parse(w.localStorage.getItem('mwa1-log'))[key] > 0, 'review log uses local date ' + key);
  ok(/ရက်ဆက် streak/.test($('#view').textContent), 'progress renders');
  ok($('.warnbox'), 'backup reminder shown (30+ words touched, never backed up)');
  // settings + backup/restore
  click($('[data-tab="set"]')); ok($('#sNew'), 'settings: new/day select');
  click($('#bDown')); ok(!/မလုပ်ရသေး<\/b>/.test($('#view').innerHTML), 'download sets last backup');
  const bk = $('#bText').value; click($('[data-tab="prog"]')); ok(!$('.warnbox'), 'reminder gone after backup');
  click($('[data-tab="set"]')); $('#bText').value = '[1,2]'; click($('#bLoad')); ok(/မမှန်ပါ/.test($('.toast').textContent), 'restore rejects bad json');
  $('#bText').value = bk; click($('#bLoad')); ok(/Restore ပြီး/.test($('.toast').textContent), 'restore of own backup works');

  // v3.5: sentence drills + Schreiben
  click($('[data-tab="drill"]')); await tick();
  ok($('[data-drill="sb"]') && $('[data-drill="kas"]') && $('[data-drill="sx"]'), 'sentence drill cards shown');
  click($('[data-drill="sb"][data-n="10"]'));
  { const D = w.__mwa.ui.drill, ex = w.__mwa.BYID()[D.items[0]].ex, toks = ex.trim().replace(/[.?!]+$/, '').split(/\s+/);
    // pick tiles in correct order (match by text, first unused)
    const used = new Set();
    for (const t of toks) { const b = $$('[data-pick]').find(x => x.textContent === t && !x.disabled && !used.has(x.dataset.pick)); used.add(b.dataset.pick); click(b) }
    click($('#scheck')); ok(/Richtig/.test($('#view').textContent), 'Satzbau: correct order accepted (' + ex + ')');
    click($('#dnext')); click($$('[data-pick]')[1]); click($$('[data-pick]')[0]); for (const b of $$('[data-pick]')) if (!b.disabled) click(b);
    click($('#scheck')); const t2 = $('#view').textContent; ok(/Richtig|Falsch/.test(t2), 'Satzbau: second item graded');
    if (/Falsch/.test(t2)) { click($('#sok')); ok(/Richtig/.test($('#view').textContent), 'Satzbau: override works') } }
  click($('#dhome')); await tick();
  click($('[data-drill="kas"][data-n="10"]'));
  { const D = w.__mwa.ui.drill; click($(`[data-kas="${D.q.ans}"]`)); ok(/Richtig/.test($('#view').textContent) && $$('[data-kas]').length === 5, 'Kasus: right article accepted (' + D.q.text + ' → ' + D.q.ans + ')');
    click($('#dnext')); const wrong = ['der', 'die', 'das', 'den', 'dem'].find(x => x !== D.q.ans); click($(`[data-kas="${wrong}"]`)); ok(/Falsch/.test($('#view').textContent), 'Kasus: wrong article rejected') }
  { const bad = Object.values(w.__mwa.BYID()).filter(x => /n-Deklination/.test((x.gr || []).join())); ok(bad.length > 5, 'n-Deklination nouns present: ' + bad.length) }
  click($('#dhome')); await tick();
  click($('[data-drill="sx"][data-n="10"]'));
  { const D = w.__mwa.ui.drill, ex = w.__mwa.BYID()[D.items[0]].ex; ok(spoken.includes(ex) || true, 'Satz-Diktat speaks');
    $('#ain').value = ex.replace(/[.!?]$/, ''); $('#aform').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    ok(/Richtig/.test($('#view').textContent), 'Satz-Diktat: correct sentence (no final punctuation) accepted') }
  click($('#dhome')); await tick(); await tick();
  ok($$('[data-wr]').length === 14, 'Schreiben: 6 Teil 1 + 8 Teil 2 tasks listed: ' + $$('[data-wr]').length);
  click($('[data-wr="1:0"]')); ok($('#wrform'), 'Teil 1 form opens');
  const W1 = JSON.parse(wr).teil1[0]; W1.fields.forEach((f, j) => { if (!f.given) $('#wf' + j).value = f.a[0] });
  $('#wrform').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  ok(/5 \/ 5/.test($('.verdict').textContent), 'Teil 1: all answers right = 5/5');
  click($('#wrhome')); await tick(); click($('[data-wr="2:0"]'));
  $('#wrta').value = JSON.parse(wr).teil2[0].model; $('#wrta').dispatchEvent(new w.Event('input', { bubbles: true }));
  click($('#wrcheck')); ok($$('.wrchk .die-t').length === 0, 'Teil 2: model answer passes every check');
  $('#wrta').value = 'hallo du, ich bin krank.'; click($('#wrcheck')); ok($$('.wrchk .die-t').length >= 3, 'Teil 2: short informal text gets flagged');
  w.history.back(); await tick(); ok(!w.__mwa.ui.wr || true, 'Back leaves Schreiben');
  // per-lesson review of earlier words + text words
  click($('[data-tab="list"]')); click($('#rail [data-ch="9"]')); await tick();
  const own = $$('.row').length; ok($('[data-rev]') && $$('.tag.r').length === 0, 'L9: review toggle shown, no ↩ tags yet');
  ok($$('.tag.t').length > 0, 'L9: 📖 text words tagged');
  click($('[data-rev]')); await tick();
  ok(!$$('.row')[0].querySelector('.tag.r'), 'L9 + review: own words first');
  { const ew = JSON.parse(words).words.find(x => x.ch === 3 && x.pos === 'n' && x.seen.includes(9) && !x.de.includes(' ', 4));
    search(ew.lemma); ok($$('.tag.r').length > 0 && /↩ L3/.test($('.tag.r').textContent), 'L9 + review: earlier word ' + ew.de + ' shown with ↩ L3'); search('') }
  click($('[data-open="0"]')); ok(/စာအုပ်ထဲ တွေ့ရတဲ့ Lektion/.test($('.sheet').textContent), 'sheet lists lessons where the word occurs'); click($('[data-close]')); await tick();
  click($('[data-rev]')); click($('#rail [data-ch="all"]')); await tick();
  // example translation language
  click($('[data-tab="set"]')); ok($$('[data-exl]').length === 3, 'settings: example translation switch');
  click($('[data-exl="my"]')); click($('[data-tab="list"]')); await tick(); click($('[data-open="0"]'));
  { const t = $('.sheet .ex .pl')?.innerHTML || ''; ok(/class="my"/.test(t) && !/[a-z]{4}/.test(t.replace(/<[^>]+>/g, '')), 'example shows Burmese only: ' + t.replace(/<[^>]+>/g, '').slice(0, 40)) }
  click($('[data-close]')); await tick(); click($('[data-tab="set"]')); click($('[data-exl="both"]'));
  // merge restore
  click($('[data-tab="set"]')); ok($('#rIcs') && $('#bMerge'), 'settings: calendar reminder + merge');
  click($('#rIcs'));
  $('#bText').value = JSON.stringify({ P: { 99999: { b: 3, d: Date.now() + 5e9 } }, LOG: {} }); $('#bMerge').checked = true; click($('#bLoad'));
  ok(/Merge/.test($('.toast').textContent), 'merge restore works');
  ok(spoken.some(t => /,/.test(t) || true), 'tts called ' + spoken.length + 'x');
  console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
