// Die ganze Woche auf einen Blick: Tag waehlen, Block antippen, aendern. Hier
// stehen immer alle Bloecke, auch die Schule in den Ferien. Dazu das Blatt, das
// kommt, wenn die eigene Woche per QR-Code geoeffnet wurde.

import { el } from './dom.js';
import { sheet, gruppe, zeile, chips, pille, knopf, fuss, gruppenTitel } from './bausteine.js';
import { blockBlatt } from './blockblatt.js';
import { WOCHENTAGE, WOCHENTAG_NAMEN, WOCHENTAG_KURZ } from '../daten/standardplan.js';
import { kopiereAufTage } from '../logik/plan.js';
import { frischeHeuteAuf } from '../logik/snapshot.js';
import { merkePlanAenderung } from '../logik/zustand.js';
import { blockStart, blockEnde, zuText, wochentagVonIso, tagVerschieben } from '../logik/zeit.js';
import { istStandalone } from '../dateien.js';
import { merke, erinnere } from '../speicher.js';
import { istBeispielwoche } from '../logik/woche.js';

/** Das naechste Datum mit diesem Wochentag, ab heute. */
function datumFuer(app, tag) {
  let iso = app.heute();
  while (wochentagVonIso(iso) !== tag) iso = tagVerschieben(iso, 1);
  return iso;
}

export function wochenplan(app) {
  let tag = wochentagVonIso(app.heute());
  const liste = el('div', { class: 'wochenliste' });
  const oeffne = (b) => blockBlatt(app, datumFuer(app, tag), b, { jedeWoche: true, danach: zeichne });
  const zeichne = () => {
    const alle = app.zustand.plan[tag] ?? [];
    liste.replaceChildren(
      ...(alle.length ? [gruppe(alle.map((b) => {
        const z = zeile({ titel: b.titel, pfeil: true, onclick: () => oeffne(b) });
        z.prepend(el('span', { class: 'uhr' }, [el('b', { text: zuText(blockStart(b)) }), el('span', { text: zuText(blockEnde(b)) })]));
        return z;
      }))] : []),
      el('div', { class: 'mitte' }, [
        pille('Block', () => oeffne(null), { symbol: 'plus', klasse: 'voll' }),
        alle.length ? pille('Tag kopieren', () => kopiere(app, tag)) : null,
      ]),
    );
  };
  zeichne();
  const wahl = chips(WOCHENTAGE.map((t) => ({ wert: t, name: WOCHENTAG_KURZ[t], lang: WOCHENTAG_NAMEN[t] })), tag, (t) => { tag = t; zeichne(); liste.closest('.sheet-inhalt').scrollTop = 0; }, { klasse: 'tagwahl' });
  sheet('Wochenplan', () => [el('div', { class: 'klebt' }, [wahl]), liste]);
}

function kopiere(app, von) {
  let ziele = [];
  const los = knopf('Tage ersetzen', () => {
    if (!ziele.length) { app.toast('Wähl erst einen Tag aus'); return; }
    const plan = kopiereAufTage(app.zustand.plan, app.zustand.plan[von], ziele);
    const neu = merkePlanAenderung({ ...app.zustand, plan });
    app.setze(ziele.includes(wochentagVonIso(app.heute())) ? frischeHeuteAuf(neu, app.heute()) : neu);
    schliesse();
    app.toast(`${WOCHENTAG_NAMEN[von]} kopiert`);
  });
  const schliesse = sheet(`${WOCHENTAG_NAMEN[von]} kopieren`, () => [
    el('div', {}, [gruppenTitel('Auf diese Tage'), chips(WOCHENTAGE.filter((t) => t !== von).map((t) => ({ wert: t, name: WOCHENTAG_NAMEN[t] })), [], (w) => { ziele = w; }, { mehrfach: true })]),
    el('div', {}, [los, fuss('Was dort zur gleichen Zeit steht, wird ersetzt.')]),
  ]);
}

