// Ferien und Schule auf "Heute". Oben die Ferien als kleine Glaskugel: antippen, und es
// schneit darin. Darunter immer die Schule mit ihren Zeiten und einem Schalter.

import { el, wenigerBewegung } from './dom.js';
import { schalter } from './bausteine.js';
import { klick } from './ton.js';
import { fuehlbar } from './gefuehl.js';
import { ferienAm } from '../logik/feiertage.js';
import { istSchultag, wechsleSchule, schulzeit, naechsterSchultag } from '../logik/freieTage.js';
import { blockStart, blockEnde, zuText, ausIso } from '../logik/zeit.js';

/** Zu welcher Jahreszeit die Ferien gehoeren. Die Bilder rendert werkzeuge/render-ferien.py. */
const BILDER = { Weihnachtsferien: 'winter', Osterferien: 'fruehling', Pfingstferien: 'fruehling', Sommerferien: 'sommer', Herbstferien: 'herbst' };
const FLOCKEN = { winter: ['#ffffff', '#dfeaff'], fruehling: ['#ffc4d8', '#ffe3ec'], sommer: ['#ffe9a8', '#fff7dc'], herbst: ['#f0812a', '#d85a18'] };

/** Das Bild zu den Ferien, auch fuer den Kalender. */
export const ferienbild = (name, kante) => el('img', { class: 'ferienbild', src: `bilder/${BILDER[name] ?? 'sommer'}.webp`, alt: '', width: kante, height: kante, draggable: 'false' });

