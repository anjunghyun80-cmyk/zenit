// Wie sich die App am iPhone anfuehlt:
//  - ruck:     ein kurzer, spuerbarer Klick
//  - fuehlbar: legt einen echten iPhone-Schalter unsichtbar auf einen Knopf
//  - jeder Knopf springt beim Loslassen kurz auf
//  - Doppeltippen und Aufziehen vergroessern nichts, wie in einer echten App
//
// Webseiten duerfen das iPhone nicht direkt vibrieren lassen. Nur der Schalter von
// Apple (Attribut "switch") gibt von selbst einen Ruck, wenn man ihn antippt. Bis iOS
// 26.4 reicht es, ihn aus dem Code heraus umzulegen, danach muss ihn der Finger selbst
// treffen. Deshalb gibt es beide Wege.

import { el, amHandy, wenigerBewegung } from './dom.js';

const kannRuck = 'switch' in HTMLInputElement.prototype;

export function ruck() {
  if (!kannRuck) return;
  const k = el('label', { 'aria-hidden': 'true', style: { display: 'none' } }, [el('input', { type: 'checkbox', switch: true })]);
  document.head.append(k);
  k.click();
  k.remove();
}

/** Derselbe Ruck fuer das Drehrad: Dort kommt er viele Male je Sekunde, deshalb bleibt der Schalter stehen. */
let rastschalter = null;
export function rastruck() {
  if (!kannRuck) return;
  if (!rastschalter) { rastschalter = el('label', { 'aria-hidden': 'true', style: { display: 'none' } }, [el('input', { type: 'checkbox', switch: true })]); document.head.append(rastschalter); }
  rastschalter.click();
}

/** Nur fuer Knoepfe, von denen aus niemand scrollt: Der Schalter schluckt sonst das Scrollen. */
export function fuehlbar(knopf) {
  if (kannRuck) knopf.append(el('input', { type: 'checkbox', switch: true, class: 'ruck', tabindex: '-1', 'aria-hidden': 'true' }));
  return knopf;
}

const SPRINGT = '.rund, .pille, .knopf, .chip, .kreis, .kachel, .jahrkarte, .streifen button, .regal button, .farbwahl button';

function springe(k) {
  const ziel = k.closest(SPRINGT);
  if (!ziel || wenigerBewegung()) return;
  const gross = ziel.matches('.kachel, .jahrkarte, .knopf');
  ziel.animate({ scale: gross ? ['.965', '1.018', '1'] : ['.88', '1.09', '1'] }, { duration: 360, easing: 'cubic-bezier(.3,.6,.3,1)' });
}

export function starteGefuehl() {
  if (!amHandy) return;
  document.addEventListener('click', (e) => {
    const k = e.isTrusted ? e.target.closest?.('button, .tippbar') : null;
    if (!k || k.disabled || e.target.closest('.schalter')) return; // der Schalter hat seinen eigenen Ruck
    if (!e.target.matches('.ruck')) ruck();
    springe(k);
  }, { capture: true, passive: true });

  // Sonst zeigt Safari beim Antippen nie den gedrueckten Zustand (:active).
  document.addEventListener('touchstart', () => {}, { passive: true });

  for (const art of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(art, (e) => e.preventDefault(), { passive: false });
  let vorher = -1000;
  document.addEventListener('touchend', (e) => {
    const schnell = e.timeStamp - vorher < 350;
    vorher = e.timeStamp;
    if (schnell && e.cancelable && !e.target.closest?.('button, input, textarea, label, .tippbar, .rad')) e.preventDefault();
  }, { passive: false });
}
