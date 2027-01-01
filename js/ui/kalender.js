// Der Kalender: Monat und Jahr, Feiertage aus NRW und Korea, Schulferien und
// eigene Markierungen wie Geburtstage.

import { el } from './dom.js';
import { abschnitt, gruppe, zeile, rund, pille, sheet, feld, formzeile, chips, schalter, knopf, beiWischen, wischbar, gruppenTitel, segment, titelzeile } from './bausteine.js';
import { radzeile, uhrzeitrad, datumsrad } from './rad.js';
import { TERMIN_SYMBOLE } from './symbole.js';
import { ferienbild } from './schulkarte.js';
import { zuIso, ausIso, tagVerschieben, tageDazwischen, formatiereDatumLang, formatiereDatumMittel } from '../logik/zeit.js';
import { feiertageAm, ferienAm, naechsteFeiertage } from '../logik/feiertage.js';
import { TERMIN_ARTEN, neuerTermin, pruefeTermin, speichereTermin, loescheTermin, termineAm, kommendeTermine, alleTermine } from '../logik/termine.js';

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export function seiteKalender(app) {
  app.kalenderAnsicht ??= 'monat';
  return app.kalenderAnsicht === 'jahr' ? jahresansicht(app) : monatsansicht(app);
}

const DATUM_LANG = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

/** Woher ein Feiertag kommt. Heiligabend und Silvester sind keine gesetzlichen, da steht nichts. */
export const landName = (f) => (f.land === 'kr' ? 'Korea' : f.gesetzlich === false ? '' : 'NRW');

const optionen = (app) => ({ de: app.zustand.einstellungen.feiertageDE, kr: app.zustand.einstellungen.feiertageKR });

/** Titel mit Blaettern und Plus, darunter Monat | Jahr - gleich aufgebaut wie die Trainingsseite. */
function kopf(app, titel, unter, wechsle, neu) {
  return [
    titelzeile(titel, unter, [rund('links', 'Zurückblättern', () => wechsle(-1)), rund('rechts', 'Weiterblättern', () => wechsle(1)), rund('plus', 'Tag markieren', neu, 'voll')]),
    segment([{ wert: 'monat', name: 'Monat' }, { wert: 'jahr', name: 'Jahr' }], app.kalenderAnsicht, (w) => {
      app.kalenderAnsicht = w;
      setTimeout(() => app.zeichne({ auftritt: true, von: w === 'jahr' ? 'rechts' : 'links' }), 160);
    }),
  ];
}

// ---------------------------------------------------------------------------
// Monat
// ---------------------------------------------------------------------------

function monatsansicht(app) {
  const huelle = el('div', {});
  const zeichne = (richtung = 0) => {
    const [jahr, monat] = app.kalenderTag.split('-').map(Number);
    const wechsle = (r) => {
      const ziel = new Date(jahr, monat - 1 + r, 1);
      const heute = app.heute();
      const erster = zuIso(ziel);
      app.kalenderTag = erster.slice(0, 7) === heute.slice(0, 7) ? heute : erster;
      zeichne(r);
    };
    const raster = baueRaster(app, jahr, monat, (iso) => { app.kalenderTag = iso; zeichne(); }, richtung);
    const flaeche = el('div', { class: 'karte monat auf' }, [
      el('div', { class: 'wochentage', 'aria-hidden': 'true' }, ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((t) => el('span', { text: t }))), raster,
    ]);
    beiWischen(flaeche, wechsle);
    const o = optionen(app);
    huelle.replaceChildren(
      ...kopf(app, MONATE[monat - 1], String(jahr), wechsle, () => terminBlatt(app, null, app.kalenderTag)),
      el('div', { class: 'spalten' }, [
        el('div', { class: 'spalte' }, [
          flaeche,
          el('div', { class: 'legende' }, [
            o.de ? el('span', {}, [el('i', { class: 'mk de' }), 'NRW']) : null,
            o.kr ? el('span', {}, [el('i', { class: 'mk kr' }), 'Korea']) : null,
            el('span', {}, [el('i', { class: 'mk band' }), 'Ferien']), el('span', {}, [el('i', { class: 'mk ich' }), 'Eigene']),
          ]),
        ]),
        el('div', { class: 'spalte' }, [tagesdetail(app, zeichne), demnaechst(app)]),
      ]),
    );
  };
  zeichne();
  return huelle;
}

