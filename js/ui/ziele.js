// Die Ziele-Seite mit zwei Ansichten:
//   menue - Jahresziele als Kartenstapel (2026, 2027 ...) und die 3 Tagesziele
//   jahr  - die Ziele eines Jahres, gross, weil sie das Wichtigste sind

import { el } from './dom.js';
import { icon } from './icons.js';
import { schalter, gruppe, zeile, rund, pille, sheet, feld, formzeile, chips, segment, knopf, frage, gruppenTitel, titelzeile, abschnitt, ring, beiWischen } from './bausteine.js';
import { BEREICH_SYMBOLE } from './symbole.js';
import { konfetti, feuerwerk } from './feier.js';
import { klick } from './ton.js';
import { rolle, lasseKommen, zaehleHoch } from './leben.js';
import { zahlrad, radzeile } from './rad.js';
import { tagesKontext, tagesziele } from './heute.js';
import { BEREICHE, zieleImJahr, neuesJahresziel, pruefeJahresziel, speichereJahresziel, loescheJahresziel, schalteSchritt, setzeStand, schalteJahresziel, verschiebeJahresziel, fortschritt, jahresFortschritt, jahresLage, jahresAuswahl } from '../logik/jahresziele.js';
import { neueId } from '../logik/plan.js';

const ZAHL = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const zahl = (n) => ZAHL.format(Number(n));
/** Kilometer und Aehnliches zaehlt man mit einer Stelle nach dem Komma, Buecher nicht. */
const mitKomma = (einheit, ...werte) => /^(km|kg|l|liter|std|stunden)$/i.test(String(einheit).trim()) || werte.some((w) => Number(w) % 1 !== 0);

export function seiteZiele(app) {
  return app.zieleAnsicht === 'jahr' ? jahresseite(app) : menue(app);
}

// ---------------------------------------------------------------------------
// Das Menue
// ---------------------------------------------------------------------------

function wannText(jahr, heute) {
  const lage = jahresLage(jahr, heute);
  if (lage.tageBisStart > 0) return lage.tageBisStart === 1 ? 'Startet morgen' : `Startet in ${lage.tageBisStart} Tagen`;
  if (lage.tageUebrig > 0) return lage.tageUebrig === 1 ? 'Letzter Tag' : `Noch ${lage.tageUebrig} Tage`;
  return 'Vorbei';
}
const standText = (f) => (f.anzahl ? `${f.geschafft} von ${f.anzahl} geschafft` : 'Noch kein Ziel');

function menue(app) {
  const heute = app.heute();
  const jahre = jahresAuswahl(app.zustand, heute);

  const karten = jahre.map((j, i) => {
    const f = jahresFortschritt(app.zustand, j);
    const karte = el('button', { class: `jahrkarte ${heute.startsWith(String(j)) ? 'dieses' : ''}`, type: 'button', dataset: { jahr: j }, style: { '--k': String(i) }, 'aria-label': `Jahresziele ${j}: ${standText(f)}`, onclick: () => {
      klick();
      app.oeffneJahr(j, karte);
    } }, [
      el('b', { text: String(j) }),
      el('span', { text: standText(f) }),
      f.anzahl ? ring(f.anteil, { groesse: 40, dicke: 3.8 }) : null,
    ]);
    return karte;
  });
  const jahresziele = abschnitt('Jahresziele', el('nav', { class: 'stapel', 'aria-label': 'Jahr wählen' }, karten));

  return el('div', {}, [
    titelzeile('Ziele'),
    el('div', { class: 'spalten' }, [
      el('div', { class: 'spalte' }, [jahresziele]),
      el('div', { class: 'spalte' }, [tagesziele(tagesKontext(app, heute))]),
    ]),
  ]);
}

// ---------------------------------------------------------------------------
// Ein Jahr
// ---------------------------------------------------------------------------

