// Der Farbkreis: Der Winkel ist der Farbton, nach aussen wird die Farbe kraeftiger.
// Der Ring aussen herum macht sie heller oder dunkler.

import { el } from './dom.js';
import { ruck } from './gefuehl.js';
import { hex, tonHelligkeit } from '../logik/farbe.js';

const L = [0.26, 0.88];
/** Der Ring geht ueber 270 Grad und laesst unten eine Luecke. */
const BOGEN = 270;
const begrenze = (x, a, z) => Math.min(z, Math.max(a, x));

/**
 * @param {{h:number, k:number, l:number}} start
 * @param {(wahl:{h:number, k:number, l:number}, fertig:boolean)=>void} beiWahl  fertig: der Finger ist weg
 */
export function farbkreis(start, beiWahl) {
  const wert = { ...start };
  const griff = (name) => el('i', { class: `griff ${name}`, role: 'slider', tabindex: '0', 'aria-label': name === 'ton' ? 'Farbton und Kraft' : 'Helligkeit', 'aria-valuemin': '0', 'aria-valuemax': name === 'ton' ? '359' : '100' });
  const [ton, licht] = [griff('ton'), griff('helle')];
  const scheibe = el('div', { class: 'scheibe' }, [ton]);
  const ring = el('div', { class: 'lichtring' });
  const kreis = el('div', { class: 'farbkreis' }, [ring, el('i', { class: 'kappe a' }), el('i', { class: 'kappe z' }), scheibe, licht]);

  const zeichne = () => {
    const { h, k, l } = wert;
    const w = (h * Math.PI) / 180;
    const farbe = hex(l, k * 0.92, h);
    ton.style.left = `${50 + 50 * k * Math.sin(w)}%`;
    ton.style.top = `${50 - 50 * k * Math.cos(w)}%`;
    ton.style.background = farbe;
    licht.style.background = farbe;
    kreis.style.setProperty('--dreh', `${-BOGEN / 2 + ((l - L[0]) / (L[1] - L[0])) * BOGEN}deg`);
    ton.setAttribute('aria-valuenow', String(Math.round(h)));
    ton.setAttribute('aria-valuetext', `Farbton ${Math.round(h)} Grad, ${Math.round(k * 100)} Prozent kräftig`);
    licht.setAttribute('aria-valuenow', String(Math.round(((l - L[0]) / (L[1] - L[0])) * 100)));
  };
  // Die Scheibe zeigt jeden Ton so hell, wie er am schoensten leuchtet. Der Griff zeigt die echte Farbe.
  scheibe.style.background = `radial-gradient(closest-side, ${hex(0.94, 0, 0)}, transparent), conic-gradient(${Array.from({ length: 37 }, (_, i) => hex(tonHelligkeit(i * 10), 0.96, i * 10)).join(', ')})`;
  /** Der Ring haengt nur an Ton und Kraft. */
  const faerbeRing = () => {
    const t = Array.from({ length: 9 }, (_, i) => hex(L[0] + (i / 8) * (L[1] - L[0]), wert.k * 0.92, wert.h));
    ring.style.background = `conic-gradient(from ${-BOGEN / 2}deg, ${t.map((f, i) => `${f} ${(i / 8) * BOGEN}deg`).join(', ')}, transparent ${BOGEN}deg)`;
    kreis.style.setProperty('--dunkel', t[0]);
    kreis.style.setProperty('--hell', t[8]);
  };

  let zug = null;
  const nimm = (e) => {
    const [x, y] = [e.clientX - zug.x, e.clientY - zug.y];
    let winkel = (Math.atan2(x, -y) * 180) / Math.PI; // 0 = oben, im Uhrzeigersinn
    let stufe;
    if (zug.ring) {
      // Unten in der Luecke bleibt der Ring am Anschlag, statt von ganz dunkel auf ganz hell zu springen.
      if (zug.halt && (Math.sign(winkel) === Math.sign(zug.halt) || Math.abs(winkel) < 100)) zug.halt = 0;
      if (!zug.halt && Math.abs(winkel - (zug.winkel ?? winkel)) > 180) zug.halt = (Math.sign(zug.winkel) * BOGEN) / 2;
      winkel = zug.halt || winkel;
      zug.winkel = winkel;
      wert.l = L[0] + ((begrenze(winkel, -BOGEN / 2, BOGEN / 2) + BOGEN / 2) / BOGEN) * (L[1] - L[0]);
      stufe = Math.round(wert.l * 20);
    } else {
      wert.k = begrenze(Math.hypot(x, y) / zug.r, 0, 1);
      if (wert.k > 0.04) { // ganz in der Mitte gibt es keinen Farbton
        const h = Math.round((winkel + 360) % 360) % 360;
        // Gelb leuchtet nur hell, Blau nur dunkel: Der Abstand zur besten Helligkeit bleibt gleich.
        zug.abstand ??= wert.l - tonHelligkeit(wert.h);
        wert.h = h;
        wert.l = begrenze(tonHelligkeit(h) + zug.abstand, ...L);
      }
      stufe = Math.round(wert.h / 20);
      faerbeRing();
    }
    if (zug.stufe !== undefined && stufe !== zug.stufe) ruck();
    zug.stufe = stufe;
    zeichne();
    beiWahl({ ...wert }, false);
  };
  kreis.addEventListener('pointerdown', (e) => {
    const r = scheibe.getBoundingClientRect();
    zug = { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
    zug.ring = Math.hypot(e.clientX - zug.x, e.clientY - zug.y) > zug.r + 9;
    kreis.setPointerCapture(e.pointerId);
    kreis.classList.add(zug.ring ? 'zieht-licht' : 'zieht-ton');
    nimm(e);
  });
  kreis.addEventListener('pointermove', (e) => { if (zug) nimm(e); });
  const los = () => { if (!zug) return; zug = null; kreis.classList.remove('zieht-licht', 'zieht-ton'); beiWahl({ ...wert }, true); };
  for (const art of ['pointerup', 'pointercancel']) kreis.addEventListener(art, los);

  kreis.addEventListener('keydown', (e) => {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key] ?? [];
    if (dx === undefined) return;
    e.preventDefault();
    if (e.target === licht) wert.l = begrenze(wert.l + (dx || dy) * 0.02, ...L);
    else { wert.h = (wert.h + dx * 5 + 360) % 360; wert.k = begrenze(wert.k + dy * 0.05, 0, 1); }
    kreis.setze(wert);
    beiWahl({ ...wert }, true);
  });

  kreis.setze = (neu) => { Object.assign(wert, neu); faerbeRing(); zeichne(); };
  kreis.setze(start);
  return kreis;
}
