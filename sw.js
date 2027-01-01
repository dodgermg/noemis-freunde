/* Lernwelt – Service Worker 12.1.0 */
const CACHE = 'lwf-lernwelt-12.1.0';
const DATEN = 'lernwelt-daten-30c89ffcbc.bin', DATEN_N = 1969336;   // v10.90: Bilder und Töne. Der Name enthält die Prüfsumme und passt nur zu dieser index.html
const FILES = [DATEN, 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const INDEX_H = '08ed0813a4b6cd3c236173e8';   // v11.20: Prüfsumme der ausgelieferten index.html (setzt build.py beim Packen ein)







const HOL_K = 'lwf-neu', HOL_ST = 524288;
const holUrl = (marke, i) => '__neu/' + marke + '/' + i;
async function holSumme(b) { try { const h = await crypto.subtle.digest('SHA-256', b); return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 24); } catch (e) { return ''; } }

async function holTeil(f, a, b) {
  const r = await fetch(new Request(f + '?neu=1', { cache: 'no-store', headers: { Range: `bytes=${a}-${b}` } }));
  if (!r.ok) throw new Error('fehlt: ' + f + ' (' + r.status + ')');
  const x = await r.arrayBuffer(); if (r.status !== 206) return { a: x, n: x.byteLength, ganz: 1 };
  const m = /\/(\d+)\s*$/.exec(r.headers.get('Content-Range') || ''), n = m ? +m[1] : 0; if (!n || x.byteLength !== Math.min(b, n - 1) - a + 1) throw new Error('Stück passt nicht');
  return { a: x, n };
}
async function holStand(marke) { try { const c = await caches.open(HOL_K), i = await c.match(holUrl(marke, 'n')); if (!i) return null; const n = +(await i.text()), z = Math.ceil(n / HOL_ST), ks = (await c.keys()).map(q => new URL(q.url).pathname.split('/__neu/')[1] || '').filter(p => p.startsWith(marke + '/') && !p.endsWith('/n')); return { n, z, da: Math.min(ks.length, z) }; } catch (e) { return null; } }
async function holAlt(marke) { try { const c = await caches.open(HOL_K); for (const q of await c.keys()) if (!new URL(q.url).pathname.includes('/__neu/' + marke + '/')) await c.delete(q); } catch (e) { } }
async function holWeg(marke) { try { const c = await caches.open(HOL_K); for (const q of await c.keys()) if (new URL(q.url).pathname.includes('/__neu/' + marke + '/')) await c.delete(q); } catch (e) { } }

async function holDatei(f, marke, summe, melde, nurLaden) {
  const c = await caches.open(HOL_K), leg = (i, x) => c.put(holUrl(marke, i), new Response(x)), sag = melde || (() => { });
  let ganz = null, st = await holStand(marke);
  try {
    if (!st) { const t = await holTeil(f, 0, HOL_ST - 1); if (t.ganz) ganz = t.a; else { await leg('n', String(t.n)); await leg(0, t.a); st = { n: t.n, z: Math.ceil(t.n / HOL_ST), da: 1 }; } }
    if (!ganz) {
      const fehlt = []; for (let i = 0; i < st.z; i++) if (!await c.match(holUrl(marke, i))) fehlt.push(i);
      let da = st.z - fehlt.length; sag(da, st.z);
      const einer = async () => { while (fehlt.length) { const i = fehlt.shift(); let gut = false, fe = null; for (let v = 0; v < 4 && !gut; v++) { try { if (v) await new Promise(r => setTimeout(r, 500 * v)); const t = await holTeil(f, i * HOL_ST, Math.min(st.n, (i + 1) * HOL_ST) - 1); if (t.ganz || t.n !== st.n) throw new Error('Datei hat sich geändert'); await leg(i, t.a); gut = true; } catch (e) { fe = e; if (/geändert/.test(e.message)) break; } } if (!gut) throw fe; sag(++da, st.z); } };
      await Promise.all([einer(), einer(), einer()]); if (nurLaden) return null;
      const L = []; for (let i = 0; i < st.z; i++) L.push(await (await c.match(holUrl(marke, i))).blob()); ganz = await new Blob(L).arrayBuffer(); if (ganz.byteLength !== st.n) throw new Error('Größe passt nicht');
    }
  } catch (e) { if (/geändert|passt nicht/.test(e.message)) await holWeg(marke); if (nurLaden || /fehlt|fetch|Load|network/i.test(e.message)) throw e; ganz = null; }
  const gut = async x => !summe || ((s => !s || s === summe)(await holSumme(x)));
  if (!ganz || !await gut(ganz)) {
    await holWeg(marke); if (nurLaden) return null; const r = await fetch(new Request(f, { cache: 'reload' })); if (!r.ok) throw new Error('fehlt: ' + f + ' (' + r.status + ')'); ganz = await r.arrayBuffer(); if (!await gut(ganz)) throw new Error('index passt nicht');
  }
  return ganz;
}

