// Die Feier: Der Tagesbogen schliesst sich zum Kreis. Dazu Konfetti.

import { el, svgEl, wenigerBewegung } from './dom.js';
import { knopf } from './bausteine.js';
import { fanfare } from './ton.js';
import { spruchFuer } from '../logik/tagesabschluss.js';

/** Konfetti in der Farbe der App. */
const farben = () => { const s = getComputedStyle(document.documentElement); return ['--ton-d', '--fest-d', '--ton-d', '--a1'].map((n) => s.getPropertyValue(n).trim()).concat('#ffffff'); };

/** Konfetti auf einer Leinwand. Raeumt sich selbst weg. */
export function konfetti(ziel = document.body) {
  if (wenigerBewegung()) return;
  const c = el('canvas', { 'aria-hidden': 'true', style: { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '95' } });
  ziel.append(c);
  const dichte = Math.min(2, devicePixelRatio || 1);
  const [b, h] = [innerWidth, innerHeight];
  c.width = b * dichte; c.height = h * dichte;
  const x = c.getContext('2d');
  x.scale(dichte, dichte);
  const FARBEN = farben();
  const teile = Array.from({ length: 130 }, (_, i) => {
    const winkel = -Math.PI / 2 + (Math.random() - 0.5) * 2.3;
    const kraft = 7 + Math.random() * 11;
    return { x: b / 2 + (Math.random() - 0.5) * 60, y: h * 0.46, vx: Math.cos(winkel) * kraft, vy: Math.sin(winkel) * kraft - 3, g: 5 + Math.random() * 6, d: Math.random() * 6.28, vd: (Math.random() - 0.5) * 0.35, k: Math.random() * 6.28, f: FARBEN[i % FARBEN.length] };
  });
  const start = performance.now();
  let vorher = start;
  const bild = (jetzt) => {
    const dt = Math.min(2.5, (jetzt - vorher) / 16.7); vorher = jetzt;
    const alter = jetzt - start;
    x.clearRect(0, 0, b, h);
    x.globalAlpha = Math.max(0, Math.min(1, (3000 - alter) / 700));
    for (const t of teile) {
      t.vy += 0.3 * dt; t.vx *= 0.985 ** dt; t.vy *= 0.985 ** dt;
      t.x += t.vx * dt; t.y += t.vy * dt; t.d += t.vd * dt; t.k += 0.16 * dt;
      x.save(); x.translate(t.x, t.y); x.rotate(t.d); x.scale(1, Math.cos(t.k));
      x.fillStyle = t.f; x.fillRect(-t.g / 2, -t.g / 3, t.g, t.g * 0.66); x.restore();
    }
    if (alter < 3000 && c.isConnected) requestAnimationFrame(bild); else c.remove();
  };
  requestAnimationFrame(bild);
}