/** Die Glaskugel. kugel.schuettle() wirbelt auf, was darin liegt. */
function glaskugel(name) {
  const farben = FLOCKEN[BILDER[name] ?? 'sommer'];
  const flaeche = el('canvas', { 'aria-hidden': 'true' });
  const knoten = el('span', { class: 'glaskugel' }, [ferienbild(name, 92), flaeche]);
  let flocken = []; let bild = 0; let vorher = 0;

  const male = (jetzt) => {
    bild = 0;
    if (!flaeche.isConnected) return;
    const dt = Math.min(0.04, (jetzt - vorher) / 1000); vorher = jetzt;
    const s = flaeche.width / 2; const c = flaeche.getContext('2d');
    c.clearRect(0, 0, flaeche.width, flaeche.height);
    flocken = flocken.filter((f) => f.a > 0);
    for (const f of flocken) {
      // Wirbel, Reibung, Schwerkraft - in der Einheit "Halbmesser der Kugel"
      f.v += (0.34 * f.g - f.v * 1.9) * dt; f.u += (Math.sin(jetzt / 420 + f.w) * 0.16 - f.u * 1.5) * dt;
      f.x += f.u * dt; f.y += f.v * dt;
      const weit = Math.hypot(f.x, f.y);
      if (weit > 0.9) { f.x *= 0.9 / weit; f.y *= 0.9 / weit; f.u *= -0.3; f.v = Math.min(f.v, 0.05); }
      if (f.y > f.boden) { f.y = f.boden; f.u = 0; f.v = 0; f.a -= dt * 0.7; }
      c.globalAlpha = Math.max(0, Math.min(1, f.a)) * f.tiefe; c.fillStyle = f.farbe;
      c.beginPath(); c.ellipse(s + f.x * s, s + f.y * s, f.r * s, f.r * s * f.flach, f.w + jetzt / 600 * f.g, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    if (flocken.length) bild = requestAnimationFrame(male);
  };
  const lege = (anzahl, kraft) => {
    if (wenigerBewegung() || !flaeche.isConnected) return;
    flaeche.width = flaeche.height = Math.round(flaeche.clientWidth * Math.min(3, devicePixelRatio || 1));
    const winter = farben[0] === '#ffffff';
    for (let i = 0; i < anzahl; i += 1) {
      const [w, d] = [Math.random() * 6.28, Math.sqrt(Math.random()) * 0.8];
      const nah = Math.random();
      flocken.push({ x: Math.cos(w) * d, y: kraft ? 0.42 - Math.random() * 0.25 : -0.5 + Math.sin(w) * d * 0.5, u: (Math.random() - 0.5) * 2.6 * kraft, v: -(0.5 + Math.random() * 2) * kraft,
        r: (winter ? 0.014 : 0.02) + nah * (winter ? 0.022 : 0.026), flach: winter ? 1 : 0.55, g: 0.7 + nah * 0.9, tiefe: 0.55 + nah * 0.45, w: Math.random() * 6.28, boden: 0.36 + Math.random() * 0.34, a: 1, farbe: farben[i % 2] });
    }
    flocken = flocken.slice(-90);
    if (!bild) { vorher = performance.now(); bild = requestAnimationFrame(male); }
  };
  knoten.schuettle = () => {
    lege(46, 1);
    if (!wenigerBewegung()) knoten.animate([{ transform: 'none' }, { transform: 'rotate(-13deg) scale(1.06)' }, { transform: 'rotate(10deg) scale(1.07)' }, { transform: 'rotate(-6deg) scale(1.03)' }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.3,.7,.3,1)' });
  };
  // Beim Oeffnen der Seite rieselt es ein paar Sekunden.
  setTimeout(() => lege(26, 0), 900);
  return knoten;
}

const TAG = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });
/** "Do., 7. Januar", Tag und Monat bleiben zusammen in einer Zeile. */
const tagText = (iso) => TAG.format(ausIso(iso)).replace(/(\d+\.) /, '$1\u00a0');
/** "07:55 – 13:15", bleibt immer in einer Zeile zusammen. */
export const spanne = (b) => `${zuText(blockStart(b))}\u00a0–\u2060\u00a0${zuText(blockEnde(b))}`;

/** @param ctx  siehe tagesKontext   @param {{zeigt:(name:string)=>boolean}} o */
export function schulkarte({ app, iso, bloecke }, { zeigt }) {
  const ferien = zeigt('hinweise') ? ferienAm(iso) : null;
  const zeit = zeigt('schule') ? schulzeit(app.zustand, iso) : null;
  if (!ferien && !zeit) return null;

  let oben = null;
  if (ferien) {
    const wieder = naechsterSchultag(app.zustand, iso);
    const kugel = glaskugel(ferien.name);
    oben = fuehlbar(el('button', { class: 'ferienzeile', type: 'button', onclick: () => { klick(); kugel.schuettle(); } }, [
      kugel, el('span', { class: 'zeile-text' }, [el('b', { text: ferien.name }), wieder ? el('span', { text: `Schule wieder ab ${tagText(wieder)}` }) : null]),
    ]));
  }

  let unten = null;
  if (zeit) {
    const an = istSchultag(app.zustand, iso);
    // Die Zeiten stehen immer da, auch wenn gerade keine Schule ist.
    const grund = an ? spanne(zeit) : `Frei, sonst ${spanne(zeit)}`;
    const s = schalter({ an, name: `Schule im Plan, ${spanne(zeit)} Uhr`, beiWechsel: (w) => {
      const vorher = new Set(bloecke.map((b) => b.id));
      // Erst legt sich der Schalter um, dann baut sich der Tag neu auf.
      setTimeout(() => {
        app.setze(wechsleSchule(app.zustand, iso, w));
        zeigeNeue(vorher);
        app.toast(w ? `Schule steht im Plan, ${spanne(zeit)}` : 'Schule ist aus dem Plan');
      }, 260);
    } });
    unten = el('div', { class: `schulzeile ${an ? 'an' : ''}` }, [
      el('img', { src: 'bilder/schule.webp', alt: '', width: 46, height: 46, draggable: 'false' }),
      el('span', { class: 'zeile-text' }, [el('b', { text: 'Schule im Plan' }), el('span', { text: grund })]), s,
    ]);
  }
  return el('div', { class: 'auf' }, [el('section', { class: 'gruppe schulkarte' }, [oben, unten])]);
}

/** Was gerade neu in den Plan gekommen ist, waechst einzeln herein. */
function zeigeNeue(vorher) {
  if (wenigerBewegung()) return;
  let n = 0;
  for (const k of document.querySelectorAll('#inhalt .plan [data-block], #inhalt .tagesleiste [data-block]')) {
    if (vorher.has(k.dataset.block) || k.dataset.block.startsWith('frei-')) continue;
    const stueck = k.closest('.tagesleiste');
    k.animate(stueck ? [{ transform: 'scaleY(0)', opacity: 0 }, { transform: 'scaleY(2.2)', opacity: 1 }, { transform: 'none' }] : [{ opacity: 0, transform: 'translate3d(0,-14px,0) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: stueck ? 560 : 420, delay: n * 45, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'backwards' });
    n += 1;
  }
}
