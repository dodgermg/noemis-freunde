/* Lernwelt – Service Worker 10.90.0 */
const CACHE = 'lwf-lernwelt-10.90.0';
const DATEN = 'lernwelt-daten-d7cbd8089c.bin', DATEN_N = 1945241;   // v10.90: Bilder und Töne. Der Name enthält die Prüfsumme und passt nur zu dieser index.html
const FILES = [DATEN, 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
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
    return Promise.all(FILES.map(f => fetch(new Request(f, { cache: 'reload' })).then(r => {
      if (!r.ok) throw new Error('fehlt: ' + f);
      if (f === DATEN) return r.blob().then(b => { if (b.size !== DATEN_N) throw new Error('Daten unvollständig'); return [f, new Response(b, { headers: { 'Content-Type': 'application/octet-stream' } })]; });
      if (f !== 'index.html') return [f, r];
      // als frische Antwort speichern – Safari lehnt umgeleitete (redirected) Antworten beim Öffnen der App ab
      return r.text().then(t => { if (t.indexOf('lernwelt-freunde-app') < 0 || t.lastIndexOf('</html>') < 0 || t.indexOf("APP_VERSION = '10.90.0'") < 0) throw new Error('index passt nicht'); return [f, html(t)]; });
    })));
  }).then(list => caches.open(CACHE).then(c => list.reduce((p, [f, r]) => p.then(() => c.put(f, r)), Promise.resolve()))).then(() => self.skipWaiting()));
});
// Die vorige Version als Notfall-Kopie behalten („Vorige Version starten“ auf dem Hoppla-Bildschirm)
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => {
    const old = ks.filter(k => k.startsWith('lwf-lernwelt-') && k !== CACHE);
    const daten = (von, nach) => von.keys().then(L => { const D = L.filter(q => /lernwelt-daten-[0-9a-f]+\.bin$/.test(new URL(q.url).pathname)); return Promise.all(D.map(q => von.match(q).then(r => r && nach.put(q, r)))).then(() => nach.keys()).then(N => Promise.all(N.filter(q => q.url.endsWith('.bin') && !D.some(d => d.url === q.url)).map(q => nach.delete(q)))); }).catch(() => null);
    const keep = old.length ? caches.open(old[old.length - 1]).then(a => a.match('index.html').then(r => r ? r.text().then(t => t.indexOf('lernwelt-freunde-app') >= 0 ? caches.open('lwf-vorher').then(c => c.put('index.html', html(t)).then(() => daten(a, c))) : null) : null)).catch(() => null) : Promise.resolve();
    return keep.then(() => Promise.all(old.map(k => caches.delete(k))));
  }).then(() => self.clients.claim()));
});
const clean = r => r && r.redirected ? r.text().then(html) : r;
const eigen = r => caches.open(CACHE).then(c => c.match(r, { ignoreSearch: true })).catch(() => null);
const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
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
        if (txt.indexOf("APP_VERSION = '10.90.0'") >= 0) caches.open(CACHE).then(c => c.put('index.html', page()));
        return page();
      });
    });
    e.respondWith(eigen('index.html').then(clean).then(hit => hit || netz().catch(() => caches.match('index.html').then(clean).then(h => h || fetch(req).catch(notfall)))));
    return;
  }
  e.respondWith(eigen(req).then(hit => hit || caches.match(req, { ignoreSearch: true })).then(hit => hit || fetch(req)));
});