function jahresseite(app) {
  const heute = app.heute();
  const jahre = [...new Set([...jahresAuswahl(app.zustand, heute), app.jahr])].sort((a, b) => a - b);

  const ziffern = el('div', { class: 'jahreszahl', role: 'img' });
  const leiste = el('i');
  const stand = el('span');
  const wann = el('span');
  const liste = el('div', { class: 'spalte' });
  const frische = () => {
    const f = jahresFortschritt(app.zustand, app.jahr);
    leiste.style.setProperty('--p', `${Math.round(f.anteil * 100)}%`);
    stand.textContent = standText(f);
  };

  const zeige = (von = null) => {
    const jahr = app.jahr;
    rolle(ziffern, String(jahr));
    const lage = jahresLage(jahr, heute);
    wann.textContent = lage.tageBisStart > 0 || lage.tageUebrig <= 0 ? wannText(jahr, heute) : `Tag ${lage.tageVorbei + 1} von ${lage.tageGesamt}`;
    frische();
    const alle = zieleImJahr(app.zustand, jahr);
    liste.replaceChildren(...(alle.length
      ? alle.map((z) => zielKarte(app, jahr, z, frische))
      : [leererZustand(app, jahr)]));
    if (von) { lasseKommen(liste, von); zaehleHoch(ziffern); }
  };
  const wechsle = (jahr) => {
    if (jahr === app.jahr || !jahre.includes(jahr)) return;
    const von = jahr > app.jahr ? 'rechts' : 'links';
    app.jahr = jahr;
    zeige(von);
  };

  const wahl = segment(jahre.map((j) => ({ wert: j, name: String(j) })), app.jahr, wechsle);
  wahl.classList.toggle('viele', jahre.length > 5);
  const held = el('header', { class: 'held neig' }, [ziffern, el('div', { class: 'balken' }, [leiste]), el('div', { class: 'jahresinfo' }, [stand, wann])]);
  beiWischen(held, (r) => wahl.querySelector(`[data-wert="${app.jahr + r}"]`)?.click());
  zeige();

  return el('div', {}, [
    titelzeile('Jahresziele', null, rund('plus', 'Neues Ziel', () => zielBlatt(app, app.jahr, null), 'voll'), app.schliesseJahr),
    wahl,
    el('div', { class: 'spalten' }, [el('div', { class: 'spalte' }, [el('div', { class: 'auf' }, [held])]), liste]),
  ]);
}

function leererZustand(app, jahr) {
  const ideen = [
    { titel: 'Notenschnitt verbessern', bereich: 'schule', schritte: ['Jede Woche wiederholen', 'Vor jeder Arbeit 5 Tage lernen'] },
    { titel: '300 km laufen', bereich: 'sport', art: 'zahl', ziel: 300, einheit: 'km' },
    { titel: '12 Bücher lesen', bereich: 'kopf', art: 'zahl', ziel: 12, einheit: 'Bücher' },
    { titel: 'Eigenes Geld verdienen', bereich: 'business', art: 'zahl', ziel: 1000, einheit: '€' },
  ];
  return el('div', { class: 'leer auf' }, [
    el('h2', { text: `Was soll ${jahr} passieren?` }),
    el('div', { class: 'chips' }, ideen.map((i) => el('button', { class: 'chip', type: 'button', text: i.titel, onclick: () => zielBlatt(app, jahr, null, { ...i, schritte: (i.schritte ?? []).map((text) => ({ id: neueId(), text, erledigt: false })) }) }))),
    knopf('Eigenes Ziel', () => zielBlatt(app, jahr, null), '', 'plus'),
  ]);
}