function baueRaster(app, jahr, monat, waehle, richtung) {
  const erster = new Date(jahr, monat - 1, 1);
  const start = tagVerschieben(zuIso(erster), -((erster.getDay() + 6) % 7));
  const heute = app.heute();
  const wochen = Math.ceil((((erster.getDay() + 6) % 7) + new Date(jahr, monat, 0).getDate()) / 7);
  const raster = el('div', { class: `raster ${richtung > 0 ? 'vor' : richtung < 0 ? 'zurueck' : ''}` });

  for (let i = 0; i < wochen * 7; i += 1) {
    const iso = tagVerschieben(start, i);
    const anderer = Number(iso.slice(5, 7)) !== monat;
    const feste = feiertageAm(iso, optionen(app));
    const ferien = ferienAm(iso);
    const termine = termineAm(app.zustand, iso);
    const klassen = ['kt', anderer ? 'anderer' : '', i % 7 > 4 ? 'we' : '', feste.some((f) => f.land === 'de' && f.gesetzlich !== false) ? 'de' : '', iso === heute ? 'heute' : '',
      ferien ? 'ferien' : '', ferien && (iso === ferien.von || i % 7 === 0) ? 'fa' : '', ferien && (iso === ferien.bis || i % 7 === 6) ? 'fe' : ''];
    const marken = [...feste.map((f) => f.land), ...termine.map(() => 'ich')].slice(0, 4);
    raster.append(el('button', {
      class: klassen.filter(Boolean).join(' '), type: 'button', 'aria-pressed': String(iso === app.kalenderTag),
      'aria-label': [formatiereDatumLang(iso), ...feste.map((f) => f.name), ferien?.name, ...termine.map((t) => t.titel)].filter(Boolean).join(', '),
      onclick: () => waehle(iso), style: { '--n': String((i % 7) + Math.floor(i / 7)) },
    }, [el('b', { text: String(Number(iso.slice(8))) }), el('span', { class: 'punkte' }, marken.map((m) => el('i', { class: `mk ${m}` })))]));
  }
  return raster;
}

function tagesdetail(app, neuZeichnen) {
  const iso = app.kalenderTag;
  const zeilen = [];
  const ferien = ferienAm(iso);
  for (const f of feiertageAm(iso, optionen(app))) {
    zeilen.push(zeile({ symbol: 'stern', titel: f.name, wert: landName(f) }));
  }
  if (ferien) zeilen.push(zeile({ bild: ferienbild(ferien.name, 44), titel: ferien.name, wert: `bis ${ausIso(ferien.bis).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}` }));
  for (const t of termineAm(app.zustand, iso)) {
    const original = alleTermine(app.zustand).find((x) => x.id === t.id);
    const z = zeile({ symbol: TERMIN_SYMBOLE[t.art], titel: t.titel, unter: [TERMIN_ARTEN[t.art].name, t.alter ? `wird ${t.alter}` : '', t.uhrzeit ? `${t.uhrzeit} Uhr` : '', t.notiz].filter(Boolean).join(', '), pfeil: true, onclick: () => terminBlatt(app, original) });
    zeilen.push(wischbar(z, () => { app.setze(loescheTermin(app.zustand, t.id), { still: true }); neuZeichnen(); }));
  }
  zeilen.push(zeile({ symbol: 'liste', titel: 'Plan ansehen', pfeil: true, onclick: () => app.zeigeTag(iso) }));
  const heute = app.heute();
  return abschnitt(formatiereDatumLang(iso), gruppe(zeilen), iso === heute ? null
    : pille('Heute', () => { const vor = iso < heute ? 1 : -1; app.kalenderTag = heute; neuZeichnen(vor); }));
}

