// Feste Daten fuer Feiertage und Schulferien.
// Zur Laufzeit wird hier nichts berechnet - nur nachgeschlagen.

// ---------------------------------------------------------------------------
// Korea: Feiertage nach dem Mondkalender
// ---------------------------------------------------------------------------
// Erzeugt in Node 24 (ICU 78) mit Intl.DateTimeFormat('en-u-ca-dangi'):
//   seollal = 1.1., buddha = 8.4., chuseok = 15.8. des Mondkalenders.
// Gegengeprueft: 2027 mit dem Wolryeok-Yohang der KASA (29.06.2026),
// 2028 mit astro.kasi.re.kr-Uebersichten (Seollal 27.01., Chuseok 03.10.).
export const MONDDATEN_KR = {
  2026: { seollal: '2026-02-17', buddha: '2026-05-24', chuseok: '2026-09-25' },
  2027: { seollal: '2027-02-07', buddha: '2027-05-13', chuseok: '2027-09-15' },
  2028: { seollal: '2028-01-27', buddha: '2028-05-02', chuseok: '2028-10-03' },
  2029: { seollal: '2029-02-13', buddha: '2029-05-20', chuseok: '2029-09-22' },
  2030: { seollal: '2030-02-03', buddha: '2030-05-09', chuseok: '2030-09-12' },
  2031: { seollal: '2031-01-23', buddha: '2031-05-28', chuseok: '2031-10-01' },
  2032: { seollal: '2032-02-11', buddha: '2032-05-16', chuseok: '2032-09-19' },
};

// ---------------------------------------------------------------------------
// Korea: Feiertage mit festem Datum
// ---------------------------------------------------------------------------
// ersatzBei: 'wochenende' = Ersatztag, wenn Samstag, Sonntag oder ein anderer
// Feiertag; null = nie. (Seollal/Chuseok: nur Sonntag oder anderer Feiertag.)
// Stand 2026: Tag der Arbeit und Verfassungstag sind gesetzliche Feiertage
// mit Ersatzregel.
export const FESTE_KR = [
  { tag: '01-01', name: 'Neujahr', koreanisch: '신정', ersatzBei: null },
  { tag: '03-01', name: 'Tag der Unabhängigkeitsbewegung', koreanisch: '삼일절', ersatzBei: 'wochenende' },
  { tag: '05-01', name: 'Tag der Arbeit', koreanisch: '노동절', ersatzBei: 'wochenende' },
  { tag: '05-05', name: 'Kindertag', koreanisch: '어린이날', ersatzBei: 'wochenende' },
  { tag: '06-06', name: 'Gedenktag', koreanisch: '현충일', ersatzBei: null },
  { tag: '07-17', name: 'Verfassungstag', koreanisch: '제헌절', ersatzBei: 'wochenende' },
  { tag: '08-15', name: 'Tag der Befreiung', koreanisch: '광복절', ersatzBei: 'wochenende' },
  { tag: '10-03', name: 'Tag der Staatsgründung', koreanisch: '개천절', ersatzBei: 'wochenende' },
  { tag: '10-09', name: 'Hangul-Tag', koreanisch: '한글날', ersatzBei: 'wochenende' },
  { tag: '12-25', name: 'Weihnachten', koreanisch: '성탄절', ersatzBei: 'wochenende' },
];

// ---------------------------------------------------------------------------
// Schulferien NRW (erster und letzter Ferientag)
// ---------------------------------------------------------------------------
// Quelle: Ferienordnung NRW bis 2029/30,
// https://www.schulministerium.nrw/service/ferienordnung-fuer-nrw-bis-2029-30
// und https://bass.schule.nrw/191.htm (abgerufen Dezember 2026).
// Bewegliche Ferientage legt jede Schule selbst fest - sie fehlen hier.
export const FERIEN_NRW = [
  // 2026/27
  { name: 'Sommerferien', von: '2026-07-20', bis: '2026-09-01' },
  { name: 'Herbstferien', von: '2026-10-17', bis: '2026-10-31' },
  { name: 'Weihnachtsferien', von: '2026-12-23', bis: '2027-01-06' },
  { name: 'Osterferien', von: '2027-03-22', bis: '2027-04-03' },
  { name: 'Pfingstferien', von: '2027-05-18', bis: '2027-05-18' },
  // 2027/28
  { name: 'Sommerferien', von: '2027-07-19', bis: '2027-08-31' },
  { name: 'Herbstferien', von: '2027-10-23', bis: '2027-11-06' },
  { name: 'Weihnachtsferien', von: '2027-12-24', bis: '2028-01-08' },
  { name: 'Osterferien', von: '2028-04-10', bis: '2028-04-22' },
  // 2028/29
  { name: 'Sommerferien', von: '2028-07-10', bis: '2028-08-22' },
  { name: 'Herbstferien', von: '2028-10-23', bis: '2028-11-04' },
  { name: 'Weihnachtsferien', von: '2028-12-21', bis: '2029-01-05' },
  { name: 'Osterferien', von: '2029-03-26', bis: '2029-04-07' },
  { name: 'Pfingstferien', von: '2029-05-22', bis: '2029-05-22' },
  // 2029/30
  { name: 'Sommerferien', von: '2029-07-02', bis: '2029-08-14' },
  { name: 'Herbstferien', von: '2029-10-15', bis: '2029-10-27' },
  { name: 'Weihnachtsferien', von: '2029-12-20', bis: '2030-01-04' },
  { name: 'Osterferien', von: '2030-04-15', bis: '2030-04-27' },
  { name: 'Sommerferien', von: '2030-06-24', bis: '2030-08-06' },
];
