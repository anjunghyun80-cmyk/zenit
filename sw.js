// Service Worker: Zenit laeuft auch ohne Internet.
// Beim Installieren kommen alle Dateien in einen Cache, danach antwortet immer
// der Cache. Eine neue Fassung der App bekommt eine neue Versionsnummer - dann
// laedt das iPhone alles im Hintergrund frisch und die App startet einmal neu.

const VERSION = 'zenit-11';

const DATEIEN = [
  './', './index.html', './manifest.webmanifest', './css/zenit.css',
  './js/app.js', './js/speicher.js', './js/dateien.js',
  './js/daten/feiertagsdaten.js', './js/daten/kategorien.js', './js/daten/standardplan.js',
  './js/logik/aufgaben.js', './js/logik/backup.js', './js/logik/feiertage.js', './js/logik/freieTage.js', './js/logik/farbe.js',
  './js/logik/ics.js', './js/logik/jahresziele.js', './js/logik/plan.js', './js/logik/rad.js', './js/logik/snapshot.js', './js/logik/statistik.js',
  './js/logik/streak.js', './js/logik/tagesabschluss.js', './js/logik/termine.js', './js/logik/timer.js', './js/logik/training.js',
  './js/logik/woche.js', './js/logik/workout.js', './js/logik/zeit.js', './js/logik/zustand.js',
  './js/ui/aussehen.js', './js/ui/bausteine.js', './js/ui/blockblatt.js', './js/ui/dom.js', './js/ui/einstellungen.js', './js/ui/farbkreis.js', './js/ui/feier.js',
  './js/ui/fortschritt.js', './js/ui/gefuehl.js', './js/ui/held.js', './js/ui/heute.js', './js/ui/icons.js', './js/ui/kacheln.js', './js/ui/kalender.js', './js/ui/leben.js', './js/ui/medaille.js', './js/ui/rad.js', './js/ui/schulkarte.js', './js/ui/seide.js', './js/ui/symbole.js', './js/ui/timer.js', './js/ui/ton.js',
  './js/ui/training.js', './js/ui/uhr.js', './js/ui/wecker.js', './js/ui/wochenplan.js', './js/ui/zauber.js', './js/ui/ziele.js',
  './bilder/uhr.webp', './bilder/kranz-0.webp', './bilder/kranz-1.webp', './bilder/kranz-2.webp', './bilder/kranz-3.webp', './bilder/kranz-4.webp', './bilder/kranz-5.webp', './bilder/kranz-schnell.webp',
  './bilder/winter.webp', './bilder/fruehling.webp', './bilder/sommer.webp', './bilder/herbst.webp', './bilder/schule.webp',
  './icons/zenit-180.png', './icons/zenit-192.png', './icons/zenit-512.png',
];

self.addEventListener('install', (e) => {
  // 'reload' umgeht den Browser-Zwischenspeicher, sonst kaeme ein Update nur halb an.
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(DATEIEN.map((p) => new Request(p, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Nur eigene alte Caches loeschen - auf derselben Adresse kann auch "Mein Tag" liegen.
  e.waitUntil(caches.keys().then((n) => Promise.all(n.filter((k) => k.startsWith('zenit-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const da = await c.match(e.request, { ignoreSearch: true });
    if (da) return da;
    try { return await fetch(e.request); } catch {
      return (e.request.mode === 'navigate' && await c.match('./index.html')) || new Response('Offline', { status: 503 });
    }
  })());
});
