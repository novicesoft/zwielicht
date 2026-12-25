/* Zwielicht – Parameter
 *
 * Eine Tabelle für alles, was man einstellen kann. Oberfläche und Klangerzeugung lesen dieselbe.
 * Diese Datei läuft dreifach: im Audio-Thread (addModule), im Hauptthread (<script>) und in Node.
 * Darum kein import/export, sondern ein gemeinsames Objekt ZW an globalThis.
 *
 * Zeile: id, Name, Minimum, Maximum, Startwert, Kurve, Einheit, [Stufen]
 * Kurven: lin, exp (logarithmisch, Minimum > 0), pow (unten feiner), step (Stufen), sw (Schalter)
 */
(function () {
  'use strict';
  const ZW = (globalThis.ZW = globalThis.ZW || {});

  const FEET = ["16'", "8'", "5⅓'", "4'", "2⅔'", "2'"];
  ZW.FEET_RATIO = [0.5, 1, 1.5, 2, 3, 4];

  const channel = [
    ['feet', 'Fußlage', 0, 5, 1, 'step', '', FEET],
    ['saw', 'Säge', 0, 1, 1, 'sw', ''],
    ['sqr', 'Rechteck', 0, 1, 0, 'sw', ''],
    ['pw', 'Pulsweite', 0.5, 0.96, 0.5, 'lin', '%'],
    ['pwm', 'PWM-Tiefe', 0, 1, 0, 'lin', '%'],
    ['pws', 'PWM-Tempo', 0.05, 20, 0.6, 'exp', 'Hz'],
    ['noi', 'Rauschen', 0, 1, 0, 'pow', '%'],
    ['hpf', 'HPF', 16, 8000, 16, 'exp', 'Hz'],
    ['reh', 'Reso H', 0, 1, 0, 'lin', '%'],
    ['lpf', 'LPF', 40, 16000, 1200, 'exp', 'Hz'],
    ['rel', 'Reso L', 0, 1, 0.1, 'lin', '%'],
    ['il', 'IL', 0, 1, 0, 'lin', '%'],
    ['al', 'AL', 0, 1, 0, 'lin', '%'],
    ['fa', 'Attack', 0.001, 6, 0.1, 'exp', 's'],
    ['fd', 'Decay', 0.01, 15, 0.8, 'exp', 's'],
    ['fr', 'Release', 0.01, 15, 0.6, 'exp', 's'],
    ['vcf', 'VCF', 0, 1, 1, 'lin', '%'],
    ['sin', 'Sinus', 0, 1, 0, 'lin', '%'],
    ['a', 'Attack', 0.001, 6, 0.02, 'exp', 's'],
    ['d', 'Decay', 0.01, 15, 0.8, 'exp', 's'],
    ['s', 'Sustain', 0, 1, 0.8, 'lin', '%'],
    ['r', 'Release', 0.01, 15, 0.5, 'exp', 's'],
    ['lvl', 'Pegel', 0, 1, 0.8, 'lin', '%'],
    ['ib', 'Anschlag Brillanz', 0, 1, 0.3, 'lin', '%'],
    ['iv', 'Anschlag Pegel', 0, 1, 0.4, 'lin', '%'],
    ['ab', 'Druck Brillanz', 0, 1, 0.3, 'lin', '%'],
    ['av', 'Druck Pegel', 0, 1, 0.1, 'lin', '%'],
  ];

  const shared = [
    ['mix', 'Mix I/II', 0, 1, 0.5, 'lin', 'mix'],
    ['det', 'Verstimmung II', -100, 100, 6, 'lin', 'ct'],
    ['bri', 'Brillanz', -1, 1, 0, 'lin', '±'],
    ['res', 'Resonanz', -1, 1, 0, 'lin', '±'],
    ['drv', 'Sättigung', 0, 1, 0.2, 'lin', '%'],
    ['kt', 'Filter folgt Taste', 0, 1, 0.45, 'lin', '%'],
    ['kbl', 'Brillanz tief', -1, 1, 0, 'lin', '±'],
    ['kbh', 'Brillanz hoch', -1, 1, 0, 'lin', '±'],
    ['kll', 'Pegel tief', -1, 1, 0, 'lin', '±'],
    ['klh', 'Pegel hoch', -1, 1, 0, 'lin', '±'],
    ['lfw', 'Welle', 0, 5, 0, 'step', '', ['Sinus', 'Säge auf', 'Säge ab', 'Rechteck', 'Zufall', 'Rauschen']],
    ['lfs', 'Tempo', 0.05, 60, 5.2, 'exp', 'Hz'],
    ['lvo', 'auf VCO', 0, 1, 0, 'pow', '%'],
    ['lvf', 'auf VCF', 0, 1, 0, 'pow', '%'],
    ['lva', 'auf VCA', 0, 1, 0, 'lin', '%'],
    ['tpb', 'Anschlag-Bend', -1, 1, 0, 'lin', '±'],
    ['als', 'Druck Tempo', 0, 1, 0, 'lin', '%'],
    ['alv', 'Druck Vibrato', 0, 1, 0.25, 'pow', '%'],
    ['alf', 'Druck Wah', 0, 1, 0, 'pow', '%'],
    ['por', 'Gleitzeit', 0, 3, 0, 'pow', 's'],
    ['pgl', 'Art', 0, 1, 0, 'step', '', ['Porta', 'Gliss']],
    ['vmo', 'Stimmen', 0, 2, 0, 'step', '', ['Poly', 'Mono', 'Unisono']],
    ['rsp', 'Ring Tempo', 0.5, 3000, 220, 'exp', 'Hz'],
    ['rdp', 'Ring Tiefe', 0, 1, 0, 'lin', '%'],
    ['rat', 'Ring Attack', 0.001, 5, 0.02, 'exp', 's'],
    ['rde', 'Ring Decay', 0.01, 10, 0.8, 'exp', 's'],
    ['rmo', 'Ring Anteil', 0, 1, 0, 'lin', '%'],
    ['cht', 'Chorus', 0, 3, 0, 'step', '', ['Aus', 'Chorus', 'Ensemble', 'Tremolo']],
    ['chs', 'Chorus Tempo', 0.05, 12, 0.6, 'exp', 'Hz'],
    ['chd', 'Chorus Tiefe', 0, 1, 0.5, 'lin', '%'],
    ['vox', 'Stimme', 0, 1, 0, 'lin', '%'],
    ['vow', 'Vokal', 0, 1, 0.5, 'lin', 'vokal'],
    ['age', 'Alterung', 0, 1, 0.35, 'lin', '%'],
    ['wid', 'Breite', 0, 1, 0.5, 'lin', '%'],
    ['oct', 'Oktave', -2, 2, 0, 'step', '', ['−2', '−1', '0', '+1', '+2']],
    ['vol', 'Lautstärke', 0, 1, 0.75, 'lin', '%'],
    ['pan', 'Panorama', -1, 1, 0, 'lin', 'pan'],
    ['sre', 'zum Hall', 0, 1, 0.45, 'lin', '%'],
    ['sde', 'zum Echo', 0, 1, 0.15, 'lin', '%'],
  ];

  /* Zweites Klangmodell für Dinge, die ein Zweikanal-Synth nicht gut kann: Tines, Klavier, Glocken. */
  const fm = [
    ['c1', 'Träger 1', 0.5, 16, 1, 'exp', '×'],
    ['m1', 'Modulator 1', 0.25, 20, 1, 'exp', '×'],
    ['i1', 'Biss 1', 0, 1, 0.3, 'pow', '%'],
    ['t1', 'Biss-Decay 1', 0.01, 10, 0.8, 'exp', 's'],
    ['c2', 'Träger 2', 0.5, 16, 1, 'exp', '×'],
    ['m2', 'Modulator 2', 0.25, 20, 14, 'exp', '×'],
    ['i2', 'Biss 2', 0, 1, 0.12, 'pow', '%'],
    ['t2', 'Biss-Decay 2', 0.01, 10, 0.12, 'exp', 's'],
    ['fmx', 'Mix 1/2', 0, 1, 0.4, 'lin', 'mix'],
    ['fat', 'Attack', 0.001, 3, 0.002, 'exp', 's'],
    ['fde', 'Decay', 0.05, 20, 3, 'exp', 's'],
    ['fsu', 'Sustain', 0, 1, 0, 'lin', '%'],
    ['fre', 'Release', 0.02, 12, 0.5, 'exp', 's'],
    ['fdt', 'Verstimmung', 0, 40, 3, 'lin', 'ct'],
    ['fvi', 'Anschlag Biss', 0, 1, 0.6, 'lin', '%'],
    ['fkl', 'Hohe Töne kürzer', 0, 1, 0.5, 'lin', '%'],
  ];

  const perc = [
    ['pkt', 'Pauken', 0, 1, 0.8, 'lin', '%'],
    ['pkb', 'Beben', 0, 1, 0.8, 'lin', '%'],
    ['pkd', 'Trommeln', 0, 1, 0.7, 'lin', '%'],
    ['pkh', 'Ticken', 0, 1, 0.6, 'lin', '%'],
    ['pkm', 'Metall', 0, 1, 0.6, 'lin', '%'],
    ['ptu', 'Stimmung', -12, 12, 0, 'lin', 'st'],
    ['pdc', 'Ausklang', 0.25, 3, 1, 'exp', '×'],
    ['pbr', 'Helligkeit', 0, 1, 0.5, 'lin', '%'],
  ];

  const room = [
    ['rti', 'Nachhall', 0.4, 30, 7, 'exp', 's'],
    ['rsz', 'Größe', 0.35, 1.6, 1.15, 'lin', '×'],
    ['rpd', 'Vorverzögerung', 0, 0.2, 0.035, 'lin', 'ms'],
    ['rdm', 'Höhen', 700, 14000, 5200, 'exp', 'Hz'],
    ['rba', 'Tiefen', 0.5, 2, 1.15, 'lin', '×'],
    ['rmd', 'Bewegung', 0, 1, 0.5, 'lin', '%'],
    ['rlv', 'Hall-Pegel', 0, 1, 0.62, 'lin', '%'],
    ['dsy', 'Takt', 0, 6, 0, 'step', '', ['frei', '1/16', '1/8', '1/8.', '1/4', '1/4.', '1/2']],
    ['dti', 'Zeit', 0.03, 2, 0.46, 'exp', 's'],
    ['dfb', 'Wiederholung', 0, 0.95, 0.42, 'lin', '%'],
    ['dto', 'Klang', 500, 12000, 3200, 'exp', 'Hz'],
    ['dwo', 'Leiern', 0, 1, 0.3, 'lin', '%'],
    ['dpp', 'Links/Rechts', 0, 1, 0.7, 'lin', '%'],
    ['dre', 'in den Hall', 0, 1, 0.5, 'lin', '%'],
    ['dlv', 'Echo-Pegel', 0, 1, 0.55, 'lin', '%'],
    ['arg', 'Regen', 0, 1, 0.35, 'lin', '%'],
    ['awi', 'Wind', 0, 1, 0.15, 'lin', '%'],
    ['ath', 'Donner', 0, 1, 0.3, 'lin', '%'],
    ['aci', 'Stadt', 0, 1, 0.25, 'lin', '%'],
    ['afl', 'Überflug', 0, 1, 0.25, 'lin', '%'],
    ['alv', 'Atmosphäre', 0, 1, 0.6, 'lin', '%'],
    ['msa', 'Band', 0, 1, 0.3, 'lin', '%'],
    ['mto', 'Klangfarbe', -1, 1, 0, 'lin', '±'],
    ['mwi', 'Breite', 0, 1.5, 1, 'lin', '%'],
    ['mvo', 'Lautstärke', 0, 1, 0.8, 'lin', '%'],
  ];

  const make = (rows) => rows.map(([id, name, min, max, def, curve, unit, steps], i) => ({ id, name, min, max, def, curve, unit, steps, i }));

  /* Ein Patch ist ein flaches Zahlenfeld: Kanal I, Kanal II, Gemeinsames, FM, Schlagwerk. */
  const patch = make([
    ...channel.map((r) => ['a_' + r[0], ...r.slice(1)]),
    ...channel.map((r) => ['b_' + r[0], ...r.slice(1)]),
    ...shared,
    ...fm.map((r) => ['f_' + r[0], ...r.slice(1)]),
    ...perc.map((r) => ['p_' + r[0], ...r.slice(1)]),
  ]);
  ZW.PATCH = patch;
  ZW.ROOM = make(room);
  ZW.PI = Object.fromEntries(patch.map((p) => [p.id, p.i]));
  ZW.RI = Object.fromEntries(ZW.ROOM.map((p) => [p.id, p.i]));
  ZW.CHN = channel.length; // Abstand zwischen Kanal I und Kanal II im Patch

  /* fad: Stellung im Mischpult (0,8 = unverändert) */
  ZW.PARTS = [
    { id: 'live', name: 'Du', poly: 8, fad: 0.8 },
    { id: 'pad', name: 'Fläche', poly: 7, fad: 0.56 },
    { id: 'brass', name: 'Blech', poly: 6, fad: 0.68 },
    { id: 'lead', name: 'Solo', poly: 4, fad: 0.72 },
    { id: 'bass', name: 'Bass', poly: 3, fad: 0.68 },
    { id: 'seq', name: 'Sequenz', poly: 5, fad: 0.74 },
    { id: 'keys', name: 'Tasten', poly: 8, fad: 0.9 },
    { id: 'bell', name: 'Glocken', poly: 8, fad: 0.8 },
    { id: 'choir', name: 'Chor', poly: 6, fad: 0.54 },
    { id: 'perc', name: 'Pauken', poly: 8, fad: 0.66 },
  ];
  ZW.fadGain = (f) => f * f * 1.5625;
  ZW.PART = Object.fromEntries(ZW.PARTS.map((p, i) => [p.id, i]));

  ZW.clampParam = (p, v) => {
    v = Math.min(p.max, Math.max(p.min, +v));
    if (!(v === v)) v = p.def;
    return p.curve === 'step' || p.curve === 'sw' ? Math.round(v) : v;
  };
  /* Reglerstellung 0..1 <-> Wert */
  ZW.toNorm = (p, v) => {
    if (p.curve === 'exp') return Math.log(v / p.min) / Math.log(p.max / p.min);
    const x = (v - p.min) / (p.max - p.min);
    return p.curve === 'pow' ? Math.sqrt(Math.max(0, x)) : x;
  };
  ZW.fromNorm = (p, x) => {
    x = Math.min(1, Math.max(0, x));
    if (p.curve === 'exp') return p.min * Math.pow(p.max / p.min, x);
    if (p.curve === 'pow') x *= x;
    return ZW.clampParam(p, p.min + x * (p.max - p.min));
  };

  ZW.defaultPatch = () => Float64Array.from(patch, (p) => p.def);
  ZW.defaultRoom = () => Float64Array.from(ZW.ROOM, (p) => p.def);
  /* Aus {id: Wert} ein vollständiges Feld machen. 'x_' setzt beide Kanäle zugleich. */
  ZW.fillPatch = (obj) => {
    const a = ZW.defaultPatch();
    const set = (id, v) => { const i = ZW.PI[id]; if (i !== undefined) a[i] = ZW.clampParam(patch[i], v); };
    for (const id in obj) if (id.startsWith('x_')) { set('a_' + id.slice(2), obj[id]); set('b_' + id.slice(2), obj[id]); }
    for (const id in obj) if (!id.startsWith('x_')) set(id, obj[id]);
    return a;
  };
})();
