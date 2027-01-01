// Die Uhr der Timer-Seite: ein Titanring auf schwarzem Glas, in Blender gerendert
// (werkzeuge/render-uhr.py). Ueber dem Bild liegen Striche, Leuchtbogen und Ziffern.
//
// Dreht man am Ring, bleibt das Licht stehen und nur die Riffeln wandern, wie bei einem
// echten Metallring. Dafuer gibt es sechs Bilder innerhalb einer Riffel; danach sieht der
// Ring wieder aus wie am Anfang. Bei Tempo kommt ein verwischtes Bild dazu.

import { el, svgEl, wenigerBewegung } from './dom.js';
import { rolle } from './leben.js';
import { klicke } from './rad.js';
import { klick } from './ton.js';
import { fuehlbar, ruck } from './gefuehl.js';
import { rest, rasten } from '../logik/rad.js';

const RIFFEL = 2; // Grad von einer Riffel zur naechsten
const PHASEN = 6;
const BILD = (n) => `bilder/${n}.webp`;

let vorrat = null;
/** Laedt die Bilder vorab, damit die Uhr beim ersten Mal sofort dasteht. */
export function ladeUhr() {
  vorrat ??= Promise.all([...Array.from({ length: PHASEN }, (_, i) => `kranz-${i}`), 'kranz-schnell', 'uhr'].map(async (n) => {
    // Fertig entpackt, sonst stockt es beim ersten Drehen.
    return createImageBitmap(await (await fetch(BILD(n))).blob());
  })).catch((f) => { vorrat = null; throw f; });
  return vorrat;
}

/**
 * @param {{beiDreh?:(minuten:number, fertig:boolean)=>void, minuten?:number, max?:number, beiTipp?:()=>void, tippName?:string}} o
 *   beiDreh: macht den Ring drehbar, eine Umdrehung sind 60 Minuten. beiTipp: Antippen der Mitte.
 */
