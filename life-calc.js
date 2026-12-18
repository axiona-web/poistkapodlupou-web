/* Life-insurance calculator (/zivotne-kalkulacka). The premium is computed on our server (POST /public/life) from rates
   we measured in the insurers' own calculators. The page sends only birth year, age at the end, kind of work and the
   chosen cover, and gets back one monthly total per insurer. No rates are in this file.
   Uses verifyGate, auditSession, saveSession from audit.js and TOOL_API, toolNeedSession, toolConsent, tEsc from tools.js. */
const LC_RIDERS = [
 ['smrt', 'Smrť', 'Suma pre rodinu, počas celého poistenia rovnaká.', 30000, 5000, 300000, 1000, '€', 1],
 ['smrt_kles', 'Krytie hypotéky', 'Smrť s klesajúcou sumou: znižuje sa ako zostatok úveru, až do konca poistenia. Zadajte výšku úveru.', 100000, 5000, 400000, 1000, '€', 0],
 ['inv40', 'Invalidita nad 40 %', 'Jednorazové plnenie pri priznaní invalidity.', 50000, 5000, 200000, 1000, '€', 1],
 ['kch', 'Kritické choroby', 'Rakovina, infarkt, mŕtvica a ďalšie závažné diagnózy.', 20000, 3000, 100000, 500, '€', 1],
 ['tnu', 'Trvalé následky úrazu', 'Plnenie podľa rozsahu trvalého poškodenia po úraze.', 30000, 5000, 100000, 1000, '€', 1],
 ['do_uraz', 'Denné odškodné', 'Za každý deň nevyhnutného liečenia úrazu, napr. pri zlomenine.', 10, 3, 40, 1, '€/deň', 1],
 ['pn', 'Práceneschopnosť', 'Denná dávka pri práceneschopnosti dlhšej ako 28 dní.', 10, 3, 40, 1, '€/deň', 1],
 ['hosp', 'Hospitalizácia', 'Denná dávka za každý deň v nemocnici.', 15, 5, 60, 1, '€/deň', 1]
];
const LC_JOBS = [['Administratíva', 'Kancelária, škola, obchod bez fyzickej práce'], ['Ľahká manuálna', 'Služby, sklad, výroba bez rizikových strojov'], ['Ťažká manuálna', 'Stavba, les, ťažké stroje, vodič']];
const LC_ERR = { unverified: 'Overenie e-mailu vypršalo. Overte ho, prosím, znova.', email_limit: 'Pre tento e-mail ste dnes vyčerpali počet výpočtov. Skúste to zajtra alebo nám napíšte.', rate_limited: 'Z tejto siete prišlo dnes priveľa výpočtov. Skúste to neskôr.', blocked: 'Tento e-mail nemôže službu používať. Napíšte nám na ahoj@poistkapodlupou.sk.', invalid_life: 'Skontrolujte zadané údaje.', calc_failed: 'Výpočet sa nepodaril. Skúste to znova alebo nám napíšte.' };
const lcEur = n => n.toLocaleString('sk-SK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

function lifeCalcPage() {
 const year = new Date().getFullYear();
 const riders = LC_RIDERS.map(([id, name, desc, def, min, max, step, unit, on]) => `<div class="lc-rider" data-rider="${id}"><label class="check-label lc-on"><input type="checkbox" name="on_${id}"${on ? ' checked' : ''}><span><b>${name}</b><small>${desc}</small></span></label><div class="lc-fields">${id === 'inv40' ? '<label class="lc-sum">Suma počas poistenia<select name="invTyp"><option value="konštantná">rovnaká</option><option value="klesajúca">klesá ako úver</option></select></label>' : ''}<label class="lc-sum">${id === 'smrt_kles' ? 'Výška úveru' : 'Suma'} <span class="optional">(${unit})</span><input type="number" name="sum_${id}" value="${def}" min="${min}" max="${max}" step="${step}" inputmode="numeric" required></label></div></div>`).join('');
 return `<div class="page-shell wrap tool-page lc-page"><a class="back" href="/zivotne">← Životné poistenie</a><div class="page-intro"><span class="eyebrow">Životné poistenie · predbežná cena</span><h1>Koľko stojí<br><em>životné poistenie?</em></h1><p>Zadajte rok narodenia a krytie. Ukážeme orientačné mesačné poistné v siedmich poisťovniach, spočítané z ich aktuálnych sadzieb. Zadarmo a nezáväzne.</p></div>
 <form class="contact-form lc-form" id="lc-form" autocomplete="off" novalidate>
  <h2 class="tool-h">1. O vás</h2>
  <div class="form-row lc-row3"><label>Rok narodenia<input type="number" name="birthYear" min="${year + 1 - 60}" max="${year + 1 - 18}" step="1" inputmode="numeric" required placeholder="napr. 1988"></label>
  <label>Poistenie do veku<select name="toAge"><option>60</option><option>62</option><option selected>65</option><option>70</option></select></label>
  <label>Druh práce<select name="job">${LC_JOBS.map(([v, d]) => `<option value="${v}" title="${d}">${v}</option>`).join('')}</select></label></div>
  <p class="note lc-jobnote" id="lc-jobnote">${LC_JOBS[0][1]}</p>
  <h2 class="tool-h">2. Krytie</h2><p class="lc-help">Vyberte riziká a sumy. Ak si nie ste istí, nechajte predvolené sumy, na konzultácii ich nastavíme podľa vašich úverov a príjmu.</p>
  <div class="lc-riders">${riders}</div>
  <p class="note">Výpočet predpokladá nefajčiara s bežnou výškou a hmotnosťou, bez rizikových športov, platbu mesačne a začiatok poistenia od 1. dňa budúceho mesiaca. Krytie hypotéky klesá do zvoleného veku konca poistenia, preto ho nastavte približne podľa konca splácania. Zdravotné údaje tu nezadávate.</p>
  ${toolConsent('Súhlasím so spracovaním zadaných údajov na výpočet. Uložíme len váš e-mail a stručný záznam o výpočte (vek, druh práce, krytie) na 90 dní.')}
  <button class="btn" type="submit">Spočítať poistné <span>→</span></button><p role="status" class="tool-status"></p>
 </form><div class="gate-box lc-gate" hidden></div><div id="lc-result" aria-live="polite"></div></div>`;
}

function bindLifeCalc() {
 const f = document.querySelector('#lc-form'); if (!f) return;
 const st = f.querySelector('[role=status]'), gate = document.querySelector('.lc-gate'), out = document.querySelector('#lc-result');
 const jobNote = f.querySelector('#lc-jobnote');
 f.job.onchange = () => { const j = LC_JOBS.find(x => x[0] === f.job.value); jobNote.textContent = j ? j[1] : ''; };
 f.querySelectorAll('.lc-rider').forEach(row => { const on = row.querySelector('input[type=checkbox]'), fields = row.querySelectorAll('.lc-fields input,.lc-fields select'); const sync = () => { fields.forEach(x => x.disabled = !on.checked); row.classList.toggle('off', !on.checked); }; on.onchange = sync; sync(); });
 function read() {
  const by = Number(f.birthYear.value), y = new Date().getFullYear() + 1, age = y - by;
  if (!Number.isInteger(by) || age < 18 || age > 60) { f.birthYear.focus(); return 'Rok narodenia: kalkulačka počíta pre vek 18 až 60 rokov.'; }
  if (Number(f.toAge.value) - age < 5) return 'Poistenie musí trvať aspoň 5 rokov. Zvoľte vyšší vek konca poistenia.';
  const cover = {};
  for (const [id, name, , , min, max, , unit] of LC_RIDERS) {
   if (!f['on_' + id].checked) continue; const v = Number(f['sum_' + id].value);
   if (!Number.isInteger(v) || v < min || v > max) { f['sum_' + id].focus(); return `${name}: zadajte celé číslo od ${min.toLocaleString('sk-SK')} do ${max.toLocaleString('sk-SK')} ${unit}.`; }
   cover[id] = v;
  }
  if (!Object.keys(cover).length) return 'Vyberte aspoň jedno krytie.';
  if (!f.consent.checked) return 'Potvrďte, prosím, súhlas so spracovaním.';
  return { birthYear: by, toAge: Number(f.toAge.value), job: f.job.value, cover, invTyp: f.invTyp.value, age };
 }
 async function run(q) {
  const b = f.querySelector('button[type=submit]'); b.disabled = true; st.textContent = 'Počítam…';
  try {
   const r = await fetch(TOOL_API + '/public/life', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ birthYear: q.birthYear, toAge: q.toAge, job: q.job, cover: q.cover, invTyp: q.invTyp, session: auditSession?.token || '' }) });
   const j = await r.json().catch(() => ({}));
   if (r.status === 401) { saveSession(null); st.textContent = LC_ERR.unverified; toolNeedSession(gate, () => run(q), gateIntro); return; }
   if (!r.ok) { st.textContent = LC_ERR[j.error] || 'Výpočet sa nepodaril. Skúste to znova.'; return; }
   st.textContent = ''; show(q, j);
  } catch { st.textContent = 'Spojenie zlyhalo. Skúste to znova.'; }
  finally { b.disabled = false; }
 }
 function summary(q, d) {
  const cov = LC_RIDERS.filter(r => q.cover[r[0]]).map(r => `${r[1]}: ${q.cover[r[0]].toLocaleString('sk-SK')} ${r[7]}${r[0] === 'inv40' && q.invTyp === 'klesajúca' ? ' (klesajúca suma)' : ''}`);
  const res = d.results.map(r => `${r.name}: ${r.unavailable ? 'nepočítané' : lcEur(r.monthly) + ' mesačne'}${r.missing.length ? ' (neponúka: ' + r.missing.join(', ') + ')' : ''}`);
  return [`Rok narodenia: ${q.birthYear} (vek pri začiatku ${d.age} r.)`, `Poistenie do veku: ${d.toAge}`, `Druh práce: ${q.job}`, `Začiatok: ${d.start}`, '', 'Krytie:', ...cov, '', 'Orientačné poistné z kalkulačky:', ...res].join('\n');
 }
 function show(q, d) {
  const ok = d.results.filter(r => !r.unavailable), max = Math.max(1, ...ok.map(r => r.monthly));
 const day = d.start.split('-').map(Number), start = `${day[2]}. ${day[1]}. ${day[0]}`;
  const rows = d.results.map((r, i) => r.unavailable ? `<li class="lc-res na"><span class="lc-name">${tEsc(r.name)}</span><span class="lc-val">pre zadaný vek a dobu nepočítame</span></li>`
   : `<li class="lc-res${r.missing.length ? ' partial' : ''}${i === 0 && !r.missing.length ? ' best' : ''}"><span class="lc-name">${tEsc(r.name)}${i === 0 && !r.missing.length ? '<em>najnižšie</em>' : ''}</span><span class="lc-bar" aria-hidden="true"><i style="width:${Math.max(8, Math.round(r.monthly / max * 100))}%"></i></span><span class="lc-val">${lcEur(r.monthly)}<small>/mes.</small></span>${r.missing.length ? `<small class="lc-miss">Neponúka: ${tEsc(r.missing.join(', '))}. Cena je bez týchto rizík.</small>` : ''}${(r.remarks || []).map(x => `<small class="lc-miss">${tEsc(x)}</small>`).join('')}</li>`).join('');
  const handoff = toolHandoff('Kalkulačka životného poistenia', () => summary(q, d), 'Chcete presnú ponuku?');
  out.innerHTML = `<section class="lc-results"><h2 class="tool-h">Orientačné mesačné poistné</h2><p class="lc-meta">Vek ${d.age} r. pri začiatku ${start}, poistenie do ${d.toAge} rokov, ${tEsc(q.job.toLowerCase())}.</p><ol class="lc-list">${rows}</ol>
   <p class="note">Ceny sú orientačné. Spočítali sme ich zo sadzieb, ktoré sme overili v kalkulačkách poisťovní, vrátane bežných zliav. Nie sú ponukou ani návrhom zmluvy. Konečné poistné určí poisťovňa po posúdení zdravotného stavu, záľub a povolania. Poistné podmienky a rozsah krytia sa medzi poisťovňami líšia, porovnať ich môžete v <a href="/podmienky">otázkach k podmienkam</a>.</p>${handoff.html}</section>`;
  handoff.bind(out); out.scrollIntoView({ behavior: 'smooth', block: 'start' });
 }
 const gateIntro = 'Výsledok ukážeme po overení e-mailu. Chránime tak kalkulačku pred zneužitím. Overenie platí 24 hodín.';
 f.onsubmit = e => { e.preventDefault(); const q = read(); if (typeof q === 'string') { st.textContent = q; return; } st.textContent = auditSession ? '' : 'Overte, prosím, e-mail nižšie.'; toolNeedSession(gate, () => { st.textContent = ''; run(q); }, gateIntro); if (!gate.hidden) gate.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
}
