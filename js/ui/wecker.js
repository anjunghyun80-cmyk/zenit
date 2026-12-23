// Alles, was klingelt: der automatische Timer des laufenden Blocks (klingelt
// kurz vor dem Ende) und der selbst gestellte Timer. Beide laufen auf jeder Seite.

import { el } from './dom.js';
import { icon } from './icons.js';
import { knopf } from './bausteine.js';
import { starteKlingeln, stoppeKlingeln } from './ton.js';
import { laufenderTimer, sollKlingeln, countdownText, uhrzeitText } from '../logik/timer.js';
import { istErledigt, setzeErledigt } from '../logik/zustand.js';
import { zuText, blockStart } from '../logik/zeit.js';
import { merke, erinnere } from '../speicher.js';

const stumm = new Set();
const geklingelt = new Set(erinnere('geklingelt', []));
let offen = null;
let wachSperre = null;

// ---------------------------------------------------------------------------
// Der selbst gestellte Timer. Gespeichert wird nur, wann er endet - so laeuft
// er auch nach einem Neustart der App richtig weiter.
//   { dauer, endeUm }  laeuft   |   { dauer, rest }  angehalten   |   null
// ---------------------------------------------------------------------------

let eigener = erinnere('timer', null);
const setzeEigenen = (neu) => { eigener = neu; merke('timer', neu); };

export const eigenerTimer = () => eigener;
export const starteTimer = (ms) => setzeEigenen({ dauer: ms, endeUm: Date.now() + ms });
export const haltTimer = () => setzeEigenen({ dauer: eigener.dauer, rest: Math.max(0, eigener.endeUm - Date.now()) });
export const weiterTimer = () => setzeEigenen({ dauer: eigener.dauer, endeUm: Date.now() + eigener.rest });
export const loescheTimer = () => setzeEigenen(null);

/** Text fuer die kleine Insel - oder null, wenn kein Timer laeuft. */
export function inselText(jetzt) {
  return eigener?.endeUm && eigener.endeUm > jetzt.getTime() ? countdownText(eigener.endeUm - jetzt.getTime()) : null;
}

// ---------------------------------------------------------------------------
// Der Timer des laufenden Blocks
// ---------------------------------------------------------------------------

export function aktuellerTimer(app, jetzt = app.jetzt()) {
  const e = app.zustand.einstellungen;
  return e.timerAn ? laufenderTimer(app.bloecke, jetzt, { vorlaufMinuten: e.timerVorlauf }) : null;
}
export const istStumm = (schluessel) => stumm.has(schluessel);
export const schalteStumm = (schluessel) => { if (!stumm.delete(schluessel)) stumm.add(schluessel); };

/** Jede Sekunde: Ist es Zeit zu klingeln? */
export function pruefeWecker(app, jetzt) {
  if (offen) { offen.tick(jetzt); return; }
  if (eigener?.endeUm && jetzt.getTime() >= eigener.endeUm) {
    const { dauer, endeUm } = eigener;
    setzeEigenen(null);
    if (app.seite === 'timer') app.zeichne();
    // Lag das Ende laenger zurueck (App war zu), reicht ein leiser Hinweis.
    if (jetzt.getTime() - endeUm > 600000) { app.toast(`Dein Timer war um ${uhrzeitText(endeUm)} fertig.`, 4500); return; }
    klingle({ titel: 'Zeit ist um', gross: countdownText(dauer), text: 'Dein Timer ist fertig.', knoepfe: [['Nochmal', () => { starteTimer(dauer); if (app.seite === 'timer') app.zeichne(); }]] });
    return;
  }
  const t = aktuellerTimer(app, jetzt);
  if (!sollKlingeln(t, jetzt.getTime(), new Set([...geklingelt, ...stumm]))) return;
  geklingelt.add(t.schluessel);
  merke('geklingelt', [...geklingelt].slice(-40));
  const darf = t.block.abhakbar && !istErledigt(app.zustand, t.tag, t.block.id);
  klingle({
    titel: t.block.titel, bis: t.endeUm,
    text: `Ist um ${uhrzeitText(t.endeUm)} Uhr vorbei.${t.naechster ? ` Danach: ${t.naechster.titel} um ${zuText(blockStart(t.naechster))}.` : ''}`,
    knoepfe: darf ? [['Erledigt', () => { app.setze(setzeErledigt(app.zustand, t.tag, t.block.id, true)); app.toast(`${t.block.titel} erledigt`); }]] : [],
  });
}

function klingle({ titel, gross, bis, text, knoepfe }) {
  starteKlingeln();
  const vorher = document.activeElement;
  const zu = () => { stoppeKlingeln(); overlay.remove(); offen = null; if (!document.querySelector('.blende')) document.body.classList.remove('fest'); vorher?.focus?.({ preventScroll: true }); };
  const rest = el('div', { class: 'rest', text: gross ?? countdownText(bis - Date.now()) });
  const overlay = el('div', { class: 'klingelt', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': titel }, [
    el('div', { class: 'glocke' }, [icon('glocke', 44)]), rest, el('h2', { text: titel }), el('p', { text }),
    el('div', { class: 'unten' }, [knopf('Stopp', zu), ...knoepfe.map(([name, fn]) => knopf(name, () => { zu(); fn(); }, 'zweit'))]),
  ]);
  offen = { tick: (jetzt) => { if (bis) rest.textContent = countdownText(bis - jetzt.getTime()); } };
  document.body.classList.add('fest');
  document.body.append(overlay);
  overlay.querySelector('button').focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------
// Bildschirm anlassen
// ---------------------------------------------------------------------------

export const wachBleibenMoeglich = () => 'wakeLock' in navigator;
export async function setzeWachBleiben(an) {
  if (!wachBleibenMoeglich()) return;
  try {
    if (!an) { await wachSperre?.release(); wachSperre = null; return; }
    if (wachSperre || document.visibilityState !== 'visible') return;
    wachSperre = await navigator.wakeLock.request('screen');
    wachSperre.addEventListener('release', () => { wachSperre = null; });
  } catch { wachSperre = null; }
}