function zielKarte(app, jahr, ziel, frischeKopf) {
  const holen = () => zieleImJahr(app.zustand, jahr).find((z) => z.id === ziel.id);
  const balken = el('i');
  const karte = el('article', { class: 'ziel auf' });
  let warFertig = fortschritt(ziel) >= 1;

  const geaendert = (neu) => {
    app.setze(neu, { still: true });
    const z = holen();
    const f = fortschritt(z);
    balken.style.setProperty('--p', `${Math.round(f * 100)}%`);
    ganz.setze(f >= 1);
    karte.classList.toggle('fertig', f >= 1);
    if (menge) menge.firstChild.textContent = zahl(z.stand);
    if (f >= 1 && !warFertig) { konfetti(); feuerwerk(); app.toast('Jahresziel geschafft!'); }
    warFertig = f >= 1;
    frischeKopf();
  };

  const ganz = schalter({ an: warFertig, name: `${ziel.titel} geschafft`, beiWechsel: (an) => {
    const z = holen();
    if (Boolean(z.erledigt) !== an) geaendert(schalteJahresziel(app.zustand, jahr, ziel.id));
    else geaendert(app.zustand);
  } });

  let menge = null;
  const teile = [];
  if (ziel.art === 'zahl') {
    menge = el('div', {}, [el('span', { text: zahl(ziel.stand) }), el('small', { text: ` von ${zahl(ziel.ziel)} ${ziel.einheit}` })]);
    teile.push(el('div', { class: 'ziel-stand' }, [
      menge,
      rund('minus', 'Etwas abziehen', () => mengeBlatt(holen(), -1, (stand) => geaendert(setzeStand(app.zustand, jahr, ziel.id, stand)))),
      rund('plus', 'Etwas dazu eintragen', () => mengeBlatt(holen(), 1, (stand) => geaendert(setzeStand(app.zustand, jahr, ziel.id, stand)))),
    ]));
  } else if (ziel.schritte.length) {
    teile.push(el('div', { class: 'schritte' }, ziel.schritte.map((s) => {
      const z = el('div', { class: `zeile ${s.erledigt ? 'fertig' : ''}` }, [
        el('span', { class: 'zeile-text' }, [el('b', { text: s.text })]),
        schalter({ an: s.erledigt, name: s.text, beiWechsel: (an) => { z.classList.toggle('fertig', an); geaendert(schalteSchritt(app.zustand, jahr, ziel.id, s.id)); } }),
      ]);
      return z;
    })));
  }

  balken.style.setProperty('--p', `${Math.round(fortschritt(ziel) * 100)}%`);
  karte.classList.toggle('fertig', warFertig);
  karte.append(
    el('div', { class: 'ziel-kopf' }, [
      el('button', { type: 'button', 'aria-label': `${ziel.titel} ändern`, onclick: () => zielBlatt(app, jahr, holen()) }, [
        el('span', { class: 'ziel-bereich' }, [icon(BEREICH_SYMBOLE[ziel.bereich] ?? 'stern', 17, 2.2), BEREICHE[ziel.bereich]]),
        el('h2', { text: ziel.titel }), ziel.warum ? el('p', { text: ziel.warum }) : null,
      ]),
      ganz,
    ]),
    teile.length ? el('div', { class: 'balken' }, [balken]) : '', ...teile, // ohne Schritte und Zahl sagt schon der Schalter alles
  );
  return karte;
}

/** Wie viel kommt dazu (richtung 1) oder weg (-1)? Oben steht gross, wo man danach ist. */
function mengeBlatt(z, richtung, fertig) {
  const max = richtung > 0 ? Math.max(z.ziel, 10) : Math.max(1, Math.ceil(z.stand));
  let um = Math.min(max, z.ziel >= 1000 ? 50 : z.ziel >= 200 ? 5 : 1);
  const danach = () => Math.max(0, Math.round((z.stand + richtung * um) * 100) / 100);
  const gross = el('b');
  const zeige = () => { gross.textContent = zahl(danach()); };
  const rad = zahlrad({ wert: um, max, komma: mitKomma(z.einheit, z.stand), einheit: z.einheit, name: richtung > 0 ? 'Dazu' : 'Weniger', beiWahl: (n) => { um = n; zeige(); } });
  zeige();
  sheet(richtung > 0 ? 'Wie viel dazu?' : 'Wie viel weniger?', () => [el('div', { class: 'danach', role: 'status' }, [gross, el('span', { text: `von ${zahl(z.ziel)} ${z.einheit}` })]), gruppe([rad])], { sichern: () => { if (um > 0) fertig(danach()); } });
  rad.schwinge();
}

