// Welcher Knopf klingt wie? Ein einziger Horcher fuer die ganze App: Er schaut, was
// angetippt wurde und wo es steht, und spielt den passenden Klang aus ton.js.

import { klang } from './ton.js';

const stelle = (k) => [...k.parentElement.children].filter((x) => x.tagName === k.tagName).indexOf(k);
const symbol = (k) => k.querySelector('svg')?.dataset.n;

/** Knoepfe mit Symbol klingen nach dem, was sie tun. */
const SYMBOL = {
  plus: ['neu'], kreuz: ['zu'], haken: ['sichern'], links: ['blaettern', -1], rechts: ['blaettern', 1], zahnrad: ['einstellung'],
  liste: ['auf'], korb: ['weg'], flamme: ['flamme'], runter: ['neu'], mikro: [null], rueckgaengig: ['zurueck'],
};

/** Von oben nach unten, der erste Treffer zaehlt. [Auswahl, (Knopf) => [Klang, n]] */
const REGELN = [
  ['.sprich, .mikro', () => [null]], // der Assistent klingt selbst
  ['.tab', (k) => [k.dataset.seite]],
  ['.segment button', (k) => ['wahl', stelle(k)]],
  ['.kt, .jahr button', (k) => ['tag', stelle(k) % 7]],
  ['.streifen button, .tagwahl .chip', (k) => ['tag', stelle(k)]],
  ['.farbwahl button', (k) => ['farbe', stelle(k)]],
  ['.teilkopf, .radzeile .formzeile', (k) => [k.getAttribute('aria-expanded') === 'true' ? 'klappeZu' : 'klappeAuf']],
  ['.knopf.gefahr, .wisch-weg', () => ['weg']],
  ['.kreis.los', () => ['start']],
  ['.kreis.halt', () => ['halt']],
  ['.kreis', (k) => [k.textContent.startsWith('Runde') ? 'runde' : 'zurueck']],
  ['.drauf, .jahrkarte, .kachel', () => ['karte']],
  ['.rund, .pille', (k) => SYMBOL[symbol(k)] ?? ['kapsel', stelle(k)]],
  ['.chip', (k) => ['kapsel', stelle(k) % 8]],
  ['.zeile', () => ['auf']],
  ['.knopf', () => ['sichern']],
];

export function klangFuer(k) {
  for (const [auswahl, was] of REGELN) if (k.matches(auswahl)) return was(k);
  return ['klick'];
}

export function starteKlaenge() {
  document.addEventListener('click', (e) => {
    const k = e.target.closest?.('button, .tippbar');
    if (!k || k.disabled || e.target.closest('.schalter')) return; // der Schalter klingt selbst: erledigt oder zurueck
    const [name, n] = klangFuer(k);
    if (name) klang(name, n);
  }, { capture: true, passive: true });
}