/** Feuerwerk aus Licht in der Farbe der App. Raeumt sich selbst weg. */
export function feuerwerk(ziel = document.body, salven = 7) {
  if (wenigerBewegung()) return;
  const c = el('canvas', { 'aria-hidden': 'true', style: { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '94' } });
  ziel.append(c);
  const dichte = Math.min(1.5, devicePixelRatio || 1);
  const [b, h] = [innerWidth, innerHeight];
  c.width = b * dichte; c.height = h * dichte;
  const x = c.getContext('2d');
  x.scale(dichte, dichte);

  // Jede Farbe einmal als weicher Lichtpunkt vorgemalt: hunderte Funken kosten so fast nichts.
  const punkte = farben().map((f) => {
    const p = document.createElement('canvas'); p.width = 32; p.height = 32;
    const m = p.getContext('2d'); const g = m.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, '#fff'); g.addColorStop(0.16, f); g.addColorStop(1, 'transparent');
    m.fillStyle = g; m.fillRect(0, 0, 32, 32);
    return p;
  });
  const male = (p, px, py, r, a) => { x.globalAlpha = a; x.drawImage(p, px - r, py - r, r * 2, r * 2); };
  const raketen = Array.from({ length: salven }, (_, i) => ({ um: i * 270 + Math.random() * 130, x: b * (0.16 + 0.68 * ((i * 0.41 + Math.random() * 0.2) % 1)), hoch: h * (0.14 + Math.random() * 0.26), p: punkte[i % punkte.length], art: i % 3 }));
  const letzte = raketen.at(-1).um + 560;
  const funken = [];
  const platze = (r) => {
    const n = 78;
    for (let i = 0; i < n; i += 1) {
      const w = (i / n) * Math.PI * 2 + Math.random() * 0.1;
      const v = r.art === 1 ? 5.4 : Math.sqrt(Math.random()) * 6.6 + 0.6; // 1 = Ring, sonst Kugel
      funken.push({ x: r.x, y: r.hoch, vx: Math.cos(w) * v, vy: Math.sin(w) * v - 0.6, um: 0, dauer: (r.art === 2 ? 1500 : 950) + Math.random() * 500, fall: r.art === 2 ? 0.085 : 0.05, g: 3 + Math.random() * 2.6, p: Math.random() < 0.22 ? punkte.at(-1) : r.p });
    }
  };

  const start = performance.now(); let vorher = start;
  const bild = (jetzt) => {
    const ms = Math.min(42, jetzt - vorher); const dt = ms / 16.7; vorher = jetzt;
    const alter = jetzt - start;
    // Altes nur abdunkeln statt loeschen: so ziehen die Funken Schweife.
    x.globalAlpha = 1; x.globalCompositeOperation = 'destination-out';
    x.fillStyle = `rgba(0,0,0,${1 - 0.8 ** dt})`; x.fillRect(0, 0, b, h);
    x.globalCompositeOperation = 'lighter';
    for (const r of raketen) {
      const t = (alter - r.um) / 520;
      if (t < 0 || r.fertig) continue;
      if (t >= 1) { r.fertig = true; r.blitz = 1; platze(r); continue; }
      const hoehe = (s) => h + (r.hoch - h) * (1 - (1 - s) ** 2.2);
      const davor = Math.max(0, t - ms / 520); // Luecken fuellen, damit der Schweif ein Strich ist
      for (let s = 0; s < 14; s += 1) { const q = davor + (t - davor) * (s / 14); male(r.p, r.x + Math.sin(q * 9) * 2, hoehe(q), 4.5, 0.6); }
    }
    for (const r of raketen) if (r.blitz > 0.02) { male(r.p, r.x, r.hoch, 170 * (1.25 - r.blitz * 0.4), r.blitz * 0.34); r.blitz *= 0.8 ** dt; }
    for (let i = funken.length - 1; i >= 0; i -= 1) {
      const f = funken[i];
      f.um += ms;
      if (f.um > f.dauer) { funken.splice(i, 1); continue; }
      f.vx *= 0.955 ** dt; f.vy = f.vy * 0.955 ** dt + f.fall * dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      const rest = 1 - f.um / f.dauer;
      male(f.p, f.x, f.y, f.g * (0.4 + rest * 0.8), Math.min(1, rest * 1.7) * Math.min(1, 0.35 + f.um / 260) * (rest < 0.45 ? 0.55 + Math.random() * 0.45 : 1));
    }
    if ((alter < letzte || funken.length) && c.isConnected) requestAnimationFrame(bild); else c.remove();
  };
  requestAnimationFrame(bild);
}

/** Ganzer Tag erledigt. */
export function feiere(iso, serie) {
  if (document.querySelector('.feier, .klingelt, .medaille')) return;
  const spruch = spruchFuer(iso);
  const svg = svgEl('svg', { viewBox: '0 0 200 200', 'aria-hidden': 'true' });
  svg.append(svgEl('circle', { class: 'kranz', cx: 100, cy: 100, r: 84, pathLength: 100 }), svgEl('path', { class: 'check', d: 'M66 103 L91 127 L136 78', pathLength: 100 }));
  const zu = () => { flaeche.remove(); document.body.classList.remove('fest'); document.removeEventListener('keydown', taste); };
  const taste = (e) => { if (e.key === 'Escape') zu(); };
  const flaeche = el('div', { class: 'feier', role: 'dialog', 'aria-modal': 'true', 'aria-label': spruch.titel }, [
    svg, el('h2', { text: spruch.titel }), el('p', { text: serie > 1 ? `${spruch.text} Das ist Tag ${serie} in Folge.` : spruch.text }), knopf('Weiter', zu),
  ]);
  document.body.append(flaeche);
  document.body.classList.add('fest');
  document.addEventListener('keydown', taste);
  flaeche.querySelector('button').focus({ preventScroll: true });
  setTimeout(() => { fanfare(); konfetti(flaeche); feuerwerk(flaeche); }, 950);
}
