// Die grossen Momente:
//  - abgang:    die alte Seite dreht sich in 3D aus dem Bild
//  - verwandle: eine angetippte Karte waechst zur Kopfkarte der naechsten Seite
//  - farbwelle: eine neue Farbe breitet sich vom Finger aus ueber den Bildschirm aus
//  - energie:   beim Abhaken fliegt eine Lichtkugel zum Fortschritt und schlaegt dort ein

import { el, id, amHandy, wenigerBewegung } from './dom.js';
import { tropfe, hinterlasse, ruhe } from './seide.js';

const WEICH = 'cubic-bezier(.32,.72,0,1)';

// ---------------------------------------------------------------------------
// Seitenwechsel
// ---------------------------------------------------------------------------

/**
 * @param {HTMLElement} alt  die Seite, die geht (noch im Dokument)
 * @param {'rechts'|'links'|'tiefe'} von  Richtung, aus der die neue kommt
 */
export function abgang(alt, von) {
  document.querySelector('.abgang')?.remove();
  if (!alt || wenigerBewegung()) return;
  hinterlasse();
  const y = window.scrollY;
  // Was gar nicht zu sehen ist, muss auch nicht mitfliegen.
  const karten = [...alt.querySelectorAll('.auf')].map((k) => [k, k.getBoundingClientRect()]);
  for (const [k, r] of karten) if (r.bottom < 0 || r.top > innerHeight) k.style.visibility = 'hidden';
  if (amHandy) {
    // Nur der sichtbare Ausschnitt gleitet weg, und zwar kurz. So muss das Handy nicht die ganze lange Seite bewegen.
    const ausschnitt = el('div', { class: 'ausschnitt' }, [el('div', { class: 'inhalt', style: { position: 'absolute', inset: `${-y}px 0 auto` } }, [alt])]);
    const buehne = el('div', { class: 'abgang', 'aria-hidden': 'true', inert: true }, [ausschnitt]);
    document.body.append(buehne);
    ruhe(420);
    const wohin = { rechts: 'translate3d(-15%,0,0)', links: 'translate3d(15%,0,0)' }[von] ?? 'translate3d(0,0,0) scale(.95)';
    const weg = () => buehne.remove();
    ausschnitt.animate([{ transform: 'translate3d(0,0,0)', opacity: 1 }, { transform: wohin, opacity: 0 }], { duration: 230, easing: 'cubic-bezier(.35,0,.7,1)', fill: 'forwards' }).finished.then(weg, weg);
    return;
  }
  const flug = el('div', { class: 'inhalt', style: { position: 'absolute', inset: `${-y}px 0 auto`, transformOrigin: `50% ${y + innerHeight * 0.42}px` } }, [alt]);
  const buehne = el('div', { class: 'abgang', 'aria-hidden': 'true', inert: true }, [flug]);
  document.body.append(buehne);
  const x = von === 'rechts' ? -1 : 1;
  flug.animate([
    { transform: 'perspective(1000px) translate3d(0,0,0) rotateY(0deg)', opacity: 1 },
    { transform: `perspective(1000px) translate3d(${x * 26}%,0,-160px) rotateY(${x * 26}deg)`, opacity: 0.75, offset: 0.45 },
    { transform: `perspective(1000px) translate3d(${x * 78}%,0,-420px) rotateY(${x * 62}deg)`, opacity: 0 },
  ], { duration: 480, easing: 'cubic-bezier(.45,.05,.55,1)', fill: 'forwards' }).finished.then(() => buehne.remove(), () => buehne.remove());
}

let lauf = 0;

/**
 * @param {HTMLElement|null} aus   die Karte, die waechst
 * @param {()=>void} baue          zeichnet die neue Seite
 * @param {()=>HTMLElement|null} zu  die Karte, zu der sie wird
 */
export function verwandle(aus, baue, zu) {
  if (!document.startViewTransition || !aus?.isConnected || wenigerBewegung()) { baue(); return; }
  const wurzel = document.documentElement;
  const meiner = lauf += 1;
  let ziel = null;
  aus.style.viewTransitionName = 'karte';
  wurzel.dataset.wandel = 'karte';
  document.startViewTransition(() => {
    aus.style.viewTransitionName = '';
    baue();
    ziel = zu();
    if (ziel) ziel.style.viewTransitionName = 'karte';
  }).finished.finally(() => {
    if (ziel) ziel.style.viewTransitionName = '';
    if (meiner === lauf) delete wurzel.dataset.wandel;
  });
}

// ---------------------------------------------------------------------------
// Farbwelle
// ---------------------------------------------------------------------------

const finger = { x: innerWidth / 2, y: innerHeight / 2 };
document.addEventListener('pointerdown', (e) => { finger.x = e.clientX; finger.y = e.clientY; }, { passive: true, capture: true });

