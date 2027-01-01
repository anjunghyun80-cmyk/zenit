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
let wachSperre = null; let wachFragt = false; let wachPause = 0;

// ---------------------------------------------------------------------------
// Der selbst gestellte Timer. Gespeichert wird nur, wann er endet - so laeuft
// er auch nach einem Neustart der App richtig weiter.
//   { dauer, endeUm }  laeuft   |   { dauer, rest }  angehalten   |   null
// ---------------------------------------------------------------------------

let eigener = erinnere('timer', null);
let beiWechsel = () => {};
/** fn laeuft, sobald der eigene Timer startet, haelt oder endet. */
export const beiTimerWechsel = (fn) => { beiWechsel = fn; };
const setzeEigenen = (neu) => { eigener = neu; merke('timer', neu); wachPause = 0; beiWechsel(); };

export const eigenerTimer = () => eigener;
export const starteTimer = (ms) => setzeEigenen({ dauer: ms, endeUm: Date.now() + ms });
export const haltTimer = () => setzeEigenen({ dauer: eigener.dauer, rest: Math.max(0, eigener.endeUm - Date.now()) });
export const weiterTimer = () => setzeEigenen({ dauer: eigener.dauer, endeUm: Date.now() + eigener.rest });
export const loescheTimer = () => setzeEigenen(null);
/** Aendert die Restzeit, waehrend er laeuft oder angehalten ist. */
export const stelleTimer = (ms) => setzeEigenen({ dauer: Math.max(eigener.dauer, ms), ...(eigener.endeUm ? { endeUm: Date.now() + ms } : { rest: ms }) });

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
  pflegeWach(app);
  if (offen) { offen.tick(jetzt); return; }
  if (eigener?.endeUm && jetzt.getTime() >= eigener.endeUm) {
    const { dauer, endeUm } = eigener;
    setzeEigenen(null);
    const frische = () => { if (app.seite === 'timer') app.zeichne(); };
    // Lag das Ende laenger zurueck (App war zu), reicht ein leiser Hinweis.
    if (jetzt.getTime() - endeUm > 600000) { frische(); app.toast(`Dein Timer war um ${uhrzeitText(endeUm)} fertig.`, 4500); return; }
    klingle({ titel: 'Zeit ist um', gross: countdownText(dauer), text: 'Dein Timer ist fertig.', knoepfe: [['Nochmal', () => { starteTimer(dauer); frische(); }]] });
    frische();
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
/** Haelt den Bildschirm an, solange ein eigener Timer laeuft oder es in den Einstellungen so steht. */
export async function pflegeWach(app) {
  if (!wachBleibenMoeglich()) return;
  const soll = app.zustand.einstellungen.wachBleiben || Boolean(offen) || eigener?.endeUm > Date.now();
  if (!soll) { const alt = wachSperre; wachSperre = null; alt?.release().catch(() => {}); return; }
  if (wachSperre || wachFragt || Date.now() < wachPause || document.visibilityState !== 'visible') return;
  wachFragt = true;
  try {
    const neu = await navigator.wakeLock.request('screen');
    neu.addEventListener('release', () => { if (wachSperre === neu) wachSperre = null; });
    wachSperre = neu;
  } catch { wachPause = Date.now() + 15000; } // z. B. Stromsparmodus: spaeter nochmal
  wachFragt = false;
}