/** Nach dem Oeffnen des QR-Codes. geaendert: so viele Bloecke haben gerade ihren echten Titel bekommen. */
export function wocheIstDa(app, geaendert) {
  merke('begruesst', '1');
  const amHandy = matchMedia('(pointer: coarse)').matches;
  if (istStandalone() || !amHandy) {
    // Am Handy braucht der Home-Bildschirm den ganzen Link, am PC stoert er nur.
    if (!amHandy) history.replaceState(null, '', location.pathname + location.search);
    if (geaendert) app.toast('Deine Woche aus „Mein Tag“ ist drin', 3600);
    return;
  }
  const link = location.href;
  sheet('Deine Woche ist da', (zu) => [
    el('p', { class: 'leise mitte', text: 'Alle 7 Tage aus „Mein Tag“ stehen jetzt in Zenit.' }),
    el('div', {}, [gruppenTitel('Zenit als App'), gruppe([
      zeile({ symbol: 'hoch', titel: 'Auf Teilen tippen' }),
      zeile({ symbol: 'plus', titel: 'Zum Home-Bildschirm' }),
    ]), fuss('Deine Woche kommt dabei mit.')]),
    el('div', {}, [gruppenTitel('Zenit ist schon auf dem Home-Bildschirm?'),
      knopf('Woche kopieren', async () => {
        try { await navigator.clipboard.writeText(link); app.toast('Kopiert. Weiter in der Zenit-App.', 3600); } catch { app.toast('Kopieren hat nicht geklappt'); }
      }, 'zweit'),
      fuss('Dann Zenit vom Home-Bildschirm öffnen und dort auf „Meine Woche einfügen“ tippen.')]),
    knopf('Fertig', zu),
  ]);
}

/**
 * Die App auf dem Home-Bildschirm hat einen eigenen Speicher und kennt die Woche aus Safari nicht.
 * Steht hier noch der Beispielplan, holt diese Karte die eigene Woche mit einem Tipp. Sonst null.
 */
export function wocheFehlt(app) {
  if (!istStandalone() || erinnere('ohneWoche') || !istBeispielwoche(app.zustand.plan)) return null;
  return el('div', { class: 'auf' }, [gruppe([
    zeile({ symbol: 'liste', titel: 'Meine Woche einfügen', unter: 'Hier steht noch der Beispielplan', pfeil: true, onclick: () => holeWoche(app) }),
  ])]);
}

function holeWoche(app) {
  const schritt = (nr, titel) => el('div', { class: 'zeile' }, [el('span', { class: 'nummer', text: String(nr), 'aria-hidden': 'true' }), el('span', { class: 'zeile-text' }, [el('b', { text: titel })])]);
  sheet('Meine Woche', (zu) => [
    gruppe([schritt(1, 'Mit der Kamera den QR-Code mit deiner Woche scannen'), schritt(2, 'Dort auf „Woche kopieren“ tippen'), schritt(3, 'Hierher zurück und einfügen')]),
    el('div', {}, [
      knopf('Einfügen', async () => { if (await fuegeWocheEin(app)) zu(); }, '', 'runter'),
      el('div', { style: { marginTop: '8px' } }, [knopf('Beim Beispielplan bleiben', () => { merke('ohneWoche', '1'); zu(); app.zeichne(); }, 'zweit')]),
      fuss('Fragt das iPhone nach, tipp auf „Einsetzen“.'),
    ]),
  ]);
}

/** Holt die kopierte Woche aus der Zwischenablage. @returns {Promise<boolean>} */
export async function fuegeWocheEin(app) {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch { app.toast('Zenit darf nicht einfügen. Tipp nochmal und dann auf „Einsetzen“.', 3600); return false; }
  const geaendert = app.nimmWoche(text);
  if (geaendert === null) { app.toast('Es ist keine Woche kopiert', 3000); return false; }
  app.toast(geaendert ? 'Deine Woche ist drin' : 'Deine Woche steht schon drin', 3000);
  return true;
}