/* Fortschritt an alle offenen Fenster melden */
const sagen = x => self.clients.matchAll({ includeUncontrolled: true, type: 'window' }).then(L => L.forEach(c => c.postMessage({ lwNeu: Object.assign({ v: '12.1.0' }, x) }))).catch(() => null);
const MARKE = '12.1.0-' + (INDEX_H || 'x').slice(0, 8);
/* Bilder und Töne: Liegt dieselbe Datei schon im Speicher der alten Version, wird sie übernommen */
const datenHolen = async () => { try { const alt = await caches.match(DATEN, { ignoreSearch: true }); if (alt) { const b = await alt.blob(); if (b.size === DATEN_N) return b; } } catch (e) { } const r = await fetch(new Request(DATEN, { cache: 'reload' })); if (!r.ok) throw new Error('fehlt: ' + DATEN); const b = await r.blob(); if (b.size !== DATEN_N) throw new Error('Daten unvollständig'); return b; };
// Immer frisch vom Server laden – manche Server (z. B. Home Assistant /local) lassen Dateien wochenlang zwischenspeichern
// v2.18: Update nur übernehmen, wenn ALLE Dateien vollständig da sind und index.html wirklich die Lernwelt ist
// v2.27: Im Reise-Modus keine Updates, solange eine Version im Speicher liegt (nichts kann unterwegs kaputtgehen).
//        index.html muss genau zu diesem Service Worker passen (gleiche Versionsnummer).
const reiseAn = () => caches.open('lwf-cfg').then(c => c.match('/__cfg')).then(r => r ? r.json() : {}).then(c => !!c.reise).catch(() => false);
const hatApp = () => caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('lwf-lernwelt-')).map(k => caches.open(k).then(c => c.match('index.html'))))).then(l => l.some(Boolean)).catch(() => false);
const html = t => new Response(t, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
self.addEventListener('install', e => {
  e.waitUntil(Promise.all([reiseAn(), hatApp()]).then(([rm, alt]) => {
    if (rm && alt) throw new Error('Reise-Modus: kein Update unterwegs');
    return holAlt(MARKE).then(() => Promise.all(FILES.map(f => {
      if (f === DATEN) return datenHolen().then(b => [f, new Response(b, { headers: { 'Content-Type': 'application/octet-stream' } })]);
      if (f !== 'index.html') return fetch(new Request(f, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error('fehlt: ' + f); return [f, r]; });
      // als frische Antwort speichern – Safari lehnt umgeleitete (redirected) Antworten beim Öffnen der App ab
      return holDatei(f, MARKE, INDEX_H, (da, z) => sagen({ da, z })).then(b => { const t = new TextDecoder().decode(b); if (t.indexOf('lernwelt-freunde-app') < 0 || t.lastIndexOf('</html>') < 0 || t.indexOf("APP_VERSION = '12.1.0'") < 0) throw new Error('index passt nicht'); return [f, html(t)]; });
    })));
  }).then(list => caches.open(CACHE).then(c => list.reduce((p, [f, r]) => p.then(() => c.put(f, r)), Promise.resolve()))).then(() => sagen({ fertig: 1 })).then(() => self.skipWaiting()).catch(e => sagen({ fehler: String(e && e.message || e).slice(0, 120) }).then(() => { throw e; })));
});
// Die vorige Version als Notfall-Kopie behalten („Vorige Version starten“ auf dem Hoppla-Bildschirm)
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => {
    const old = ks.filter(k => k.startsWith('lwf-lernwelt-') && k !== CACHE);
    const daten = (von, nach) => von.keys().then(L => { const D = L.filter(q => /lernwelt-daten-[0-9a-f]+\.bin$/.test(new URL(q.url).pathname)); return Promise.all(D.map(q => von.match(q).then(r => r && nach.put(q, r)))).then(() => nach.keys()).then(N => Promise.all(N.filter(q => q.url.endsWith('.bin') && !D.some(d => d.url === q.url)).map(q => nach.delete(q)))); }).catch(() => null);
    const keep = old.length ? caches.open(old[old.length - 1]).then(a => a.match('index.html').then(r => r ? r.text().then(t => t.indexOf('lernwelt-freunde-app') >= 0 ? caches.open('lwf-vorher').then(c => c.put('index.html', html(t)).then(() => daten(a, c))) : null) : null)).catch(() => null) : Promise.resolve();
    return keep.then(() => Promise.all(old.concat(HOL_K).map(k => caches.delete(k))));
  }).then(() => self.clients.claim()));
});
const clean = r => r && r.redirected ? r.text().then(html) : r;
const eigen = r => caches.open(CACHE).then(c => c.match(r, { ignoreSearch: true })).catch(() => null);
const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (/[?&]neu=/.test(req.url) || /\/sw\.js$/.test(new URL(req.url).pathname)) return;   // v11.20: Update-Suche fragt immer den Server
  if (new URL(req.url).pathname.endsWith('.bin') && !/lernwelt-daten-/.test(req.url)) return;   // v7.82: Spiele-Filme verwaltet die App selbst (eigener Speicher lwf-vorschau)
  if (req.mode === 'navigate') {
    // v7.40: Die App startet immer sofort aus dem EIGENEN Speicher dieses Service Workers, auch bei schlechtem WLAN.
    // Neue Versionen kommen über ein neues sw.js: Der Browser prüft es bei jedem Start, der neue SW lädt alles vollständig
    // im Hintergrund (install), und die App wechselt, sobald niemand mitten in etwas ist (offline.js: offNeu).
    // (Früher: erst das Netz fragen. Das kostete bei jedem Start Zeit, bei langsamem WLAN bis zu 8 Sekunden. Und nach dem
    //  zweiten Update fand caches.match zuerst die Notfall-Kopie, offline startete dann die vorige Version.)
    // Nur wenn der eigene Speicher fehlt: aus dem Netz (Schutz vor WLAN-Anmeldeseiten: nur eine vollständige Lernwelt zählt),
    // dann irgendeine gespeicherte Version, zuletzt die Notfall-Seite.
    const notfall = () => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Noemis Freunde</title><meta name="robots" content="noindex, nofollow"><body style="font-family:system-ui;padding:40px;text-align:center;background:#EDF6FA;color:#12324A"><div style="font-size:64px">🐧</div><h1>Gleich geht es weiter!</h1><p>Die Lernwelt ist noch nicht im Speicher dieses iPads. Bitte einmal mit Internet öffnen.</p><button onclick="location.reload()" style="font-size:20px;padding:12px 24px;border-radius:14px;border:0;background:#2C8BC8;color:#fff">Nochmal versuchen</button></body>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    const netz = () => Promise.race([fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }), timeout(2500)]).then(res => {
      if (!res.ok || (res.redirected && new URL(res.url).origin !== location.origin)) throw new Error('http ' + res.status);
      return Promise.race([res.text(), timeout(6000)]).then(txt => {
        if (txt.indexOf('lernwelt-freunde-app') < 0 || txt.lastIndexOf('</html>') < 0) throw new Error('keine Lernwelt');
        const page = () => new Response(txt, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        // nur speichern, wenn die Seite zu DIESEM Service Worker passt – eine neue Version speichert ihr eigener SW (mit Notfall-Kopie der alten)
        if (txt.indexOf("APP_VERSION = '12.1.0'") >= 0) caches.open(CACHE).then(c => c.put('index.html', page()));
        return page();
      });
    });
    e.respondWith(eigen('index.html').then(clean).then(hit => hit || netz().catch(() => caches.match('index.html').then(clean).then(h => h || fetch(req).catch(notfall)))));
    return;
  }
  e.respondWith(eigen(req).then(hit => hit || caches.match(req, { ignoreSearch: true })).then(hit => hit || fetch(req)));
});
