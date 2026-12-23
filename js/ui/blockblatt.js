// Block anlegen, aendern, loeschen - nur fuer einen Tag oder fuer jede Woche.

import { el } from './dom.js';
import { sheet, gruppe, formzeile, feld, chips, segment, schalter, knopf, frage, gruppenTitel } from './bausteine.js';
import { KATEGORIE_SYMBOLE } from './symbole.js';
import { KATEGORIEN, kategorieAbhakbar } from '../daten/kategorien.js';
import { WOCHENTAG_NAMEN } from '../daten/standardplan.js';
import { neuerBlock, pruefeBlock, speichereBlock, loescheBlock, schaffePlatz, sortiereBloecke, neueId } from '../logik/plan.js';
import { istNurSchule, planFuerDatum } from '../logik/freieTage.js';
import { merkePlanAenderung } from '../logik/zustand.js';
import { blockStart, blockEnde, zuText, zuRohText, zuMinuten, wochentagVonIso, minutenImLogischenTag } from '../logik/zeit.js';

/**
 * Wendet eine Aenderung an. umfang 'tag': nur dieses Datum. 'woche': im
 * Wochenplan und in allen schon eingefrorenen Tagen ab heute mit diesem Wochentag.
 * id: der Block, um den es geht. Fehlt er an so einem Tag mit Absicht (Schule in
 * den Ferien, dort geloescht), bleibt dieser Tag, wie er ist.
 */
function wendeAn(app, iso, umfang, id, aendere) {
  const tag = wochentagVonIso(iso);
  let z = app.zustand;
  if (umfang === 'tag') {
    z = { ...z, snapshots: { ...z.snapshots, [iso]: aendere(app.bloecke(iso)) } };
  } else {
    const warImPlan = imWochenplan(app, iso, id);
    const neu = { ...z, plan: { ...z.plan, [tag]: aendere(z.plan[tag] ?? []) } };
    const snapshots = { ...z.snapshots };
    for (const d of Object.keys(snapshots)) {
      if (d < app.heute() || wochentagVonIso(d) !== tag) continue;
      const steht = snapshots[d].some((b) => b.id === id);
      if (steht || (!warImPlan && planFuerDatum(neu, d).some((b) => b.id === id))) snapshots[d] = aendere(snapshots[d]);
    }
    z = merkePlanAenderung({ ...neu, snapshots });
  }
  app.setze(z);
}

const umfangWahl = (iso, wert, fn) => segment([{ wert: 'tag', name: 'Nur dieser Tag' }, { wert: 'woche', name: `Jeden ${WOCHENTAG_NAMEN[wochentagVonIso(iso)]}` }], wert, fn);

/** Steht der Block im Wochenplan oder nur an diesem einen Tag? */
const imWochenplan = (app, iso, id) => (app.zustand.plan[wochentagVonIso(iso)] ?? []).some((b) => b.id === id);

export function loescheBlockMitFrage(app, iso, block, { jedeWoche = false, danach } = {}) {
  const weg = (umfang) => () => { wendeAn(app, iso, umfang, block.id, (l) => loescheBlock({ x: l }, 'x', block.id).x); danach?.(); app.toast(`„${block.titel}“ gelöscht`); };
  const immer = { text: `Jeden ${WOCHENTAG_NAMEN[wochentagVonIso(iso)]}`, klasse: 'gefahr', fn: weg('woche') };
  if (jedeWoche) { frage(`„${block.titel}“ löschen?`, 'Der Block verschwindet aus deinem Wochenplan.', [immer, { text: 'Behalten' }]); return; }
  if (!imWochenplan(app, iso, block.id)) { weg('tag')(); return; }
  app.zeichne(); // die weggewischte Zeile kommt zurueck, bis entschieden ist
  frage(`„${block.titel}“ löschen?`, 'Der Block steht in deinem Wochenplan.', [
    { text: 'Nur an diesem Tag', fn: weg('tag') },
    immer,
    { text: 'Behalten' },
  ]);
}

