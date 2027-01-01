// Welches Symbol gehoert wozu? Frueher hatte jede Kategorie eine eigene Farbe -
// jetzt gibt es eine Farbe fuer alles, und die Symbole machen den Unterschied.

export const KATEGORIE_SYMBOLE = { schule: 'buch', kurs: 'gruppe', sport: 'hantel', essen: 'essen', routine: 'sonne', frei: 'stern', weg: 'weg', schlaf: 'mond' };
export const BEREICH_SYMBOLE = { schule: 'buch', sport: 'laufen', business: 'koffer', kopf: 'sonne', familie: 'gruppe', sonst: 'stern' };
export const TERMIN_SYMBOLE = { geburtstag: 'geschenk', arbeit: 'buch', termin: 'punkt', wichtig: 'stern', sport: 'pokal', reise: 'koffer' };
const FERIEN_SYMBOLE = { Weihnachtsferien: 'tanne', Osterferien: 'ei', Pfingstferien: 'blume', Sommerferien: 'sonne', Herbstferien: 'blatt' };
/** Das Symbol passt zur Jahreszeit der Ferien. */
export const ferienSymbol = (name) => FERIEN_SYMBOLE[name] ?? 'sonne';