export function zeituhr({ beiDreh = null, minuten = 0, max = 23 * 60 + 59, beiTipp = null, tippName = '' } = {}) {
  const grad = (klasse, r, mehr = {}) => svgEl('circle', { class: klasse, cx: 100, cy: 100, r, pathLength: 360, ...mehr });
  const bogen = ['hof', 'lauf', 'lauf zwei'].map((k) => grad(k, 74.5, { 'stroke-dasharray': '0 360' }));
  const svg = svgEl('svg', { viewBox: '0 0 200 200', 'aria-hidden': 'true' });
  svg.append(
    grad('striche', 66.6, { pathLength: 60, 'stroke-dasharray': '.11 .89', transform: 'rotate(-.33 100 100)' }),
    grad('striche stark', 65.8, { pathLength: 12, 'stroke-dasharray': '.034 .966', transform: 'rotate(-.51 100 100)' }),
    grad('spur', 74.5), ...bogen,
  );
  const kranz = el('canvas', { class: 'kranz', 'aria-hidden': 'true' });
  const marke = el('i', { class: 'marke' });
  const glanz = el('i', { class: 'schein' });
  const [oben, anzeige, unten] = [el('p', { class: 'titel' }), el('div', { class: 'anzeige', role: 'timer' }), el('div', { class: 'unter' })];
  const mitte = el(beiTipp ? 'button' : 'div', { class: 'mitte-glas', type: beiTipp ? 'button' : null, 'aria-label': beiTipp ? tippName : null, onclick: beiTipp ? () => { klick(); beiTipp(); } : null }, [oben, anzeige, unten]);
  if (beiTipp) fuehlbar(mitte);
  const knoten = el('div', { class: 'zeituhr', ...(beiDreh ? { role: 'slider', tabindex: '0', 'aria-label': 'Minuten am Ring einstellen', 'aria-valuemin': '0', 'aria-valuemax': String(max) } : {}) }, [
    el('img', { class: 'gehaeuse', src: BILD('uhr'), alt: '', draggable: 'false' }), kranz, glanz, svg, marke, mitte,
  ]);

  // --- Der geriffelte Kranz ---
  let bilder = null; let gemalt = ''; let drehung = 0; let tempo = 0; // Grad, Grad je ms
  const maleKranz = () => {
    if (!bilder || !kranz.clientWidth) return;
    const kante = Math.min(900, Math.round(kranz.clientWidth * Math.min(3, devicePixelRatio || 1)));
    const phase = Math.floor((rest(drehung, RIFFEL) / RIFFEL) * PHASEN) % PHASEN;
    const wisch = Math.min(1, Math.max(0, (Math.abs(tempo) - 0.045) / 0.08));
    const stand = `${kante}/${phase}/${wisch.toFixed(1)}`;
    if (stand === gemalt) return;
    gemalt = stand;
    if (kranz.width !== kante) kranz.width = kranz.height = kante;
    const c = kranz.getContext('2d');
    c.globalCompositeOperation = 'copy'; c.globalAlpha = 1; c.drawImage(bilder[phase], 0, 0, kante, kante);
    if (wisch > 0) { c.globalCompositeOperation = 'source-over'; c.globalAlpha = wisch; c.drawImage(bilder[PHASEN], 0, 0, kante, kante); }
  };
  ladeUhr().then((b) => { bilder = b; requestAnimationFrame(maleKranz); }).catch(() => {}); // ohne Bilder bleibt das Gehaeuse stehen

  const male = (winkel) => {
    const voll = winkel > 360;
    const offen = voll ? rest(winkel, 360) : Math.max(0, winkel);
    for (const [i, w] of [voll ? 360 : offen, voll ? 360 : offen, voll ? offen : 0].entries()) { bogen[i].setAttribute('stroke-dasharray', `${w.toFixed(3)} 400`); bogen[i].style.opacity = w > 0.3 ? '' : '0'; }
    svg.classList.toggle('ueberstunde', voll);
    marke.style.transform = `rotate(${winkel.toFixed(3)}deg)`;
    drehung = winkel;
    maleKranz();
  };

  const schreibe = (text) => { rolle(anzeige, text); anzeige.classList.toggle('lang', text.length > 5); };
  const uhr = {
    knoten, oben, unten,
    /** Laufende Uhr: winkel in Grad (ueber 360 = weitere Runden) und der Text in der Mitte. */
    setze(winkel, text) { knoten.classList.add('tickt'); schreibe(text); male(winkel); },
    /** Fuer die Stoppuhr: jedes Bild neu, ohne Ziffernrollen. */
    laufe(winkel, text, jeMs) { anzeige.textContent = text; anzeige.classList.add('fein'); tempo = jeMs; male(winkel); },
    /** Ein Lichtschein laeuft einmal um den Ring. */
    blitze() { if (!wenigerBewegung()) glanz.animate([{ transform: 'rotate(0deg)', opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.7 }, { transform: 'rotate(400deg)', opacity: 0 }], { duration: 950, easing: 'cubic-bezier(.4,.1,.3,1)' }); },
  };
  if (!beiDreh) return uhr;

  // ---------------------------------------------------------------------------
  // Drehen. ort zaehlt in Minuten, auch zwischen zwei Rasten.
  // ---------------------------------------------------------------------------
  let ort = Math.min(max, Math.max(0, minuten));
  let wert = Math.round(ort);
  let faehrt = 0; let zug = null; let radziel = 0;
  knoten.classList.add('drehbar');

  const melde = (fertig) => beiDreh(wert, fertig);
  const drehe = (neu, laut = true) => {
    knoten.classList.remove('tickt');
    ort = neu;
    const w = Math.min(max, Math.max(0, Math.round(ort)));
    if (w !== wert) {
      wert = w;
      if (laut) klicke(w % 5 === 0);
      knoten.setAttribute('aria-valuenow', String(w));
      melde(false);
    }
    male(rasten(ort) * 6);
  };
  const halte = () => { cancelAnimationFrame(faehrt); faehrt = 0; };
  /** Laeuft weich zu einer Minute, rastet unterwegs und am Ende ein. */
  const gleite = (ziel, dauer = null) => {
    halte();
    const nach = Math.min(max, Math.max(0, Math.round(ziel)));
    const von = ort; const weit = nach - von;
    if (wenigerBewegung() || Math.abs(weit) < 0.001) { tempo = 0; drehe(nach); melde(true); return; }
    const t0 = performance.now(); const zeit = dauer ?? Math.min(1300, 260 + 110 * Math.sqrt(Math.abs(weit)));
    let davor = von; let tDavor = t0;
    const bild = (t) => {
      const p = Math.min(1, Math.max(0, (t - t0) / zeit));
      const o = von + weit * (1 - (1 - p) ** 3);
      tempo = ((o - davor) * 6) / Math.max(1, t - tDavor); davor = o; tDavor = t;
      if (p === 1) tempo = 0;
      drehe(o);
      if (p < 1) faehrt = requestAnimationFrame(bild); else { faehrt = 0; melde(true); }
    };
    faehrt = requestAnimationFrame(bild);
  };

  const finger = (e) => {
    const r = zug?.r ?? knoten.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2];
    return { winkel: (Math.atan2(x, -y) * 180) / Math.PI, weit: Math.hypot(x, y) / (r.width / 2) };
  };
  const leuchte = (w) => { glanz.style.transform = `rotate(${w}deg)`; };

  knoten.addEventListener('pointerdown', (e) => {
    const f = finger(e);
    if (e.button || f.weit < 0.6 || f.weit > 1.12) return;
    halte();
    zug = { r: knoten.getBoundingClientRect(), winkel: f.winkel, t: e.timeStamp, spur: [] };
    knoten.setPointerCapture(e.pointerId);
    knoten.classList.add('gefasst');
    leuchte(f.winkel);
    ruck(); klick();
  });
  knoten.addEventListener('pointermove', (e) => {
    const f = finger(e);
    if (!zug) { if (e.pointerType === 'mouse') { knoten.classList.toggle('nah', f.weit > 0.6 && f.weit < 1.1); leuchte(f.winkel); } return; }
    let um = f.winkel - zug.winkel;
    if (um > 180) um -= 360; else if (um < -180) um += 360;
    const dt = Math.max(1, e.timeStamp - zug.t);
    zug.winkel = f.winkel; zug.t = e.timeStamp;
    zug.spur = [...zug.spur.filter((s) => e.timeStamp - s[0] < 80), [e.timeStamp, um, dt]];
    tempo = um / dt;
    let neu = ort + um / 6;
    // An den Enden geht es schwer, wie gegen eine Feder.
    if (neu < 0) neu = Math.max(-1.6, ort + (um / 6) * 0.18); else if (neu > max) neu = Math.min(max + 1.6, ort + (um / 6) * 0.18);
    leuchte(f.winkel);
    drehe(neu);
  });
  const los = (e) => {
    if (!zug) return;
    const spur = zug.spur.filter((s) => e.timeStamp - s[0] < 80); zug = null;
    knoten.classList.remove('gefasst');
    const weg = spur.reduce((s, x) => s + x[1], 0); const zeit = spur.reduce((s, x) => s + x[2], 0);
    const schwung = zeit ? (weg / zeit / 6) * 300 : 0; // Minuten, die er noch nachlaeuft
    gleite(ort + schwung, Math.min(1400, 240 + Math.abs(schwung) * 45));
  };
  for (const art of ['pointerup', 'pointercancel']) knoten.addEventListener(art, los);
  knoten.addEventListener('pointerleave', () => knoten.classList.remove('nah'));
  knoten.addEventListener('wheel', (e) => { if (e.ctrlKey) return; e.preventDefault(); radziel = (faehrt ? radziel : wert) + Math.sign(e.deltaY); gleite(radziel, 180); }, { passive: false });
  knoten.addEventListener('keydown', (e) => {
    const um = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key];
    if (um && e.target === knoten) { e.preventDefault(); gleite(wert + um, 180); }
  });

  /** Dreht sichtbar auf eine Minute, mit Rasten. */
  uhr.drehe = (m) => gleite(m);
  /** Stellt ohne Bewegung und ohne Ton. */
  const tickt = uhr.setze;
  /** Laufender Timer: Der Ring wandert mit, und von dort dreht der Finger weiter. */
  uhr.setze = (winkel, text) => { if (zug || faehrt) return; ort = winkel / 6; wert = Math.round(ort); tickt(winkel, text); };
  uhr.stelle = (m) => { knoten.classList.remove('tickt'); halte(); ort = m; wert = Math.round(m); knoten.setAttribute('aria-valuenow', String(wert)); male(ort * 6); };
  uhr.schreibe = schreibe;
  uhr.stelle(ort);
  return uhr;
}
