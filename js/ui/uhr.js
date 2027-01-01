// Die Uhr der Timer-Seite, so schlicht wie am iPhone: ein duenner Ring, der leerer wird,
// und gross in der Mitte die Zeit. Beim laufenden Timer sitzt am Ende des Rings ein Punkt.
// Wer ihn weiterzieht, verlaengert oder verkuerzt.

import { el, svgEl, wenigerBewegung } from './dom.js';
import { rolle } from './leben.js';
import { klicke } from './rad.js';
import { klick } from './ton.js';
import { ruck } from './gefuehl.js';
import { rest } from '../logik/rad.js';

const R = 94; // Halbmesser im Bild von 200 x 200

/**
 * @param {{beiDreh?:(minuten:number, fertig:boolean)=>void, max?:number}} o
 *   beiDreh: macht den Ring ziehbar, eine Umdrehung sind 60 Minuten.
 */
export function zeituhr({ beiDreh = null, max = 23 * 60 + 59 } = {}) {
  const kreis = (klasse) => svgEl('circle', { class: klasse, cx: 100, cy: 100, r: R, pathLength: 360 });
  const [lauf, zwei] = [kreis('lauf'), kreis('lauf zwei')];
  const punkt = svgEl('circle', { class: 'punkt', cx: 100 + R, cy: 100, r: beiDreh ? 6.4 : 0 });
  const svg = svgEl('svg', { viewBox: '-8 -8 216 216', 'aria-hidden': 'true' });
  svg.append(kreis('spur'), lauf, zwei, punkt);
  const [oben, anzeige, unten] = [el('p', { class: 'titel' }), el('div', { class: 'anzeige', role: 'timer' }), el('div', { class: 'unter' })];
  const knoten = el('div', { class: 'zeituhr', ...(beiDreh ? { role: 'slider', tabindex: '0', 'aria-label': 'Restzeit in Minuten', 'aria-valuemin': '0', 'aria-valuemax': String(max) } : {}) }, [
    svg, el('div', { class: 'mitte-uhr' }, [oben, anzeige, unten]),
  ]);

  const male = (winkel) => {
    const voll = winkel > 360;
    const offen = voll ? rest(winkel, 360) : Math.max(0, winkel);
    for (const [k, w] of [[lauf, voll ? 360 : offen], [zwei, voll ? offen : 0]]) { k.setAttribute('stroke-dasharray', `${w.toFixed(3)} 400`); k.style.opacity = w > 0.2 ? '' : '0'; }
    svg.classList.toggle('ueberstunde', voll);
    punkt.style.transform = `rotate(${winkel.toFixed(3)}deg)`;
  };
  const schreibe = (text) => { rolle(anzeige, text); anzeige.classList.toggle('lang', text.length > 5); };
  const uhr = { knoten, oben, unten, schreibe, /** winkel in Grad (ueber 360 = weitere Runden) und der Text in der Mitte */ setze(winkel, text) { knoten.classList.add('tickt'); schreibe(text); male(winkel); } };
  if (!beiDreh) return uhr;

  // ---------------------------------------------------------------------------
  // Ziehen. ort zaehlt in Minuten, auch zwischen zwei ganzen.
  // ---------------------------------------------------------------------------
  let ort = 0; let wert = 0; let faehrt = 0; let zug = null;
  knoten.classList.add('drehbar');
  const drehe = (neu) => {
    knoten.classList.remove('tickt');
    ort = Math.min(max, Math.max(0, neu));
    const w = Math.round(ort);
    if (w !== wert) { wert = w; klicke(w % 5 === 0); knoten.setAttribute('aria-valuenow', String(w)); beiDreh(w, false); }
    male(ort * 6);
  };
  /** Rastet weich auf einer ganzen Minute ein. */
  const gleite = (ziel) => {
    cancelAnimationFrame(faehrt);
    const nach = Math.min(max, Math.max(0, Math.round(ziel))); const von = ort; const t0 = performance.now();
    const bild = (t) => {
      const p = wenigerBewegung() ? 1 : Math.min(1, Math.max(0, (t - t0) / 220));
      drehe(von + (nach - von) * (1 - (1 - p) ** 3));
      if (p < 1) faehrt = requestAnimationFrame(bild); else { faehrt = 0; beiDreh(wert, true); }
    };
    faehrt = requestAnimationFrame(bild);
  };
  const finger = (e, r) => {
    const [x, y] = [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2];
    return { winkel: (Math.atan2(x, -y) * 180) / Math.PI, weit: Math.hypot(x, y) / (r.width / 2) };
  };
  knoten.addEventListener('pointerdown', (e) => {
    const r = knoten.getBoundingClientRect(); const f = finger(e, r);
    if (e.button || f.weit < 0.66 || f.weit > 1.15) return;
    cancelAnimationFrame(faehrt); faehrt = 0;
    zug = { r, winkel: f.winkel };
    knoten.setPointerCapture(e.pointerId);
    knoten.classList.add('gefasst');
    ruck(); klick();
  });
  knoten.addEventListener('pointermove', (e) => {
    if (!zug) return;
    const { winkel } = finger(e, zug.r);
    let um = winkel - zug.winkel;
    if (um > 180) um -= 360; else if (um < -180) um += 360;
    zug.winkel = winkel;
    drehe(ort + um / 6);
  });
  for (const art of ['pointerup', 'pointercancel']) knoten.addEventListener(art, () => { if (!zug) return; zug = null; knoten.classList.remove('gefasst'); gleite(ort); });
  knoten.addEventListener('keydown', (e) => {
    const um = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key];
    if (um) { e.preventDefault(); gleite(wert + um); }
  });

  const tickt = uhr.setze;
  /** Laufender Timer: Der Ring wandert mit, und von dort zieht der Finger weiter. */
  uhr.setze = (winkel, text) => { if (zug || faehrt) return; ort = winkel / 6; wert = Math.round(ort); tickt(winkel, text); };
  return uhr;
}