/** Countdown-Liste: eigene Termine und die naechsten Feiertage. */
function demnaechst(app) {
  const heute = app.heute();
  const eigene = kommendeTermine(app.zustand, heute, 366).slice(0, 6).map((k) => ({
    tage: k.inTagen, iso: k.iso, titel: k.termin.titel, unter: k.alter ? `, wird ${k.alter}` : '',
  }));
  // Feiern beide Laender am selben Tag, reicht eine Zeile.
  const feste = naechsteFeiertage(heute, 6, optionen(app)).filter((f, i, alle) => alle.findIndex((x) => x.iso === f.iso) === i).map((f) => ({
    tage: tageDazwischen(heute, f.iso), iso: f.iso, titel: f.name, unter: f.land === 'de' ? '' : ', Korea',
  }));
  const alle = [...eigene, ...feste].sort((a, b) => a.tage - b.tage).slice(0, 5);
  if (!alle.length) return null;
  return abschnitt('Demnächst', gruppe(alle.map((k) => el('button', { class: 'zeile', type: 'button', onclick: () => { app.kalenderTag = k.iso; app.zeichne(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }, [
    el('span', { class: 'countdown' }, k.tage === 0 ? [el('b', { class: 'wort', text: 'Heute' })] : [el('b', { text: String(k.tage) }), el('span', { text: k.tage === 1 ? 'Tag' : 'Tage' })]),
    el('span', { class: 'zeile-text' }, [el('b', { text: k.titel }), el('span', { text: `${formatiereDatumMittel(k.iso)}${k.unter}` })]),
  ]))));
}

// ---------------------------------------------------------------------------
// Jahr
// ---------------------------------------------------------------------------

function jahresansicht(app) {
  const jahr = Number(app.kalenderTag.slice(0, 4));
  const heute = app.heute();
  const eigene = new Set(kommendeTermine(app.zustand, `${jahr}-01-01`, 365).map((k) => k.iso));
  const wechsle = (r) => { app.kalenderTag = `${jahr + r}${app.kalenderTag.slice(4, 7)}-01`; app.zeichne({ auftritt: true, von: r > 0 ? 'rechts' : 'links' }); };
  const raster = el('div', { class: 'karte jahr auf' }, MONATE.map((name, m) => {
    const tage = new Date(jahr, m + 1, 0).getDate();
    const luecke = (new Date(jahr, m, 1).getDay() + 6) % 7;
    const felder = Array.from({ length: luecke }, () => el('span'));
    for (let t = 1; t <= tage; t += 1) {
      const iso = `${jahr}-${String(m + 1).padStart(2, '0')}-${String(t).padStart(2, '0')}`;
      const f = feiertageAm(iso, optionen(app));
      const klasse = iso === heute ? 'heute' : eigene.has(iso) ? 'eigen' : f.some((x) => x.land === 'de' && x.gesetzlich !== false) ? 'de' : f.some((x) => x.land === 'kr') ? 'kr' : '';
      felder.push(el('span', { class: klasse, text: String(t) }));
    }
    const dieser = heute.startsWith(`${jahr}-${String(m + 1).padStart(2, '0')}`);
    return el('button', { type: 'button', class: dieser ? 'jetzt' : '', 'aria-label': `${name} ${jahr} öffnen`, onclick: (e) => {
      app.kalenderTag = dieser ? heute : `${jahr}-${String(m + 1).padStart(2, '0')}-01`;
      app.kalenderAnsicht = 'monat';
      app.zeichne({ auftritt: true, morph: { aus: e.currentTarget, zu: () => document.querySelector('#inhalt .monat') } });
    } }, [el('h3', { text: name.slice(0, 3) === 'Mär' ? 'März' : name.length > 4 ? name.slice(0, 3) : name }), el('div', {}, felder)]);
  }));
  beiWischen(raster, wechsle);
  return el('div', {}, [
    ...kopf(app, String(jahr), null, wechsle, () => terminBlatt(app, null, app.kalenderTag)),
    raster,
  ]);
}

// ---------------------------------------------------------------------------
// Markierung anlegen und aendern
// ---------------------------------------------------------------------------

function terminBlatt(app, termin, iso) {
  const t = termin ? { ...termin } : neuerTermin({ datum: iso, art: 'geburtstag', jaehrlich: true });
  let jaehrlichSelbst = Boolean(termin);
  const titel = feld({ value: t.titel, placeholder: 'Was ist an dem Tag?', klasse: 'gross', maxlength: 60, 'aria-label': 'Titel' });
  const datum = radzeile('Datum', { text: () => DATUM_LANG.format(ausIso(t.datum)), bau: () => datumsrad({ wert: t.datum, beiWahl: (d) => { t.datum = d; datum.frische(); } }) });
  // Die Uhrzeit ist freiwillig: erst beim Aufklappen steht eine da, und sie laesst sich wieder wegnehmen.
  const uhrzeit = radzeile('Uhrzeit', { text: () => t.uhrzeit || 'Keine', beiAuf: () => { t.uhrzeit ||= '12:00'; }, bau: () => uhrzeitrad({ wert: t.uhrzeit, beiWahl: (u) => { t.uhrzeit = u; uhrzeit.frische(); } }),
    unten: el('div', { class: 'radfuss' }, [pille('Keine Uhrzeit', () => { t.uhrzeit = ''; uhrzeit.frische(); uhrzeit.klappe(false); })]) });
  const notiz = feld({ value: t.notiz, placeholder: 'Notiz', maxlength: 140, 'aria-label': 'Notiz' });
  const jaehrlich = schalter({ an: t.jaehrlich, name: 'Jedes Jahr', beiWechsel: (an) => { t.jaehrlich = an; jaehrlichSelbst = true; } });
  const fehler = el('p', { class: 'fehler', role: 'alert', hidden: true });

  sheet(termin ? 'Markierung ändern' : 'Tag markieren', (zu) => [
    gruppe([el('div', { class: 'zeile' }, [titel])]),
    el('div', {}, [gruppenTitel('Art'), chips(Object.entries(TERMIN_ARTEN).map(([wert, a]) => ({ wert, name: a.name, symbol: TERMIN_SYMBOLE[wert] })), t.art, (w) => {
      t.art = w;
      if (!jaehrlichSelbst) { t.jaehrlich = Boolean(TERMIN_ARTEN[w].jaehrlich); jaehrlich.setze(t.jaehrlich); }
    })]),
    el('div', {}, [gruppe([datum, uhrzeit, formzeile('Jedes Jahr', jaehrlich), el('div', { class: 'zeile' }, [notiz])]), fehler]),
    termin ? knopf('Markierung löschen', () => { zu(); app.setze(loescheTermin(app.zustand, t.id)); app.toast('Gelöscht'); }, 'gefahr') : null,
  ], {
    sichern: () => {
      const fertig = { ...t, titel: titel.value.trim(), notiz: notiz.value.trim() };
      const problem = pruefeTermin(fertig);
      if (problem) { fehler.textContent = problem; fehler.hidden = false; return false; }
      app.setze(speichereTermin(app.zustand, fertig));
      app.toast(termin ? 'Gesichert' : 'Tag markiert');
      return true;
    },
  });
  if (!termin) setTimeout(() => titel.focus(), 350);
}