/** Fuehrt eine Aenderung am Aussehen so aus, dass sie sich vom Finger aus ausbreitet. */
export function farbwelle(aendere) {
  if (!document.startViewTransition || wenigerBewegung()) { aendere(); return; }
  const wurzel = document.documentElement;
  const meiner = lauf += 1;
  const { x, y } = finger;
  const weit = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  wurzel.dataset.wandel = 'welle';
  const t = document.startViewTransition(aendere);
  t.ready.then(() => wurzel.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${weit}px at ${x}px ${y}px)`] },
    { duration: 780, easing: 'cubic-bezier(.3,.1,.2,1)', pseudoElement: '::view-transition-new(root)' },
  )).catch(() => {});
  t.finished.finally(() => { if (meiner === lauf) delete wurzel.dataset.wandel; });
}

// ---------------------------------------------------------------------------
// Energie
// ---------------------------------------------------------------------------

const zuSehen = (k) => { const r = k?.getBoundingClientRect(); return Boolean(r?.width) && r.top > 50 && r.bottom < innerHeight - 90; };

function fortschrittsort(block) {
  const seite = id('inhalt');
  const orte = [block ? seite.querySelector(`.tagesleiste [data-block="${CSS.escape(block)}"]`) : null, ...seite.querySelectorAll('.held .held-unten b, .held .balken, .held .jahresinfo span')];
  return orte.find(zuSehen) ?? document.querySelector(seite.querySelector('.stapel') ? '.tab[data-seite="heute"] svg' : '.tab[aria-current] svg');
}

/** Ein Ring aus Licht, der sich ausbreitet. */
export function einschlag(x, y, gross = 1) {
  const ring = el('i', { class: 'einschlag', 'aria-hidden': 'true', style: { left: `${x}px`, top: `${y}px`, '--g': String(gross) } });
  document.body.append(ring);
  setTimeout(() => ring.remove(), 750);
}

/**
 * @param {HTMLElement} aus     hier startet die Kugel (der Schalter)
 * @param {string|null} block   Kennung des Blocks, damit sie sein Stueck der Tagesleiste trifft
 */
export function energie(aus, block = null) {
  if (!aus || !zuSehen(aus) || wenigerBewegung()) return;
  const a = aus.getBoundingClientRect();
  requestAnimationFrame(() => { // erst rechnen, wenn der Haken gesetzt und die Seite aktuell ist
    const ort = fortschrittsort(block);
    if (!ort) return;
    const z = ort.getBoundingClientRect();
    const von = [a.right - 18, a.top + a.height / 2];
    const nach = [z.left + z.width / 2, z.top + z.height / 2];
    const weite = Math.hypot(nach[0] - von[0], nach[1] - von[1]);
    // Der Bogen holt seitlich aus, damit man die Flugbahn sieht.
    const seite = von[0] > innerWidth / 2 ? -1 : 1;
    const griff = [(von[0] + nach[0]) / 2 + seite * weite * 0.42, (von[1] + nach[1]) / 2 + Math.min(70, weite * 0.2)];
    const punkt = (t) => [0, 1].map((i) => (1 - t) ** 2 * von[i] + 2 * (1 - t) * t * griff[i] + t * t * nach[i]);
    const dauer = Math.min(820, 480 + weite * 0.45);
    const KUGELN = 20;
    const wolke = el('div', { class: 'energie', 'aria-hidden': 'true' });
    for (let k = 0; k < KUGELN; k += 1) {
      const kugel = el('i', { class: k ? '' : 'kern' });
      wolke.append(kugel);
      const dick = 1 - k / KUGELN;
      kugel.animate(Array.from({ length: 21 }, (_, i) => {
        const t = i / 20; const [x, y] = punkt(t);
        return { transform: `translate(${x}px,${y}px) scale(${(Math.sin(Math.min(1, t * 2.4) * Math.PI * 0.72) * 1.25 * dick).toFixed(3)})`, opacity: k ? dick * 0.75 : 1 };
      }), { duration: dauer, delay: k * 10, easing: 'cubic-bezier(.5,.05,.7,.75)', fill: 'both' });
    }
    document.body.append(wolke);
    setTimeout(() => {
      einschlag(nach[0], nach[1], ort.closest('.held') ? 1.5 : 1);
      tropfe(nach[0], nach[1], 1.5);
      ort.animate([{ transform: 'none', filter: 'brightness(1)' }, { transform: ort.closest('.tab') ? 'scale(1.35)' : 'scale(1.06, 1.5)', filter: 'brightness(1.9)' }, { transform: 'none', filter: 'brightness(1)' }], { duration: 560, easing: WEICH });
    }, dauer - 20);
    setTimeout(() => wolke.remove(), dauer + KUGELN * 10 + 40);
  });
}
