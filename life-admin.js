/* Detailed life-insurance calculator for the admin (/zivotne-sprava). The tool with all rates is not part of the public
   web: after the admin key is entered it is downloaded from the Worker (GET /admin/life-tool) and shown in a frame.
   Client data typed into it stay only in this browser. Uses adminToken, adminRemember (pages.js) and REVIEWS_API. */
function lifeAdminPage() {
 return `<div class="page-shell wrap review-admin life-admin"><a class="back" href="/admin">← Správa webu</a><div class="page-intro"><span class="eyebrow">Len pre správcu</span><h1>Detailná kalkulačka<br><em>životného poistenia</em></h1><p>Výpočet so sadzbami, rozpisom rizík, zľavami a PDF ponukou pre klienta. Načíta sa až po prihlásení kľúčom správcu. Údaje klientov ostávajú len v tomto prehliadači.</p></div>
 <form id="la-login" class="contact-form admin-login"><label>Kľúč správcu<input name="token" type="password" required minlength="32" autocomplete="current-password"></label><button class="btn" type="submit">Prihlásiť <span>→</span></button><p id="la-status" role="status"></p></form>
 <section id="la-panel" hidden><div class="la-bar"><b>Detailná kalkulačka životného poistenia</b><button class="btn secondary" type="button" id="la-full">Na celú obrazovku</button><button class="btn secondary" type="button" id="la-logout">Odhlásiť</button></div><iframe id="la-frame" title="Detailná kalkulačka životného poistenia"></iframe></section></div>`;
}
function bindLifeAdmin() {
 const login = document.querySelector('#la-login'); if (!login) return;
 const status = document.querySelector('#la-status'), panel = document.querySelector('#la-panel'), frame = document.querySelector('#la-frame'), intro = document.querySelector('.life-admin .page-intro');
 let url = '';
 const close = () => { frame.src = 'about:blank'; if (url) URL.revokeObjectURL(url); url = ''; };
 async function open(t) {
  status.textContent = 'Načítavam kalkulačku…';
  const r = await fetch(REVIEWS_API + '/admin/life-tool', { credentials: 'omit', cache: 'no-store', headers: { Authorization: 'Bearer ' + t } });
  if (r.status === 401) { adminRemember(''); login.hidden = false; status.textContent = 'Nesprávny kľúč.'; return; }
  if (!r.ok) { login.hidden = false; status.textContent = 'Služba nie je dostupná (' + r.status + ').'; return; }
  const html = await r.text();
  adminRemember(t); close();
  url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  frame.src = url; login.hidden = true; intro.hidden = true; panel.hidden = false; status.textContent = '';
 }
 login.onsubmit = e => { e.preventDefault(); if (!login.reportValidity()) return; const t = login.token.value.trim(); login.token.value = ''; open(t).catch(() => { login.hidden = false; status.textContent = 'Spojenie zlyhalo.'; }); };
 document.querySelector('#la-logout').onclick = () => { adminRemember(''); close(); panel.hidden = true; intro.hidden = false; login.hidden = false; status.textContent = 'Odhlásené.'; };
 document.querySelector('#la-full').onclick = () => { try { (frame.requestFullscreen || frame.webkitRequestFullscreen).call(frame); } catch {} };
 const t = adminToken(); if (t) { login.hidden = true; open(t).catch(() => { login.hidden = false; status.textContent = 'Spojenie zlyhalo.'; }); }
}