function zielBlatt(app, jahr, ziel, vorlage = {}) {
  const z = ziel ? { ...ziel, schritte: ziel.schritte.map((s) => ({ ...s })) } : neuesJahresziel(vorlage);
  const titel = feld({ mehrzeilig: true, klasse: 'gross', rows: 2, placeholder: 'Mein Ziel', maxlength: 90, 'aria-label': 'Ziel' });
  titel.value = z.titel;
  const warum = feld({ value: z.warum, placeholder: 'Warum ist dir das wichtig?', maxlength: 160, 'aria-label': 'Warum' });
  const einheit = feld({ klasse: 'kurz', value: z.einheit, placeholder: 'km', maxlength: 14 });
  const eh = () => einheit.value.trim();
  const menge = radzeile('Ziel', { text: () => (z.ziel ? `${zahl(z.ziel)} ${eh()}` : ''), beiAuf: () => { z.ziel ||= 100; }, bau: () => zahlrad({ wert: z.ziel, max: 99999, komma: mitKomma('', z.ziel), name: 'Ziel', beiWahl: (n) => { z.ziel = n; menge.frische(); } }) });
  const bisher = radzeile('Bisher geschafft', { text: () => `${zahl(z.stand || 0)} ${eh()}`, bau: () => zahlrad({ wert: z.stand || 0, max: Math.max(z.ziel || 0, 100), komma: mitKomma(eh(), z.stand), einheit: eh(), name: 'Bisher geschafft', beiWahl: (n) => { z.stand = n; bisher.frische(); } }) });
  einheit.addEventListener('input', () => { menge.frische(); bisher.frische(); });
  const fehler = el('p', { class: 'fehler', role: 'alert', hidden: true });
  const messung = el('div');

  const schrittZeile = (s) => {
    const f = feld({ value: s.text, placeholder: 'Nächster Schritt', maxlength: 100, 'aria-label': 'Schritt', enterkeyhint: 'next' });
    f.addEventListener('input', () => { s.text = f.value; });
    f.addEventListener('keydown', (e) => { if (e.key === 'Enter') neuerSchritt(); });
    return el('div', { class: 'zeile' }, [f, rund('kreuz', 'Schritt entfernen', () => { z.schritte = z.schritte.filter((x) => x !== s); zeichneMessung(); })]);
  };
  const neuerSchritt = () => { z.schritte.push({ id: neueId(), text: '', erledigt: false }); zeichneMessung(); [...messung.querySelectorAll('input')].at(-1)?.focus(); };
  const zeichneMessung = () => {
    messung.replaceChildren(gruppe(z.art === 'zahl'
      ? [menge, formzeile('Einheit', einheit), bisher]
      : [...z.schritte.map(schrittZeile), zeile({ symbol: 'plus', titel: 'Schritt hinzufügen', onclick: neuerSchritt })]));
  };
  zeichneMessung();

  sheet(ziel ? 'Ziel ändern' : `Ziel für ${jahr}`, (zu) => [
    gruppe([el('div', { class: 'zeile' }, [titel]), el('div', { class: 'zeile' }, [warum])]),
    el('div', {}, [gruppenTitel('Bereich'), chips(Object.entries(BEREICHE).map(([wert, name]) => ({ wert, name, symbol: BEREICH_SYMBOLE[wert] })), z.bereich, (w) => { z.bereich = w; })]),
    el('div', { style: { display: 'grid', gap: '12px' } }, [gruppenTitel('So messe ich es'), segment([{ wert: 'schritte', name: 'In Schritten' }, { wert: 'zahl', name: 'Mit einer Zahl' }], z.art, (w) => { z.art = w; zeichneMessung(); }), messung, fehler]),
    ziel ? el('div', { style: { display: 'flex', gap: '8px' } }, [
      pille('Nach oben', () => { zu(); app.setze(verschiebeJahresziel(app.zustand, jahr, z.id, -1)); }), pille('Nach unten', () => { zu(); app.setze(verschiebeJahresziel(app.zustand, jahr, z.id, 1)); }),
    ]) : null,
    ziel ? knopf('Ziel löschen', () => { zu(); setTimeout(() => frage('Ziel löschen?', `„${ziel.titel}“ und der Fortschritt sind dann weg.`, [
      { text: 'Löschen', klasse: 'gefahr', fn: () => app.setze(loescheJahresziel(app.zustand, jahr, z.id)) }, { text: 'Behalten' },
    ]), 300); }, 'gefahr') : null,
  ], {
    sichern: () => {
      const fertig = { ...z, titel: titel.value.trim(), warum: warum.value.trim(), einheit: eh(), schritte: z.schritte.map((s) => ({ ...s, text: s.text.trim() })).filter((s) => s.text) };
      const problem = z.art === 'zahl' && !(fertig.ziel > 0) ? 'Trag ein, welche Zahl du erreichen willst.' : pruefeJahresziel(fertig);
      if (problem) { fehler.textContent = problem; fehler.hidden = false; fehler.scrollIntoView({ block: 'nearest' }); return false; }
      app.setze(speichereJahresziel(app.zustand, jahr, fertig));
      app.toast(ziel ? 'Gesichert' : 'Ziel steht. Jetzt durchziehen.');
      return true;
    },
  });
  if (!ziel && !vorlage.titel) setTimeout(() => titel.focus(), 350);
}
