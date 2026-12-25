/* Zwielicht – der Komponist
 *
 * Schreibt im Auto-Modus fortlaufend neue Stücke und spielt sie sofort. Nichts davon ist aufgenommen oder
 * abgeschrieben: Harmonien, Themen, Begleitung und Titel entstehen aus Regeln und einer Startzahl (seed).
 * Dieselbe Startzahl mit denselben Einstellungen ergibt wieder dasselbe Stück – so funktionieren die Favoriten.
 *
 * Ablauf: makeSong() legt Tonart, Tempo, Form, Harmonien, Themen und Klänge fest. genBar() schreibt dann Takt
 * für Takt die Noten, immer mit den gerade eingestellten Werten für Dichte, Kraft und Melodie. tick() spielt sie
 * auf das Sample genau. Alles läuft im Audio-Thread und bleibt darum auch bei ruckelnder Oberfläche im Takt. */
(function () {
  'use strict';
  const ZW = (globalThis.ZW = globalThis.ZW || {});
  const { PART, RI } = ZW;

  /* ---------- Harmonielehre ---------- */
  const Q = {
    '': [0, 4, 7], m: [0, 3, 7], p: [0, 7], sus: [0, 5, 7, 10], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], sus2: [0, 2, 7], sus4: [0, 5, 7], maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 14],
    m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14], m11: [0, 3, 7, 10, 14, 17], 7: [0, 4, 7, 10], '7b9': [0, 4, 7, 10, 13], '7sus': [0, 5, 7, 10], '9sus': [0, 5, 7, 10, 14], '13sus': [0, 5, 10, 14, 21],
    6: [0, 4, 7, 9], 69: [0, 4, 7, 9, 14], m6: [0, 3, 7, 9], mM7: [0, 3, 7, 11], lyd: [0, 4, 7, 11, 18], m7b5: [0, 3, 6, 10],
  };
  const SCALES = {
    ionisch: [0, 2, 4, 5, 7, 9, 11], mixolydisch: [0, 2, 4, 5, 7, 9, 10], lydisch: [0, 2, 4, 6, 7, 9, 11], dorisch: [0, 2, 3, 5, 7, 9, 10], aeolisch: [0, 2, 3, 5, 7, 8, 10],
    phrygisch: [0, 1, 3, 5, 7, 8, 10], 'phrygisch-dominant': [0, 1, 4, 5, 7, 8, 10], 'doppelt harmonisch': [0, 1, 4, 5, 7, 8, 11], harmonisch: [0, 2, 3, 5, 7, 8, 11],
  };
  ZW.SCALES = SCALES;
  const NOTE = (ZW.NOTE = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H']);
  const mod = (a, n) => ((a % n) + n) % n;
  const chordCache = {};
  /* '10/0' = Durdreiklang auf der kleinen Septime über dem Grundton im Bass */
  const chord = (s) => chordCache[s] || (chordCache[s] = (() => { const m = s.match(/^(\d+)([^/]*)(?:\/(\d+))?$/); const iv = Q[m[2]]; return { s, r: +m[1], q: m[2], iv, b: m[3] === undefined ? +m[1] : +m[3] }; })());
  const QN = { '': '', m: 'm', p: '5', sus: '7sus4', add9: 'add9', madd9: 'm(add9)', sus2: 'sus2', sus4: 'sus4', maj7: 'maj7', maj9: 'maj9', m7: 'm7', m9: 'm9', m11: 'm11', 7: '7', '7b9': '7♭9', '7sus': '7sus4', '9sus': '9sus4', '13sus': '13sus4', 6: '6', 69: '6/9', m6: 'm6', mM7: 'm(maj7)', lyd: 'maj7♯11', m7b5: 'm7♭5' };
  const chordName = (key, c) => NOTE[mod(key + c.r, 12)] + QN[c.q] + (mod(c.b - c.r, 12) ? '/' + NOTE[mod(key + c.b, 12)] : '');

  /* ---------- Stimmungen ----------
   * prog: Akkordfolgen (ein Eintrag = ein Takt), A für Strophen, B für Mittelteile
   * form: [Name, Takte, Kraft 0..1, Folge, Thema, Spuren] – Spuren nennt je Instrument die Spielweise */
  const MOODS = (ZW.MOODS = {
    skyline: {
      name: 'Skyline', text: 'Weites Blech über tiefem Dröhnen, Pauken, Glockenkaskaden', bpm: [46, 56], beats: 4, rub: 0.03, scales: ['mixolydisch', 'ionisch', 'aeolisch', 'dorisch'],
      progMaj: { A: ['0 0 10/0 0', '0 5/0 10/0 0', '0add9 0add9 5/0 10/0', '0 7/0 5/0 0', '0 10 5 0', '0sus2 0 10/0 5/0'], B: ['8 10 0 0', '5 0/4 2m 7sus', '9m 5 0 7sus', '3 10 5 0', '9m7 5maj7 0/4 5add9'] },
      progMin: { A: ['0m 8/0 10/0 0m', '0m 0m 10 8', '0m 5m/0 10/0 0m', '0madd9 8maj7 3 10', '0m 3 10 5'], B: ['8 10 0m 0m', '5m 8 3 10', '8maj7 10 7m 0m', '3 10 8 7sus'] },
      form: [
        ['Anflug', 4, 0.3, 'A', '', { bass: 'drone', pad: 'slow', bell: 'sparse', perc: 'open' }],
        ['Thema', 8, 0.6, 'A', 'A', { bass: 'drone', pad: 'hold', brass: 'theme', bell: 'tails', perc: 'big' }],
        ['Thema, höher', 8, 0.72, 'A', 'A2', { bass: 'drone', pad: 'hold', brass: 'duo', choir: 'hold', bell: 'arp', perc: 'big' }],
        ['Zwischenraum', 8, 0.42, 'B', 'B', { bass: 'long', pad: 'hold', lead: 'theme', bell: 'arp', choir: 'hold' }],
        ['Lichter', 8, 0.95, 'A', 'A2', { bass: 'pulse8', pad: 'hold', brass: 'full', choir: 'hold', bell: 'arp16', perc: 'march' }],
        ['Abflug', 5, 0.3, 'A', '', { bass: 'drone', pad: 'slow', brass: 'farewell', bell: 'sparse', perc: 'close' }],
      ],
      cells: 'weit', leap: 0.34, range: [57, 77], patches: { pad: 'nebel streicher schwebe', brass: 'blech fanfare turm quintblech', lead: 'silber floete dach', bass: 'wasser motor', bell: 'kristall ringglocke glasspiel', choir: 'geister glas', keys: 'tine' },
      room: { rti: [8, 12], rsz: 1.25, rdm: 4800, dsy: 3, dfb: 0.42, arg: 0.26, awi: 0.3, ath: 0.4, aci: 0.4, afl: 0.45 },
      titles: ['Über Sektor {n}', 'Schornsteine bei Nacht', 'Anflug auf die Innenstadt', 'Fenster im {s}. Stock', 'Landeplatz Nord', 'Smog, erste Sonne', 'Lichter bis zum Horizont', 'Turm {n}, Westseite'],
    },
    blues: {
      name: 'Regenblues', text: 'Schwellendes Blech, dann ein einsames Solo mit gezogenen Tönen über dunklen Flächen', bpm: [46, 54], beats: 4, rub: 0.045, scales: ['aeolisch', 'dorisch'],
      progMin: {
        A: ['0m9 0m9 0m9 0m9 5m9 5m9 0m9 0m9 8maj7 7sus 0m9 0m9', '0madd9 0madd9 8maj7 8maj7 5m9 5m9 0m9 0m9 10 8maj7 0m9 0m9', '0m9 0m9 5m7/0 0m9 5m9 5m9 0m9 0m9 7m7 5m9 0m9 7sus'],
        B: ['8maj7 10 0m9 0m9', '5m9 7m7 8maj7 8maj7', '3maj7 10 5m9 7sus'],
      },
      form: [
        ['Regen', 3, 0.45, 'A', '', { pad: 'hold', bass: 'drone', brass: 'farewell', perc: 'open' }],
        ['Erste Strophe', 12, 0.45, 'A', 'solo', { pad: 'hold', bass: 'long', lead: 'solo' }],
        ['Zweite Strophe', 12, 0.68, 'A', 'solo2', { pad: 'hold', bass: 'long', lead: 'solo', keys: 'fills', choir: 'soft' }],
        ['Treppenhaus', 4, 0.3, 'B', '', { pad: 'hold', bell: 'sparse', keys: 'fills', bass: 'long' }],
        ['Letzte Strophe', 12, 0.6, 'A', 'solo', { pad: 'hold', bass: 'long', lead: 'solo', choir: 'soft' }],
        ['Tür zu', 3, 0.3, 'A', '', { pad: 'slow', bass: 'drone', brass: 'farewell', perc: 'close' }],
      ],
      cells: 'weit', leap: 0.2, range: [62, 84], patches: { pad: 'streicher schwebe nebel', lead: 'dach', bass: 'wasser motor', keys: 'tine', bell: 'glasspiel kristall', choir: 'geister', brass: 'blech fanfare' },
      room: { rti: [8, 11], rsz: 1.3, rdm: 4800, dsy: 4, dfb: 0.42, arg: 0.62, awi: 0.18, ath: 0.42, aci: 0.3, afl: 0.22 },
      titles: ['Regen im {k}. Stock', 'Balkon ohne Aussicht', 'Drei Uhr, kein Schlaf', 'Whisky und Wetter', 'Allein mit dem Ventilator', 'Nasse Treppe', 'Kein Anruf seit {w}'],
    },
    jagd: {
      name: 'Verfolgung', text: 'Treibende Sequenz, Pauken, lange Blechlinien darüber', bpm: [86, 104], beats: 4, rub: 0, scales: ['aeolisch', 'dorisch'],
      progMin: {
        A: ['0m 0m 8/0 10/0', '0m 0m 0m 10/0', '0m 3/0 10/0 5m/0', '0m 0m 8 10', '0m 8/0 5m/0 10/0'],
        B: ['8 10 0m 0m', '5m 8 10 0m', '3 10 5m 8', '8 3 10 7sus'],
      },
      form: [
        ['Zündung', 8, 0.35, 'A', '', { seq: 'rise', bass: 'drone', perc: 'ticks', pad: 'slow' }],
        ['Erste Meile', 8, 0.6, 'A', 'A', { seq: 'run', bass: 'drone', perc: 'chase', brass: 'theme', pad: 'hold' }],
        ['Erste Meile', 8, 0.68, 'A', 'A2', { seq: 'run', bass: 'drone', perc: 'chase', brass: 'duo', pad: 'hold', bell: 'arp' }],
        ['Brücke', 8, 0.55, 'B', 'B', { seq: 'run', bass: 'long', pad: 'hold', choir: 'hold', lead: 'theme', bell: 'arp16', perc: 'ticks' }],
        ['Unterführung', 8, 0.35, 'A', '', { seq: 'dip', bass: 'drone', pad: 'slow', perc: 'ticks' }],
        ['Volle Fahrt', 16, 0.95, 'A', 'A2', { seq: 'run', bass: 'pulse8', perc: 'chase', brass: 'full', pad: 'hold', choir: 'hold', bell: 'arp16' }],
        ['Ausrollen', 8, 0.35, 'A', '', { seq: 'fade', bass: 'drone', pad: 'slow', perc: 'close', brass: 'farewell' }],
      ],
      cells: 'zug', leap: 0.36, range: [57, 79], patches: { pad: 'streicher schwebe nebel', brass: 'fanfare turm blech', lead: 'silber dach turm', bass: 'motor wasser', seq: 'puls puls zaehler gummi', bell: 'perlen kristall', choir: 'geister', keys: 'tine' },
      room: { rti: [4.5, 6.5], rsz: 1.05, rdm: 5200, dsy: 3, dfb: 0.38, arg: 0.2, awi: 0.2, ath: 0.25, aci: 0.3, afl: 0.5 },
      titles: ['Verfolgung auf Ebene {n}', 'Rampe {n}', 'Letzte Bahn nach Osten', 'Rücklicht im Regen', 'Tunnel {n}', 'Abspann, kein Ende', 'Hundertzwanzig bei Nacht'],
    },
    erinnerung: {
      name: 'Erinnerung', text: 'Verstimmtes Klavier, tickende Uhr, ein Chor hinter der Wand', bpm: [54, 66], beats: 4, rub: 0.06, scales: ['aeolisch', 'harmonisch', 'dorisch'],
      progMin: {
        A: ['0madd9 8maj7 3maj7 10', '0m 0mM7/11 0m7/10 0m6/9', '0madd9 5m9 8maj7 7sus', '0m 10/2 3maj7 5m9', '8maj7 10 0madd9 0madd9'],
        B: ['3maj7 10/2 0m9 8maj7', '5m9 10 3maj7 8maj7', '8maj7 7sus 0m9 5m9'],
      },
      form: [
        ['Schublade', 2, 0.25, 'A', '', { keys: 'broken', perc: 'clock' }],
        ['Erstes Bild', 8, 0.4, 'A', 'A', { keys: 'song', perc: 'clock' }],
        ['Erstes Bild', 8, 0.5, 'A', 'A2', { keys: 'song', pad: 'hold', perc: 'clock', bell: 'chirp' }],
        ['Zweites Bild', 8, 0.62, 'B', 'B', { keys: 'broken', pad: 'hold', choir: 'hold', lead: 'theme', bass: 'long' }],
        ['Erstes Bild', 8, 0.45, 'A', 'A', { keys: 'song', pad: 'hold', bell: 'chirp', perc: 'clock', choir: 'soft' }],
        ['Rückseite', 4, 0.22, 'A', '', { keys: 'broken', pad: 'slow' }],
      ],
      cells: 'lied', leap: 0.26, range: [62, 81], patches: { keys: 'klavier klavier nachtklavier spieluhr', pad: 'glas streicher nebel', lead: 'floete silber', choir: 'geister stimmen', bass: 'wasser', bell: 'glasspiel spieluhr kristall', brass: 'nebelblech' },
      room: { rti: [4, 6.5], rsz: 1.0, rdm: 4200, dsy: 0, dti: 0.52, dfb: 0.34, arg: 0.34, awi: 0.1, ath: 0.12, aci: 0.24, afl: 0.12 },
      titles: ['Foto ohne Datum', 'Klavier in Wohnung {n}', 'Was von {w} blieb', 'Schublade links unten', 'Uhr, die nachgeht', 'Handschrift einer Fremden', 'Sommer, vermutlich'],
    },
    bar: {
      name: 'Nachtbar', text: 'Tine-Piano, warme Nonenakkorde, ein rauchiges Rohr', bpm: [56, 68], beats: 4, rub: 0.03, scales: ['ionisch', 'dorisch'],
      progMaj: { A: ['0maj9 9m9 2m9 7sus', '5maj9 4m7 9m9 7sus', '0maj9 10maj7 5maj9 7sus', '2m9 7sus 0maj9 0maj9', '0maj9 4m7 5maj9 5m6'], B: ['9m9 2m9 5maj9 7sus', '5maj9 5m6 0maj9 9m9', '8maj7 10 0maj9 0maj9'] },
      progMin: { A: ['0m9 5m9 0m9 7sus', '0m9 10 8maj7 7sus', '0m9 5m9 3maj7 8maj7'], B: ['8maj7 7m7 5m9 0m9', '3maj7 8maj7 5m9 7sus'] },
      form: [
        ['Letzte Runde', 4, 0.3, 'A', '', { keys: 'comp', pad: 'slow' }],
        ['Tresen', 8, 0.45, 'A', 'A', { keys: 'comp', bass: 'walk', lead: 'theme', perc: 'brush' }],
        ['Tresen', 8, 0.55, 'A', 'A2', { keys: 'comp', bass: 'walk', lead: 'theme', pad: 'hold', perc: 'brush' }],
        ['Spiegel', 8, 0.62, 'B', 'B', { keys: 'comp', bass: 'walk', pad: 'hold', brass: 'theme', bell: 'arp', choir: 'soft' }],
        ['Solo', 8, 0.66, 'A', 'solo', { keys: 'comp', bass: 'walk', lead: 'solo', pad: 'hold', perc: 'brush' }],
        ['Heimweg', 5, 0.3, 'A', '', { keys: 'comp', pad: 'slow', bell: 'sparse', bass: 'long' }],
      ],
      cells: 'lied', leap: 0.26, range: [60, 80], patches: { keys: 'tine tine nachtklavier', lead: 'rohr rohr dach', pad: 'streicher nebel glas', bass: 'wasser gummi', brass: 'nebelblech blech', bell: 'glasspiel kristall', choir: 'geister' },
      room: { rti: [4, 6.5], rsz: 0.95, rdm: 5200, dsy: 4, dfb: 0.32, arg: 0.44, awi: 0.08, ath: 0.18, aci: 0.34, afl: 0.18 },
      titles: ['Zwei Gläser, ein Gast', 'Nudelbar, {k} Uhr früh', 'Eis im Glas', 'Hinterzimmer', 'Letzte Bestellung', 'Lippenstift auf Papier', 'Tisch {n}'],
    },
    basar: {
      name: 'Basar', text: 'Bordun, Handtrommeln, eine Rohrpfeife mit Verzierungen', bpm: [70, 86], beats: 4, rub: 0, scales: ['phrygisch-dominant', 'doppelt harmonisch'],
      progMin: { A: ['0p 0p 1/0 0p', '0p 0p 0p 1/0', '0p 10m/0 1/0 0p'], B: ['1/0 0p 10m/0 0p', '5m/0 0p 1/0 0p'] },
      form: [
        ['Rollläden hoch', 4, 0.3, 'A', '', { bass: 'drone', bell: 'sparse', perc: 'open' }],
        ['Stand für Stand', 8, 0.5, 'A', 'solo', { bass: 'drone', perc: 'hand', lead: 'raga', bell: 'riff' }],
        ['Stimmen', 8, 0.6, 'B', '', { bass: 'drone', perc: 'hand', choir: 'call', bell: 'riff', pad: 'hold' }],
        ['Gedränge', 12, 0.85, 'A', 'solo2', { bass: 'pulse8', perc: 'hand', lead: 'raga', bell: 'riff', pad: 'hold', choir: 'hold', brass: 'stabs' }],
        ['Hintergasse', 4, 0.35, 'A', '', { bass: 'drone', bell: 'riff', choir: 'call', perc: 'hand' }],
        ['Licht aus', 4, 0.2, 'A', '', { bass: 'drone', bell: 'sparse', perc: 'close' }],
      ],
      cells: 'zug', leap: 0.2, range: [60, 80], patches: { lead: 'basarpfeife', bell: 'saitenkasten harfe', bass: 'motor wasser', pad: 'orgel schwebe', choir: 'stimmen', brass: 'nebelblech quintblech', keys: 'tine' },
      room: { rti: [4, 6.5], rsz: 1.0, rdm: 5000, dsy: 3, dfb: 0.36, arg: 0.2, awi: 0.24, ath: 0.12, aci: 0.5, afl: 0.3 },
      titles: ['Markt unter Ebene {n}', 'Seide, Ersatzteile, Tee', 'Gasse der Uhrmacher', 'Dampf über den Ständen', 'Feilschen bis {k} Uhr', 'Vierter Distrikt'],
    },
    abschied: {
      name: 'Abschied', text: 'Langsame Flächen, Harfe, Chor, viel Raum', bpm: [42, 52], beats: 4, rub: 0.05, scales: ['ionisch', 'lydisch', 'aeolisch'],
      progMaj: { A: ['0maj9 7/11 9m7 5maj9', '0add9 4m7 5maj9 5m6', '0add9 0add9 5maj7/0 5maj7/0', '9m9 5maj9 0/4 7sus', '0maj9 2m7/0 5/0 0add9'], B: ['5maj9 0/4 2m9 7sus', '8maj7 10 0add9 0add9', '9m9 4m7 5maj9 7sus'] },
      progMin: { A: ['0madd9 10/2 3maj7 8maj7', '0m9 8maj7 5m9 10', '0m 0m7/10 8maj7 7sus'], B: ['8maj7 10 0madd9 0madd9', '3maj7 7m7 8maj7 10'] },
      form: [
        ['Dämmerung', 4, 0.22, 'A', '', { pad: 'slow', bell: 'harp', bass: 'long' }],
        ['Erster Blick', 8, 0.38, 'A', 'A', { pad: 'hold', bell: 'harp', bass: 'long', lead: 'theme' }],
        ['Zweiter Blick', 8, 0.55, 'A', 'A2', { pad: 'hold', bell: 'harp', bass: 'long', lead: 'theme', choir: 'hold', keys: 'fills' }],
        ['Weite', 8, 0.7, 'B', 'B', { pad: 'hold', bell: 'arp', bass: 'long', brass: 'theme', choir: 'hold', perc: 'open' }],
        ['Letzter Blick', 8, 0.42, 'A', 'A', { pad: 'hold', bell: 'harp', bass: 'long', choir: 'soft', lead: 'theme' }],
        ['Danach', 5, 0.18, 'A', '', { pad: 'slow', bell: 'sparse', bass: 'long' }],
      ],
      cells: 'weit', leap: 0.28, range: [60, 81], patches: { pad: 'glas streicher nebel', bell: 'harfe kristall glasspiel', lead: 'silber floete dach', brass: 'nebelblech blech', bass: 'wasser', choir: 'geister stimmen', keys: 'nachtklavier tine' },
      room: { rti: [9, 14], rsz: 1.35, rdm: 5000, dsy: 3, dfb: 0.46, arg: 0.4, awi: 0.2, ath: 0.2, aci: 0.16, afl: 0.16 },
      titles: ['Tau auf dem Geländer', 'Nichts mitnehmen', 'Als der Regen aufhörte', 'Taube auf Dach {n}', 'Bis hierher', 'Letztes Licht, Ostseite', 'Zeit, zu gehen'],
    },
  });

  /* Rhythmus-Zellen über zwei Takte (Schläge, negativ = Pause) und Schlusswendungen */
  const CELLS = {
    weit: { m: [[3, 1, 4], [4, 2, 2], [1.5, 0.5, 2, 4], [2, 1, 1, 4], [3, 0.5, 0.5, 4], [6, 1, 1], [1, 1, 2, 4], [2.5, 0.5, 1, 4], [1, 3, 4], [-1, 1, 2, 4], [0.5, 0.5, 3, 4], [3, 1, 2, 2], [4, 3, 1], [-2, 1, 1, 3, 1]], c: [[8], [2, 6], [1, 1, 6], [3, 5], [4, 4], [1.5, 0.5, 6]] },
    lied: { m: [[1, 1, 2, 1, 1, 2], [1.5, 0.5, 2, 1, 1, 2], [2, 1, 1, 3, 1], [-0.5, 0.5, 1, 2, 1, 3], [1, 0.5, 0.5, 2, 4], [3, 1, 1, 1, 2], [0.5, 0.5, 1, 2, 3, 1], [2, 2, 1, 3], [-1, 1, 1, 1, 3, 1]], c: [[2, 6], [1, 1, 6], [1, 2, 5], [1.5, 0.5, 2, 4], [3, 5]] },
    zug: { m: [[4, 4], [3, 1, 4], [6, 2], [2, 2, 4], [1.5, 1.5, 1, 4], [3, 3, 2], [4, 2, 2], [-2, 2, 4], [1, 1, 2, 4], [3, 0.5, 0.5, 4]], c: [[8], [6, 2], [4, 4], [2, 6], [3, 5]] },
  };

  const pick = (r, a) => a[(r() * a.length) | 0];
  const words = (s) => s.split(' ');

  /* ---------- Akkorde setzen: enge Bewegung, unten weit, oben eng ---------- */
  function voicing(key, c, n, lo, hi, prev, sung) {
    const pcs = []; let iv = c.iv;
    // Töne, die an einem langen Melodieton einen Halbton reiben, fallen weg (Grundton und Terz bleiben)
    if (sung && sung.length) { const rub = (i) => i !== 0 && i !== 3 && i !== 4 && sung.some((m) => { const d = mod(key + c.r + i - m, 12); return d === 1 || d === 11; }), k = iv.filter((i) => !rub(i)); if (k.length >= 2) iv = k; }
    const order = n >= iv.length ? iv.slice() : iv.length === 5 ? [iv[1], iv[3], iv[4], iv[0], iv[2]].slice(0, n) : iv.slice(0, n);
    for (const i of order) pcs.push(mod(key + c.r + i, 12));
    const dbl = [mod(key + c.r + (iv[iv.length > 2 ? 2 : 1] || 7), 12), mod(key + c.r, 12)]; let di = 0; while (pcs.length < n) pcs.push(dbl[di++ % 2]);
    let best = null, bs = 1e9; const cur = new Array(n);
    const rec = (k, used, last) => {
      if (k === n) {
        let s = 0;
        if (prev && prev.length === n) for (let i = 0; i < n; i++) { const d = Math.abs(cur[i] - prev[i]); s += d + (d > 7 ? 6 : 0); } else for (let i = 0; i < n; i++) s += Math.abs(cur[i] - (lo + ((hi - lo) * (i + 0.6)) / n)) * 0.7;
        if (prev && prev.length === n) s += Math.abs(cur[n - 1] - prev[n - 1]) * 0.6;
        if (sung) for (const m of sung) for (let i = 0; i < n; i++) { const d = Math.abs(cur[i] - m); if (d === 1) s += 16; else if (d === 13) s += 11; }
        const mid = (lo + hi) / 2; s += Math.abs((cur[0] + cur[n - 1]) / 2 - mid) * 0.35;
        if (s < bs) { bs = s; best = cur.slice(); }
        return;
      }
      const need = last < 53 ? 5 : last < 60 ? 3 : 2;
      for (let j = 0; j < n; j++) if (!(used & (1 << j))) for (let p = Math.max(lo, last + need), q = p + mod(pcs[j] - p, 12); q <= hi; q += 12) { cur[k] = q; rec(k + 1, used | (1 << j), q); }
    };
    rec(0, 0, -99);
    return best || pcs.map((p, i) => lo + mod(p - lo, 12) + (i > 2 ? 12 : 0)).sort((a, b) => a - b);
  }
  /* Tonleiter passend zum Akkord: akkordfremde Halbtonnachbarn weichen */
  function scaleFor(song, c) {
    const k = 's' + c.s; if (song.sc[k]) return song.sc[k];
    const ct = new Set(c.iv.map((i) => mod(c.r + i, 12))), out = new Set(ct);
    for (const p of song.scale) if (!ct.has(p) && !(!song.scale.includes(mod(p + 1, 12)) && ct.has(mod(p + 1, 12))) && !(!song.scale.includes(mod(p - 1, 12)) && ct.has(mod(p - 1, 12)))) out.add(p);
    return (song.sc[k] = [...out].map((p) => mod(p + song.key, 12)).sort((a, b) => a - b));
  }
  const tones = (song, c) => c.iv.map((i) => mod(song.key + c.r + i, 12));
  const near = (pcs, x, dir) => { for (let d = 0; d < 12; d++) { const a = dir >= 0 ? x + d : x - d, b = dir >= 0 ? x - d : x + d; if (pcs.includes(mod(a, 12))) return a; if (pcs.includes(mod(b, 12))) return b; } return x; };
  const step = (pcs, x, n) => { let p = x, k = Math.abs(n), s = Math.sign(n); while (k > 0) { p += s; if (pcs.includes(mod(p, 12))) k--; if (Math.abs(p - x) > 24) break; } return p; };

  /* Wie viele Schläge lang ein Ton gegen Grundton, Terz oder Quinte des liegenden Akkords reibt */
  function rubs(song, prog, n) {
    let t = 0; for (let b = n.b; b < n.b + n.d - 0.01; b += 1) { const c = prog[Math.floor(b / song.beats) % prog.length], w = Math.min(1, n.b + n.d - b), ct = tones(song, c), pc = mod(n.p, 12); if (ct.includes(pc) && !(c.iv.length > 3 && pc === ct[0] && ct.includes(mod(pc - 1, 12)))) continue; if (ct.slice(0, 3).some((q) => mod(pc - q, 12) === 1 || mod(pc - q, 12) === 11)) t += w; } return t;
  }

  /* ---------- Themen ----------
   * Gut fünfzig Entwürfe aus Motiv, Antwort, versetztem Motiv und Schluss; der beste nach einfachen Regeln gewinnt:
   * ein klarer Höhepunkt in der zweiten Hälfte, ein großer Sprung, danach Schritte, Ruhe auf Akkordtönen. */
  function* makeTheme(song, r, prog, bars, opt) {
    const beats = song.beats, at = (b) => prog[Math.floor(b / beats) % prog.length], C = CELLS[opt.cells], [lo, hi] = opt.range; let best = null, bs = -1e9;
    for (let t = 0; t < 56; t++) {
      if (t % 4 === 3) yield;
      const m1 = pick(r, C.m), c1 = pick(r, C.c), m2 = r() < 0.62 ? m1 : pick(r, C.m), c2 = pick(r, C.c), notes = [];
      const jump = r() < opt.leap * 1.6, steps = m1.map((_, i) => (i === 1 && jump ? pick(r, [3, 4, 4, 5, 7]) : pick(r, i > 1 && jump ? [-1, -1, -2, -1, 1] : [1, 1, 2, -1, -1, -2, 2, -3, 3])));
      const shift = pick(r, [1, 2, 2, 3, -1, 0]);
      let p = near(tones(song, at(0)), lo + 2 + ((r() * (hi - lo) * 0.45) | 0), 1), b = 0; const start = p;
      const put = (cell, st, from, end) => {
        let q = from, first = true;
        cell.forEach((d, i) => {
          if (d < 0) { b -= d; return; }
          const c = at(b), sc = scaleFor(song, c), ct = tones(song, c); if (!first) q = step(sc, q, st ? st[i] : pick(r, [-1, -1, -2, 1, 2, 1])); first = false;
          if (b % beats === 0 || d >= 2) { if (!(opt.sus && d >= 3 && r() < 0.2)) q = near(ct, q, st && st[i] > 0 ? 1 : -1); } else q = near(sc, q, 1);
          while (q > hi) q -= 12; while (q < lo) q += 12;
          if (end && i === cell.length - 1) q = near(end === 2 ? [mod(song.key + c.r, 12), mod(song.key + c.r + 7, 12)] : ct, q, -1);
          notes.push({ b, d, p: q }); b += d;
        });
        return q;
      };
      p = put(m1, steps, p, 0); p = put(c1, null, step(scaleFor(song, at(b)), p, pick(r, [-1, 1, 1, -2])), 1);
      if (bars > 4) { const s = near(tones(song, at(b)), step(scaleFor(song, at(b)), start, shift), 1); p = put(m2, steps, s, 0); put(c2, null, step(scaleFor(song, at(b)), p, pick(r, [-1, -1, 1, -2])), 2); }
      let sc = 0, pk = 0, mn = 200, mx = 0, same = 0, st = 0;
      notes.forEach((n, i) => {
        if (n.p > mx) { mx = n.p; pk = n.b; } if (n.p < mn) mn = n.p; if (!i) return; const d = n.p - notes[i - 1].p, a = Math.abs(d);
        if (a === 0) same++; else if (a <= 2) st++; if (a > 9 && a !== 12) sc -= 3; if (a === 6) sc -= 2.5; if (a === 11) sc -= 4;
        if (i > 1) { const e = notes[i - 1].p - notes[i - 2].p; if (Math.abs(e) >= 5 && Math.sign(e) === Math.sign(d) && a > 2) sc -= 2.5; if (Math.abs(e) >= 5 && Math.sign(e) !== Math.sign(d) && a <= 2) sc += 1.2; }
      });
      for (const n of notes) if (n.d >= 1.5) sc -= rubs(song, prog, n) * 0.9;
      const span = mx - mn, tot = bars * beats, rel = pk / tot, ratio = st / Math.max(1, notes.length - 1);
      sc += span >= 7 && span <= 15 ? 2.5 : -Math.abs(span - 11) * 0.5; sc += rel > 0.45 && rel < 0.82 ? 2.2 : 0; sc += 2.4 - Math.abs(ratio - 0.55) * 5; sc -= Math.max(0, same - 1) * 1.6; sc -= notes.filter((n) => n.p === mx).length > 2 ? 1.4 : 0; sc += r() * 1.2;
      if (sc > bs) { bs = sc; best = notes; }
    }
    return best;
  }
  /* Variante: Schlussnoten bleiben, dazwischen Verzierungen und kleine Umwege */
  function vary(song, r, th, prog, up) {
    const out = []; const beats = song.beats;
    th.forEach((n, i) => {
      const c = prog[Math.floor(n.b / beats) % prog.length], sc = scaleFor(song, c), nx = th[i + 1]; let p = n.p + up;
      if (nx && n.d >= 2 && r() < 0.4) { const q = near(sc, nx.p + up + (r() < 0.5 ? 1 : -1) * 2, 1), d = n.d >= 3 ? 1 : 0.5; out.push({ b: n.b, d: n.d - d, p }); out.push({ b: n.b + n.d - d, d, p: q }); } else if (n.d >= 4 && r() < 0.3) { out.push({ b: n.b, d: 1, p: step(sc, p, 1) }); out.push({ b: n.b + 1, d: n.d - 1, p }); } else out.push({ b: n.b, d: n.d, p });
    });
    return out;
  }
  /* Freies Solo: kurze Anläufe auf lange, gezogene Töne; Phrase A zweimal, dann B – die alte Bluesform */
  function makeSolo(song, r, prog, bars, opt) {
    const beats = song.beats, at = (b) => prog[Math.floor(b / beats) % prog.length], [lo, hi] = opt.range, minor = song.scale.includes(3) && !song.scale.includes(4), blue = (minor ? [0, 3, 5, 6, 7, 10] : [0, 2, 4, 7, 9, 11]).map((x) => mod(x + song.key, 12)), pent = blue.filter((x) => x !== mod(song.key + 6, 12));
    const phrase = (len, high) => {
      const ev = []; let b = r() < 0.5 ? 0 : pick(r, [0.5, 1, 1.5]); const tgt = lo + (hi - lo) * (high ? 0.72 : 0.45) + (r() - 0.5) * 6;
      const n1 = pick(r, [1, 2, 3, 3, 4]), dur = pick(r, [0.5, 0.5, 1 / 3, 0.75, 0.25]); let off = pick(r, [-4, -3, -2, 2, 3]);
      for (let i = 0; i < n1; i++) { ev.push({ b, d: dur, o: off, k: 'run' }); b += dur; off += off < 0 ? 1 : -1; if (off === 0) off = pick(r, [1, -1]); }
      const L = pick(r, [2, 2.5, 3, 4]); ev.push({ b, d: L, o: 0, k: 'long', bend: r() < 0.6 ? pick(r, [-2, -1, -2]) : 0 }); b += L;
      if (b < len - 2 && r() < 0.8) { const n2 = pick(r, [1, 2, 2, 3]), d2 = pick(r, [0.5, 1, 0.75, 1 / 3]); for (let i = 0; i < n2; i++) { ev.push({ b, d: d2, o: -1 - i, k: 'run' }); b += d2; } const e = Math.min(len - b, pick(r, [2, 3, 4])); if (e > 0.9) ev.push({ b, d: e, o: -n2 - 1, k: 'long', bend: r() < 0.3 ? -1 : 0, fall: r() < 0.3 ? pick(r, [-2, -5, -12]) : 0 }); }
      return { ev, tgt };
    };
    const A = phrase(8, false), B = phrase(8, true), D = phrase(8, r() < 0.5), out = [], plan = bars >= 12 ? [A, null, A, null, B, D] : [A, null, B, D];
    const slot = (bars * beats) / plan.length;
    plan.forEach((ph, k) => {
      const base = k * slot; if (!ph) { if (r() < 0.5) return; ph = phrase(slot, r() < 0.3); ph = { ev: ph.ev.slice(-2), tgt: ph.tgt - 3 }; const s = ph.ev[0].b - 1; ph.ev = ph.ev.map((e) => ({ ...e, b: e.b - s })); }
      let anchor = null;
      for (const e of ph.ev) {
        const b = base + e.b; if (b >= bars * beats - 0.5) break; const ct = tones(song, at(b));
        if (anchor === null) anchor = near(tones(song, at(base + (ph.ev.find((x) => x.k === 'long') || e).b)), Math.round(ph.tgt), 1);
        let p = e.k === 'long' ? near(ct.filter((x) => pent.includes(x)).length ? ct.filter((x) => pent.includes(x)) : ct, step(pent, anchor, e.o), 1) : step(blue, anchor, e.o);
        while (p > hi + 2) p -= 12; while (p < lo - 3) p += 12; const d = Math.min(e.d, bars * beats - b); if (e.k === 'long' && rubs(song, prog, { b, d, p }) > 0.9) for (const o of [-2, 2, -3, 3, -1, 1, -4, 4]) if (pent.includes(mod(p + o, 12)) && rubs(song, prog, { b, d, p: p + o }) < 0.6) { p += o; break; } out.push({ b, d, p, bend: e.bend || 0, fall: e.fall || 0, run: e.k === 'run' });
      }
    });
    return out;
  }

  /* ---------- Komponist ---------- */
  class Composer {
    constructor(engine) {
      this.e = engine; this.on = false; this.q = []; this.song = null; this.bar = 0; this.next = 0; this.id = 0; this.list = 0;
      this.set = { mood: 'blues', key: -1, tempo: 1, dichte: 0.55, kraft: 0.5, melodie: 0.75, laenge: 1, raum: true };
      this.lock = {}; this.say = null; this.gap = 0; this.last = ''; this.work = null;
    }
    tell(m) { if (this.say) this.say(m); }
    start(seed, mood) { this.clear(); this.on = true; this.begin(seed === undefined ? (Math.random() * 4294967296) >>> 0 : seed >>> 0, mood); }
    stop() { this.on = false; this.work = null; this.song = null; this.clear(); this.tell({ t: 'stop' }); }
    skip(mood) { if (!this.on) return this.start(undefined, mood); this.clear(); this.gap = this.e.frame + this.e.fs * 1.6; this.song = null; this.work = null; this.tell({ t: 'gap' }); }
    clear() { this.q.length = 0; for (let p = 1; p < this.e.parts.length; p++) this.e.letGo(p); }
    at(f, fn) { const q = this.q; let a = 0, b = q.length; while (a < b) { const m = (a + b) >> 1; if (q[m].f <= f) a = m + 1; else b = m; } q.splice(a, 0, { f, fn }); }

    tick(frame) {
      const q = this.q; while (q.length && q[0].f <= frame) q.shift().fn();
      if (!this.on) return;
      if (this.work) { if (frame % ZW.BLOCK === 0) { const x = this.work.next(); if (x.done) this.ready(x.value); } return; }
      if (!this.song) { if (frame >= this.gap) this.begin((Math.random() * 4294967296) >>> 0); return; }
      if (frame >= this.next) this.genBar(frame);
    }

    begin(seed, mood) {
      const s = this.set, names = Object.keys(MOODS); let m = mood || s.mood;
      if (!MOODS[m]) { const r = ZW.rng(ZW.hash(seed, 'mood')); do m = pick(r, names); while (m === this.last); }
      this.last = m; this.song = null; this.work = this.write(seed, m);
    }
    /* Ein ganzes Stück auf einmal schreiben, für Werkzeuge und Tests */
    makeSong(seed, mood) { const w = this.write(seed, mood); let x; do x = w.next(); while (!x.done); return x.value; }
    /* Fertig geschrieben: Klänge und Raum einrichten, ansagen, loslegen */
    ready(song) {
      const s = this.set, e = this.e; this.work = null; this.song = song; this.bar = 0;
      for (const id in song.patches) { const p = PART[id]; if (this.lock[p]) continue; const pr = ZW.preset(song.patches[id]); e.setPatch(p, ZW.presetValues(pr.id), pr.fm ? 1 : 0, false); this.tell({ t: 'patch', p, id: pr.id }); }
      if (s.raum) { for (const k in song.room) { e.setRoom(RI[k], song.room[k]); } this.tell({ t: 'raum', v: Array.from(e.RT) }); }
      e.bpm = song.bpm * s.tempo; for (const p of e.parts) { p.mBriT = 0; p.mLevT = 1; }
      this.next = e.frame + Math.round(e.fs * 0.25);
      this.tell({ t: 'song', seed: song.seed, mood: song.mood, title: song.title, key: song.key, scale: song.scaleName, bpm: song.bpm, bars: song.bars, pcs: song.scale.map((x) => mod(x + song.key, 12)), form: song.sections.map((x) => [x.name, x.bars, x.int]) });
    }

    /* Als Generator, damit der Audio-Thread das Schreiben in kleinen Häppchen zwischen die Klangblöcke schieben kann */
    *write(seed, mood) {
      const M = MOODS[mood], r = ZW.rng(ZW.hash(seed, mood, 'song')), s = this.set;
      const scaleName = pick(r, M.scales), scale = SCALES[scaleName], major = scale.includes(4) && mood !== 'basar';
      const key = s.key >= 0 ? s.key : pick(r, [0, 2, 2, 4, 5, 7, 9, 9, 10, 3, 1]);
      const bpm = Math.round((M.bpm[0] + r() * (M.bpm[1] - M.bpm[0])) * 10) / 10;
      const song = { seed, mood, M, key, scale, scaleName, bpm, beats: M.beats, sc: {} };
      const P = (major ? M.progMaj : M.progMin) || M.progMin || M.progMaj; const parse = (x) => words(x).map(chord);
      song.prog = { A: parse(pick(r, P.A)), B: parse(pick(r, P.B)) };
      // Form nach Länge
      let form = M.form.map((f) => f.slice()); if (s.laenge < 0.8) form = form.filter((_, i) => i === 0 || i === 1 || i === form.length - 1 || i === form.length - 2); else if (s.laenge > 1.3) { const mid = form.slice(1, -1); form = [form[0], ...mid, ...mid.map((f) => [f[0], f[1], Math.min(1, f[2] * 1.08), f[3], f[4], f[5]]), form[form.length - 1]]; }
      song.sections = form.map(([name, bars, int, pr, theme, lay], i) => ({ name, bars, int, pr, theme, lay, i })); song.bars = song.sections.reduce((a, x) => a + x.bars, 0);
      // Themen
      const opt = { cells: M.cells, range: M.range, leap: M.leap, sus: true }, T = (song.themes = {});
      T.A = yield* makeTheme(song, ZW.rng(ZW.hash(seed, 'A')), song.prog.A, 8, opt); T.B = yield* makeTheme(song, ZW.rng(ZW.hash(seed, 'B')), song.prog.B, 8, { ...opt, leap: opt.leap * 0.6 });
      T.A2 = vary(song, ZW.rng(ZW.hash(seed, 'A2')), T.A, song.prog.A, 0);
      const pa = {}; for (const id in M.patches) pa[id] = pick(r, words(M.patches[id])); song.patches = pa;
      const R = M.room, room = { rti: R.rti[0] + r() * (R.rti[1] - R.rti[0]), rsz: R.rsz, rdm: R.rdm, dsy: R.dsy, dfb: R.dfb, dti: R.dti || 0.46, arg: R.arg, awi: R.awi, ath: R.ath, aci: R.aci, afl: R.afl }; song.room = room;
      // Muster, die das ganze Stück über gelten
      song.seqPat = this.seqPattern(ZW.rng(ZW.hash(seed, 'seq'))); song.arpPat = this.arpPattern(ZW.rng(ZW.hash(seed, 'arp'))); song.arp2 = this.arpPattern(ZW.rng(ZW.hash(seed, 'arp2')));
      song.timp = pick(r, ['X.....x.X...x.x.', 'X...x...X..x..x.', 'X.....X...x.X...', 'X..x..X.x...X.x.', 'X.......X.x.x.xx']); song.hand = pick(r, ['D..s..D.D.s.s..s', 'D.ss..D...D.s.s.', 'D..sD.s.D.D.s.ss', 'D.s.s.D.D..ss.s.']); song.broken = pick(r, [[0, 2, 3, 2, 4, 2, 3, 2], [0, 1, 2, 3, 4, 3, 2, 1], [0, 2, 1, 2, 3, 2, 1, 2], [0, 2, 3, 4, 3, 2, 3, 1]]);
      const wd = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'November', 'Dezember', 'Februar']; song.title = pick(r, M.titles).replace('{n}', 3 + ((r() * 46) | 0)).replace('{s}', 38 + ((r() * 90) | 0)).replace('{k}', 2 + ((r() * 4) | 0)).replace('{w}', pick(r, wd));
      song.pv = null; song.cv = null; song.solo = {}; yield;
      for (const S of song.sections) if (S.lay.lead === 'solo' || S.lay.lead === 'raga') { this.soloOf({ song, S, prog: song.prog[S.pr] }); yield; }
      return song;
    }
    seqPattern(r) {
      const base = pick(r, ['R.RRO.R5R.RRO.57', 'RROR5ROR7ROR5R3R', 'R.O.R.5.R.O.7.5.', 'RRORRRORRR5RO.7.', 'R..RO..RR..5O.7.', 'ROR5ROR3ROR5RO7O']); return base.split('').map((c, i) => ({ c, v: i % 4 === 0 ? 0.86 : 0.5 + 0.22 * r() }));
    }
    arpPattern(r) { const n = pick(r, [6, 8, 8, 5, 7]), kind = (r() * 4) | 0, a = []; for (let i = 0; i < n; i++) a.push(kind === 0 ? i : kind === 1 ? n - 1 - i : kind === 2 ? (i % 2 ? i + 2 : i) : [0, 2, 4, 3, 1, 5, 2, 6][i % 8]); return a; }

    /* Einen Takt schreiben */
    genBar(frame) {
      const song = this.song, e = this.e, fs = e.fs, set = this.set, M = song.M; let k = this.bar, sec = 0; while (sec < song.sections.length && k >= song.sections[sec].bars) k -= song.sections[sec++].bars;
      if (sec >= song.sections.length) { this.clear(); this.song = null; this.gap = frame + fs * (4.5 + 3 * Math.random()); this.tell({ t: 'gap' }); return; }
      const S = song.sections[sec], nextS = song.sections[sec + 1], prog = song.prog[S.pr], c = prog[k % prog.length], c1 = prog[(k + 1) % prog.length], r = ZW.rng(ZW.hash(song.seed, 'bar', this.bar)), beats = song.beats;
      const lastBar = k === S.bars - 1, final = sec === song.sections.length - 1, t0 = this.next / fs;
      let bd = 60 / (song.bpm * set.tempo); if (M.rub) bd *= 1 + M.rub * Math.sin(this.bar * 1.7 + (song.seed % 7)) + (lastBar ? M.rub * 1.3 : 0) + (final && k >= S.bars - 2 ? 0.12 : 0); e.bpm = 60 / bd;
      const kraft = Math.max(0, Math.min(1, S.int * (0.55 + 0.9 * set.kraft))), dens = set.dichte, lay = S.lay, rnd = (tag) => ZW.rng(ZW.hash(song.seed, tag, this.bar));
      const T = (b) => t0 + b * bd, hum = (x) => (r() + r() - 1) * x;
      const ctx = { song, S, k, c, c1, r, bd, T, hum, kraft, dens, lastBar, final, beats, prog, nextS, set, rnd, sec, t0 };
      this.tell({ t: 'bar', bar: this.bar, sec, chord: chordName(song.key, c), pcs: tones(song, c), scale: scaleFor(song, c) });
      for (const p of ['pad', 'brass', 'lead', 'bass', 'seq', 'keys', 'bell', 'choir']) { e.parts[PART[p]].mBriT = (kraft - 0.5) * 0.42; if (p !== 'seq') e.parts[PART[p]].mLevT = 1; }
      if (lay.pad) this.pad(ctx, lay.pad); if (lay.choir && (S.int > 0.65 || dens > 0.25)) this.choir(ctx, lay.choir); if (lay.bass) this.bass(ctx, lay.bass); if (lay.seq) this.seq(ctx, lay.seq); if (lay.bell && dens > 0.08) this.bell(ctx, lay.bell); if (lay.keys) this.keys(ctx, lay.keys);
      const mel = this.sings(sec, k); if (lay.brass) this.brass(ctx, lay.brass, mel); if (lay.lead) this.lead(ctx, lay.lead, mel); if (lay.perc) this.perc(ctx, lay.perc);
      this.next += Math.round(beats * bd * fs); this.bar++;
    }
    /* Spielt in dieser Phrase (acht Takte) jemand die Melodie? Ab 75 % immer, bei 0 nie. */
    sings(sec, k) { return ZW.rng(ZW.hash(this.song.seed, 'mel', sec, k >> 3))() < this.set.melodie * 1.34; }
    /* Lange Melodietöne der nächsten n Takte, damit die Begleitung ihnen Platz macht */
    sung(x, n) {
      const { S, song, k, beats } = x, L = S.lay, out = []; if (!this.sings(x.sec, k)) return out;
      const th = song.themes[S.theme], from = (k % 8) * beats, take = (list, a, up) => { for (const q of list) if (q.b < a + n * beats && q.b + q.d > a && q.d >= 1.5) out.push(q.p + (up || 0)); };
      if (th && (L.brass === 'theme' || L.brass === 'duo' || L.brass === 'full' || L.keys === 'song')) take(th, from); if (th && L.lead === 'theme') take(th, from, this.lift(th)); if (L.lead === 'solo' || L.lead === 'raga') take(this.soloOf(x), k * beats); return out;
    }
    lift(th) { return th.reduce((a, n) => a + n.p, 0) / th.length < 66 ? 12 : 0; }
    soloOf(x) { const { song, S } = x, key = S.theme + S.i; return song.solo[key] || (song.solo[key] = makeSolo(song, ZW.rng(ZW.hash(song.seed, S.theme, S.lay.lead === 'raga' ? 1 : 0)), x.prog, S.bars, { range: S.theme === 'solo2' ? [song.M.range[0] + 5, song.M.range[1] + 4] : song.M.range })); }
    /* t in Sekunden (absolut), d Dauer, g Spielgeste */
    note(part, t, d, n, v, g) {
      const e = this.e, p = PART[part], id = 'c' + ++this.id, fs = e.fs; if (g) g.dur = d;
      this.at(Math.max(e.frame, Math.round(t * fs)), () => { e.noteOn(p, n, Math.max(0.05, Math.min(1, v)), id, g || null); }); this.at(Math.round((t + d) * fs), () => e.noteOff(p, id));
    }
    hit(type, t, v, n, pan, rise) { const e = this.e; this.at(Math.max(e.frame, Math.round(t * e.fs)), () => e.hit(type, Math.max(0, Math.min(1, v)), n, pan, rise)); }

    /* ---------- Spielweisen ---------- */
    most(x) { return x.beats * x.bd > 3.1 ? 2 : 4; } // langsame Stücke schlagen Flächen alle zwei Takte neu an, schnelle alle vier
    span(x) { const m = this.most(x); let n = 1; while (x.k + n < x.S.bars && x.prog[(x.k + n) % x.prog.length].s === x.c.s && n < m) n++; return Math.min(n, m - (x.k % m)); } // so viele Takte bleibt der Akkord liegen
    fresh(x) { return x.k % this.most(x) === 0 || x.prog[(x.k - 1) % x.prog.length].s !== x.c.s; }
    pad(x, kind) {
      const { song, c, r, T, kraft, bd } = x; if (!this.fresh(x)) return; const slow = kind === 'slow', n = kraft > 0.6 ? 5 : 4, bars = this.span(x), v = (song.pv = voicing(song.key, c, n, 48, slow ? 72 : 75, song.pv && song.pv.length === n ? song.pv : null, this.sung(x, bars))), len = bars * x.beats * bd;
      // Vorhalt: die Terz kommt manchmal eine Stufe höher und löst sich erst nach zwei Schlägen auf
      const third = c.iv[1] === 3 || c.iv[1] === 4 ? mod(song.key + c.r + c.iv[1], 12) : -1, held = !slow && len > 3.5 && r() < 0.34 ? v.findIndex((p, i) => i > 0 && mod(p, 12) === third && !v.includes(step(scaleFor(song, c), p, 1))) : -1;
      v.forEach((p, i) => {
        const t = T(0) + (slow ? r() * 0.9 : i * 0.035 + r() * 0.05), vel = (slow ? 0.42 : 0.46) + 0.26 * kraft + (i === n - 1 ? 0.05 : 0), g = () => ({ sw: 0.18 + 0.4 * kraft, st: len * (0.35 + 0.3 * r()) });
        if (i === held) { const w = bd * 2; this.note('pad', t, w * 1.05, step(scaleFor(song, c), p, 1), vel, g()); this.note('pad', T(2), len - w, p, vel * 0.95, g()); } else this.note('pad', t, len * (slow ? 1.02 : 0.985), p, vel, g());
      });
    }
    choir(x, kind) {
      const { song, c, r, T, kraft } = x;
      if (kind === 'call') { if (x.k % 4 === 1 || (x.k % 4 === 3 && r() < 0.5)) { const sc = scaleFor(song, c); let p = near([song.key, mod(song.key + 7, 12)], 69 + ((r() * 5) | 0), 1), b = r() < 0.5 ? 0 : 0.5; const L = [2, 0.33, 0.33, 0.34, 2.4]; for (const d of L) { this.note('choir', T(b), d * x.bd * 1.03, p, 0.62 + 0.2 * r(), { sw: 0.5, st: 0.6, sc: -1, sct: 0.2, vb: 0.18, vd: 0.4 }); p = step(sc, p, pick(r, [1, -1, -1, -2])); b += d; } } return; }
      if (!this.fresh(x)) return; const soft = kind === 'soft'; if (soft && x.dens < 0.35) return; const bars = this.span(x), v = (song.cv = voicing(song.key, c, 3, 57, 76, song.cv, this.sung(x, bars))), len = bars * x.beats * x.bd;
      v.forEach((p, i) => this.note('choir', T(0) + 0.05 + r() * 0.2, len * 0.97, p, (soft ? 0.34 : 0.48) + 0.22 * kraft, { sw: 0.25 + 0.4 * kraft, st: len * 0.5, vb: 0.07, vd: 0.8 }));
    }
    bass(x, kind) {
      const { song, c, r, T, kraft, bd, beats } = x, low = (o) => { let p = 28 + mod(song.key + c.b + (o || 0) - 28, 12); return p < 28 ? p + 12 : p; }, root = low();
      if (kind === 'drone') { if (x.k % 4 === 0) { const n = Math.min(4, x.S.bars - x.k) * beats * bd, ped = 28 + mod(song.key - 28, 12); this.note('bass', T(0), n * 1.01, ped, 0.55 + 0.25 * kraft, { sw: 0.3 * kraft + 0.1, st: n * 0.5 }); if (kraft > 0.4 || r() < 0.5) this.note('bass', T(0) + 0.3, n * 0.98, ped + (r() < 0.6 ? 12 : 7), 0.38 + 0.2 * kraft); } return; }
      if (kind === 'pulse8') { for (let i = 0; i < 8; i++) this.note('bass', T(i * 0.5), bd * 0.44, root + (i === 7 && r() < 0.4 ? 7 : 0), i % 2 ? 0.45 : 0.62 + 0.2 * kraft); return; }
      if (kind === 'walk') { this.note('bass', T(0) + this.j(r), bd * 2.35, root, 0.62); if (r() < 0.75) this.note('bass', T(2.5) + this.j(r), bd * 1.2, r() < 0.6 ? root + 7 : root + 12, 0.46); if (r() < 0.35) { const nx = 28 + mod(song.key + x.c1.b - 28, 12); this.note('bass', T(3.5), bd * 0.5, nx + (r() < 0.5 ? 1 : -1), 0.44); } return; }
      if (this.fresh(x)) { const n = this.span(x) * beats * bd; this.note('bass', T(0), n * 0.97, root, 0.5 + 0.25 * kraft, { sw: 0.2 + 0.2 * kraft, st: n * 0.4 }); if (r() < 0.4 * x.dens + 0.15) this.note('bass', T(2) + n - beats * bd, bd * 1.9, root + 7, 0.36); }
    }
    j(r) { return (r() + r() - 1) * 0.014; }
    seq(x, kind) {
      const { song, c, T, bd, kraft, k, S } = x, e = this.e, part = e.parts[PART.seq], prog = (k + 1) / S.bars; part.mLevT = kind === 'rise' ? 0.35 + 0.65 * prog : kind === 'fade' ? Math.max(0, 1 - prog) : kind === 'dip' ? 0.6 : 1; if (kind === 'rise' && k === 0) part.mLev = 0.15;
      const slow = Math.sin((this.bar / 8) * Math.PI * 2); part.mBriT = (kind === 'rise' ? -0.9 + 1.0 * prog : kind === 'fade' ? -0.2 - 0.8 * prog : kind === 'dip' ? -0.6 + 0.25 * slow : (kraft - 0.5) * 0.6 + 0.22 * slow);
      const root = 36 + mod(song.key + c.b - 36, 12), th = c.iv.length > 2 ? c.iv[1] : 7, sv = c.iv.length > 3 ? c.iv[3] % 12 : 10, r = x.rnd('sq'), mut = ZW.rng(ZW.hash(song.seed, 'mut', this.bar >> 2)), a = (mut() * 16) | 0, b = (mut() * 16) | 0;
      const rel = mod(c.r - c.b, 12);
      song.seqPat.forEach((s, i) => { let ch = s.c; if (x.dens > 0.45 && (i === a || i === b)) ch = pick(mut, ['O', '5', '3', '.', 'R']); if (x.dens < 0.3 && i % 2 && r() < 0.6) ch = '.'; if (ch === '.') return; const o = ch === 'R' ? 0 : ch === 'O' ? 12 : ch === '5' ? rel + 7 : ch === '3' ? rel + th + 12 : rel + sv; this.note('seq', T(i * 0.25), bd * 0.25 * (ch === 'O' ? 0.55 : 0.8), root + o, s.v * (0.72 + 0.36 * kraft)); });
    }
    bell(x, kind) {
      const { song, c, r, T, bd, kraft, dens, k } = x, ct = tones(song, c), lad = []; for (let p = 67; p < 98; p++) if (ct.includes(mod(p, 12))) lad.push(p); const g = (i) => lad[Math.max(0, Math.min(lad.length - 1, i))];
      if (kind === 'riff') { const sc = scaleFor(song, c), base = near([song.key], 60, 1), pt = song.arpPat; for (let i = 0; i < 16; i++) { const q = pt[(i + k * 3) % pt.length]; if (i % 2 && r() > 0.35 + 0.5 * dens) continue; this.note('bell', T(i * 0.25) + this.j(r), bd * 0.4, step(sc, base, (q % 6) + (i % 8 === 0 ? 0 : 0)) + (i % 8 === 0 ? 0 : 0), i % 4 === 0 ? 0.72 : 0.42 + 0.2 * r()); } return; }
      if (kind === 'sparse' || kind === 'tails') { if (kind === 'tails' && k % 4 !== 3) return; if (kind === 'sparse' && r() > 0.35 + 0.6 * dens) return; const n = pick(r, [2, 3, 4, 5]), o = (r() * 5) | 0, dir = r() < 0.6 ? 1 : -1, b0 = kind === 'tails' ? 2 : pick(r, [0, 1, 2, 2.5]), d = pick(r, [0.25, 0.5, 1 / 3]); for (let i = 0; i < n; i++) this.note('bell', T(b0 + i * d) + this.j(r), bd * 1.6, g(o + dir * i + (dir < 0 ? n : 0)), 0.4 + 0.3 * r()); return; }
      if (kind === 'chirp') { if (r() < 0.25 + 0.5 * dens) { const n = pick(r, [1, 2, 3]), b0 = pick(r, [0.5, 1.5, 2.5, 3]); for (let i = 0; i < n; i++) this.note('bell', T(b0 + i * 0.16), bd * 0.3, g(6 + ((r() * 5) | 0)), 0.22 + 0.2 * r()); } return; }
      if (kind === 'harp') { const low = near(ct, 50, 1), L = []; for (let p = low; p < low + 34; p++) if (ct.includes(mod(p, 12))) L.push(p); const up = Math.min(L.length, 7), st = dens > 0.6 ? 0.5 : 0.5, n = 8; for (let i = 0; i < n; i++) { const q = i < up ? i : 2 * up - 2 - i; if (i > 0 && r() > 0.62 + 0.4 * dens) continue; this.note('bell', T(i * st) + this.j(r) * 1.6, bd * 1.8, L[Math.max(0, q)], (i === 0 ? 0.62 : 0.4) + 0.16 * r() + 0.1 * kraft); } return; }
      const f = kind === 'arp16' ? 0.25 : 0.5, n = 4 / f, pt = kind === 'arp16' ? song.arp2 : song.arpPat, shift = [0, 1, 0, 2][k % 4];
      for (let i = 0; i < n; i++) { if (i % 4 && r() > 0.5 + 0.5 * dens) continue; this.note('bell', T(i * f) + this.j(r), bd * f * 1.7, g(pt[(i + (this.bar * n)) % pt.length] + shift), (i % 4 === 0 ? 0.56 : 0.36) + 0.14 * r() + 0.12 * kraft); }
    }
    keys(x, kind) {
      const { song, c, r, T, bd, kraft, dens, k } = x;
      if (kind === 'comp') { const v = (song.kv = voicing(song.key, c, Math.min(5, Math.max(4, c.iv.length)), 50, 74, song.kv && song.kv.length === Math.min(5, Math.max(4, c.iv.length)) ? song.kv : null, this.sung(x, 1))); const root = 38 + mod(song.key + c.b - 38, 12), h = this.j(r); this.note('keys', T(0) + h, bd * 2.2, root, 0.55); v.forEach((p, i) => this.note('keys', T(0) + h + 0.02 + i * (0.014 + 0.02 * r()), bd * 2.3, p, 0.46 + 0.2 * kraft + 0.08 * r())); const b2 = pick(r, [2.5, 2.5, 2, 3]); v.slice(1).forEach((p, i) => this.note('keys', T(b2) + i * 0.013, bd * (4 - b2) * 0.95, p, 0.34 + 0.16 * kraft + 0.08 * r())); if (r() < 0.55 * dens) { const sc = scaleFor(song, c); let p = v[v.length - 1]; for (let i = 0; i < 3; i++) { p = step(sc, p, pick(r, [1, 1, 2, -1])); this.note('keys', T(3 + i / 3) + this.j(r), bd * 0.6, p, 0.36 + 0.1 * r()); } } return; }
      if (kind === 'fills') { if (r() > 0.3 + 0.5 * dens) return; const v = voicing(song.key, c, 4, 60, 84, null), up = r() < 0.6; const b0 = pick(r, [1, 2, 2.5]); (up ? v : v.slice().reverse()).forEach((p, i) => this.note('keys', T(b0 + i * 0.25) + this.j(r), bd * 2.2, p, 0.36 + 0.18 * r())); return; }
      // broken / song: linke Hand gebrochen, rechte Hand Thema
      const root = 40 + mod(song.key + c.b - 40, 12), ct = tones(song, c), L = [root]; for (let p = root + 5; p < root + 30 && L.length < 6; p++) if (ct.includes(mod(p, 12))) L.push(p);
      song.broken.forEach((q, i) => { if (i && r() > 0.72 + 0.28 * dens) return; this.note('keys', T(i * 0.5) + this.j(r) * 1.8 + (i ? 0.01 : 0), bd * (i ? 1.2 : 3.4), L[Math.min(L.length - 1, q)], (i === 0 ? 0.52 : 0.32) + 0.14 * kraft + 0.07 * r()); });
      if (kind === 'song') { const th = song.themes[x.S.theme] || song.themes.A; this.phrase(x, th, (n, t, d, i) => { if (this.sings(x.sec, k)) { this.note('keys', t + 0.018 + this.j(r) * 1.5, d * 1.05 + 0.2, n.p, 0.6 + 0.2 * kraft + 0.1 * r() + (n.d >= 2 ? 0.06 : 0)); if (n.d >= 3 && r() < 0.35) this.note('keys', t + 0.03, d, n.p - 12, 0.4); } }); }
    }
    phrase(x, th, fn) { const from = (x.k % 8) * x.beats, to = from + x.beats; th.forEach((n, i) => { if (n.b >= from && n.b < to) fn(n, x.T(n.b - from), n.d * x.bd, i, th[i + 1]); }); }
    line(x, part, n, t, d, nx, up, v) {
      const r = x.r, long = n.d * x.bd > 1.6, leg = nx && nx.b - (n.b + n.d) < 0.05, i = nx ? nx.p - n.p : 0, end = !leg;
      this.note(part, t + this.j(r), d * (leg ? 1.0 : 0.94) + (leg ? 0.05 : 0), n.p + (up || 0), v + 0.08 * r(), { sw: (long ? 0.45 : 0.15) + 0.45 * x.kraft, st: Math.max(0.35, d * (0.42 + 0.2 * r())), vb: long ? 0.16 + 0.14 * x.kraft : 0, vd: 0.45 + 0.25 * d * r(), sc: !n.b || r() < 0.22 ? pick(r, [-1, -2, -0.5]) : 0, sct: 0.16 + 0.12 * r(), fl: end && long && r() < 0.16 ? pick(r, [-2, -12]) : 0, ft: 0.7 });
    }
    brass(x, kind, mel) {
      const { song, c, r, T, bd, kraft, k, S } = x; const th = song.themes[S.theme] || song.themes.A;
      if (kind === 'farewell') { if (k === 0 || (k === 2 && r() < 0.6)) { const p = near([song.key, mod(song.key + 7, 12)], k ? 60 : 67, -1); this.note('brass', T(0), bd * 6.5, p, 0.6, { sw: 0.55, st: bd * 1.6, vb: 0.2, vd: 0.8, sc: -2, sct: 0.3, fl: k ? -12 : 0, ft: 2.2 }); } return; }
      if (kind === 'stabs') { if (k % 2 === 0) voicing(song.key, c, 4, 48, 70, null, this.sung(x, 1)).forEach((p, i) => this.note('brass', T(0) + i * 0.02, bd * 2.6, p, 0.6 + 0.2 * kraft, { sw: 0.5, st: 0.7 })); return; }
      if (!mel) return;
      this.phrase(x, th, (n, t, d, i, nx) => {
        const v = 0.6 + 0.24 * kraft; this.line(x, 'brass', n, t, d, nx, 0, v);
        if (kind === 'duo' || kind === 'full') { const ch = x.prog[Math.floor(n.b / x.beats) % x.prog.length], ct = tones(song, ch); if (n.d >= 1 || r() < 0.5) this.line(x, 'brass', { ...n, p: near(ct, n.p - 5, -1) }, t + 0.012, d, nx, 0, v * 0.82); if (kind === 'full' && n.d >= 2) this.line(x, 'brass', { ...n, p: near(ct, n.p - 12, -1) }, t + 0.02, d, nx, 0, v * 0.8); }
      });
      if (kind === 'full' && k % 4 === 0) voicing(song.key, c, 3, 45, 60, null, this.sung(x, 1)).forEach((p, i) => this.note('brass', T(0) + 0.03 * i, bd * 3.6, p, 0.55 + 0.2 * kraft, { sw: 0.5, st: 1.2 }));
    }
    lead(x, kind, mel) {
      const { song, r, kraft, S } = x;
      if (kind === 'theme') { if (!mel) return; const th = song.themes[S.theme] || song.themes.B, up = this.lift(th); this.phrase(x, th, (n, t, d, i, nx) => this.line(x, 'lead', n, t, d, nx, up && n.p + 12 <= 88 ? 12 : 0, 0.56 + 0.22 * kraft)); return; }
      if (!mel) return; const raga = kind === 'raga', solo = this.soloOf(x);
      const from = x.k * x.beats, to = from + x.beats;
      solo.forEach((n, i) => {
        if (n.b < from || n.b >= to) return; const nx = solo[i + 1], t = x.T(n.b - from), d = n.d * x.bd, leg = nx && nx.b - (n.b + n.d) < 0.05, sc = scaleFor(song, x.prog[Math.floor(n.b / x.beats) % x.prog.length]); const v = (n.run ? 0.5 : 0.66) + 0.2 * kraft + 0.1 * r();
        const p = raga ? near(sc, n.p, 1) : n.p;
        if (raga && !n.run && n.d >= 1.5) { const u = step(sc, p, 1); let q = t; for (const [w, o] of [[0.09, 1], [0.1, 0], [0.09, 1]]) { this.note('lead', q, w + 0.03, o ? u : p, v); q += w; } this.note('lead', q, d - (q - t) + (leg ? 0.05 : -0.05), p, v, { sw: 0.7, st: d * 0.4, vb: 0.3, vd: 0.5 }); return; }
        this.note('lead', t + this.j(r) * 1.4, d + (leg ? 0.05 : -0.04), p, v, { sw: n.run ? 0.2 : 0.6 + 0.35 * kraft, st: n.run ? 0.3 : Math.max(0.4, d * 0.45), vb: n.run ? 0 : 0.24 + 0.16 * kraft, vd: 0.5 + 0.3 * r(), sc: n.bend, sct: 0.28 + 0.22 * r(), fl: n.fall, ft: Math.min(1.4, d * 0.5) });
      });
    }
    perc(x, kind) {
      const { song, r, T, bd, kraft, k, S, lastBar, nextS, dens } = x, root = 36 + mod(song.key - 36, 12), tn = root > 44 ? root - 12 : root, fv = tn + 7 > 46 ? tn - 5 : tn + 7, big = 0.55 + 0.45 * kraft;
      const rise = () => { if (lastBar && nextS && nextS.int > S.int && kraft > 0.2) this.hit('swell', T(x.beats) - 2.4, 0.5 + 0.4 * nextS.int, 0, 0.3 - 0.6 * r(), 2.4); };
      if (kind === 'open') { if (k === 0) { this.hit('boom', T(0), 0.85); this.hit('metal', T(0) + 0.05, 0.45, 0, 0.3); } else if (k % 4 === 0 || (k === 2 && r() < 0.5)) this.hit('boom', T(0), 0.6); rise(); return; }
      if (kind === 'close') { if (k === 0) this.hit('boom', T(0), 0.75); if (lastBar) this.hit('boom', T(0), 0.5); return; }
      if (kind === 'clock') { for (let i = 0; i < 4; i++) this.hit('tick', T(i) + (i % 2 ? 0.012 : 0), i % 2 ? 0.46 : 0.6, 0, i % 2 ? 0.35 : -0.35); return; }
      if (kind === 'ticks') { for (let i = 0; i < 8; i++) if (r() < 0.55 + 0.5 * dens) this.hit(i % 2 ? 'hat' : 'tick', T(i * 0.5), 0.3 + 0.25 * r(), 0, r() - 0.5); if (k === 0) this.hit('boom', T(0), 0.8); rise(); if (lastBar && nextS && nextS.int > 0.55) for (let i = 0; i < 6; i++) this.hit('timp', T(2.5 + i * 0.25), 0.3 + 0.11 * i, i % 3 === 2 ? fv : tn, 0.2); return; }
      if (kind === 'brush') { for (let i = 0; i < 8; i++) if (i % 2 || r() < 0.4 * dens) this.hit('shake', T(i * 0.5 + (i % 2 ? 0.08 : 0)), 0.52 + 0.24 * r(), 0, 0.35); if (r() < 0.8) this.hit('tick', T(1) + 0.01, 0.5, 0, -0.3); if (r() < 0.8) this.hit('tick', T(3) + 0.01, 0.58, 0, -0.3); this.hit('drum', T(0), 0.46); if (r() < 0.4) this.hit('drum', T(2.5), 0.36); return; }
      if (kind === 'big') { if (k % 4 === 0) { this.hit('timp', T(0), big, tn); this.hit('boom', T(0), 0.6 + 0.3 * kraft); if (r() < 0.5) this.hit('metal', T(0), 0.35, 0, -0.4); } if (k % 4 === 3) { const p = pick(r, [[3, 3.5], [2.5, 3, 3.5], [3, 3.33, 3.67], [3.5]]); p.forEach((b, i) => this.hit('timp', T(b), 0.42 * big + 0.16 * i, i % 2 ? fv : tn, 0.15)); } else if (k % 4 === 2 && r() < 0.4) this.hit('timp', T(0), 0.5 * big, fv, 0.2); rise(); return; }
      if (kind === 'march') { this.hit('timp', T(0), big, tn); if (k % 2) { this.hit('timp', T(2.5), 0.5 * big, fv, 0.2); this.hit('timp', T(3), 0.62 * big, tn, 0.1); this.hit('timp', T(3.5), 0.72 * big, tn); } else this.hit('timp', T(2), 0.55 * big, tn); if (k % 4 === 0) { this.hit('boom', T(0), 0.8); this.hit('metal', T(0), 0.5, 0, 0.4); } rise(); return; }
      if (kind === 'hand') { song.hand.split('').forEach((c, i) => { if (c === '.') { if (r() < 0.2 * dens) this.hit('slap', T(i * 0.25), 0.2, 0, 0.3); return; } this.hit(c === 'D' ? 'hand' : 'slap', T(i * 0.25) + this.j(r) * 0.6, (c === 'D' ? 0.66 : 0.44) * big + 0.12 * r(), 0, c === 'D' ? -0.15 : 0.3); }); for (let i = 0; i < 8; i++) if (r() < dens) this.hit('shake', T(i * 0.5 + 0.25), 0.26, 0, 0.5); if (k % 8 === 0) this.hit('metal', T(0), 0.55, 0, -0.5); if (k % 4 === 0) this.hit('boom', T(0), 0.5 * big); return; }
      if (kind === 'chase') {
        const fill = lastBar || k % 8 === 7; song.timp.split('').forEach((c, i) => { if (fill && i >= 8) return; if (c !== '.') this.hit('timp', T(i * 0.25), (c === 'X' ? 0.9 : 0.55) * big, c === 'X' ? tn : fv, c === 'X' ? 0 : 0.2); });
        if (fill) for (let i = 0; i < 8; i++) this.hit(i % 3 === 2 ? 'drum' : 'timp', T(2 + i * 0.25), (0.42 + 0.07 * i) * big, i % 2 ? fv : tn, (i / 8 - 0.5) * 0.8);
        this.hit('snare', T(2), 0.62 * big, 0, 0); for (let i = 0; i < 16; i++) if (i % 4 === 2 || (i % 2 === 0 && r() < dens) || r() < 0.25 * dens) this.hit('hat', T(i * 0.25), i % 4 === 2 ? 0.55 : 0.28 + 0.15 * r(), 0, 0.3); if (k % 8 === 0) { this.hit('metal', T(0), 0.6, 0, 0.3); this.hit('boom', T(0), 0.8); } rise();
      }
    }
  }
  ZW.Composer = Composer; ZW.voicing = voicing; ZW.chordOf = chord; ZW.chordName = chordName;
})();