/** jedeWoche: gilt immer fuer den Wochenplan (Aufruf aus "Wochenplan"). danach: laeuft nach jeder Aenderung. */
export function blockBlatt(app, iso, block, { jedeWoche = false, danach } = {}) {
  const neu = !block;
  const alle = jedeWoche ? app.zustand.plan[wochentagVonIso(iso)] ?? [] : app.bloecke(iso);
  const b = block ? { ...block } : neuerBlock({ ...freierPlatz(app, iso, alle), kategorie: 'schule', titel: '' });
  let umfang = jedeWoche || (!neu && imWochenplan(app, iso, b.id)) ? 'woche' : 'tag';
  let schliesse = () => {};
  let abhakbarSelbst = !neu;

  const titel = feld({ value: b.titel, placeholder: 'Was steht an?', klasse: 'gross', maxlength: 60, 'aria-label': 'Titel' });
  const start = feld({ type: 'time', value: zuText(zuMinuten(b.start)) });
  const ende = feld({ type: 'time', value: zuText(zuMinuten(b.ende)) });
  const notiz = feld({ value: b.notiz, placeholder: 'Notiz', maxlength: 120, 'aria-label': 'Notiz' });
  const fehler = el('p', { class: 'fehler', role: 'alert', hidden: true });
  const abhakbar = schalter({ an: b.abhakbar, name: 'Abhakbar', beiWechsel: (an) => { b.abhakbar = an; abhakbarSelbst = true; } });
  const erinnerung = schalter({ an: b.erinnerung, name: 'Kalender-Erinnerung', beiWechsel: (an) => { b.erinnerung = an; } });
  const nurSchule = schalter({ an: istNurSchule(b, alle), name: 'Nur an Schultagen', beiWechsel: (an) => { b.nurSchule = an; } });

  // Wer den Start verschiebt, will meist die Dauer behalten.
  let vorher = start.value;
  start.addEventListener('change', () => {
    if (!start.value || !ende.value) return;
    const dauer = (zuMinuten(ende.value) - zuMinuten(vorher) + 1440) % 1440;
    ende.value = zuText(zuMinuten(start.value) + dauer);
    vorher = start.value;
  });

  const sichern = () => {
    const melde = (text) => { fehler.textContent = text; fehler.hidden = false; fehler.scrollIntoView({ block: 'nearest' }); return false; };
    if (!start.value || !ende.value) return melde('Trag Start und Ende ein.');
    // Der Tag geht bis 05:00 am naechsten Morgen, 00:30 gehoert also noch dazu.
    let s = zuMinuten(start.value); let e = zuMinuten(ende.value);
    if (s < 300) s += 1440;
    while (e <= s) e += 1440;
    const fertig = { ...b, titel: titel.value.trim(), notiz: notiz.value.trim(), start: zuRohText(s), ende: zuRohText(e) };
    const andere = umfang === 'woche' ? app.zustand.plan[wochentagVonIso(iso)] ?? [] : alle;
    const falsch = pruefeBlock(fertig, []);
    if (falsch) return melde(falsch);
    const speichere = () => {
      wendeAn(app, iso, umfang, fertig.id, (l) => speichereBlock({ x: schaffePlatz(l, fertig) }, 'x', fertig).x);
      danach?.();
      app.toast(neu ? 'Block hinzugefügt' : 'Gesichert');
    };
    const belegt = pruefeBlock(fertig, andere);
    if (belegt) { // der Tag ist meist voll: dann rueckt das andere zur Seite
      frage('Platz machen?', `${belegt} Was dort steht, wird gekürzt oder entfernt.`, [{ text: 'Platz machen', klasse: '', fn: () => { speichere(); schliesse(); } }, { text: 'Zurück' }]);
      return false;
    }
    speichere();
    return true;
  };

  schliesse = sheet(neu ? 'Neuer Block' : 'Block ändern', (zu) => [
    gruppe([el('div', { class: 'zeile' }, [titel])]),
    el('div', {}, [gruppe([formzeile('Start', start), formzeile('Ende', ende), el('div', { class: 'zeile' }, [notiz])]), fehler]),
    el('div', {}, [gruppenTitel('Art'), chips(Object.entries(KATEGORIEN).map(([wert, k]) => ({ wert, name: k.kurz, symbol: KATEGORIE_SYMBOLE[wert] })), b.kategorie, (k) => {
      b.kategorie = k;
      if (!abhakbarSelbst) { b.abhakbar = kategorieAbhakbar(k); abhakbar.setze(b.abhakbar); }
    })]),
    gruppe([formzeile('Zum Abhaken', abhakbar), formzeile('Nur an Schultagen', nurSchule), formzeile('Kalender-Erinnerung', erinnerung)]),
    jedeWoche ? null : el('div', {}, [gruppenTitel('Gilt für'), umfangWahl(iso, umfang, (w) => { umfang = w; })]),
    neu ? null : knopf('Block löschen', () => { zu(); setTimeout(() => loescheBlockMitFrage(app, iso, block, { jedeWoche, danach }), 300); }, 'gefahr'),
  ], { sichern });
  if (neu) setTimeout(() => titel.focus(), 350);
}

/** Schlaegt die naechste freie Luecke vor (heute ab jetzt, sonst ab morgens). */
function freierPlatz(app, iso, alle) {
  const ab = iso === app.heute() ? Math.ceil(minutenImLogischenTag(app.jetzt()) / 15) * 15 : 480;
  let s = Math.max(300, ab);
  for (const b of sortiereBloecke(alle)) if (blockEnde(b) > s && blockStart(b) < s + 30) s = blockEnde(b);
  if (s > 1710) s = Math.max(300, ab);
  return { id: neueId(), start: zuRohText(s), ende: zuRohText(s + 30) };
}
