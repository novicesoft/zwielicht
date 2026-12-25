/* Zwielicht – Werksklänge
 * 'x_' gilt für beide Kanäle, 'a_' für Kanal I, 'b_' für Kanal II. Was fehlt, steht auf Startwert (params.js).
 * use: für welche Spuren der Auto-Modus den Klang verwenden darf. fm: true nimmt das zweite Klangmodell. */
(function () {
  'use strict';
  const ZW = (globalThis.ZW = globalThis.ZW || {});
  const P = [];
  const add = (id, name, group, use, v, fm) => P.push({ id, name, group, use: use ? use.split(' ') : [], v, fm: !!fm });

  /* ---- Blech ---- */
  add('blech', 'Großes Blech', 'Blech', 'brass lead', {
    x_feet: 1, x_saw: 1, a_lpf: 760, b_lpf: 900, a_rel: 0.12, b_rel: 0.18, a_il: 0.5, b_il: 0.56, a_al: 0.33, b_al: 0.38, a_fa: 0.42, b_fa: 0.58, a_fd: 2.6, b_fd: 3.4, x_fr: 1.1,
    a_a: 0.14, b_a: 0.2, x_d: 1.6, x_s: 0.86, a_r: 1.1, b_r: 1.5, x_ib: 0.45, x_iv: 0.4, x_ab: 0.72, x_av: 0.3,
    det: 7, drv: 0.38, kt: 0.4, lfs: 5.1, alv: 0.26, age: 0.5, wid: 0.55, vol: 0.53, sre: 0.66, sde: 0.16, mix: 0.41,
  });
  add('nebelblech', 'Blech im Nebel', 'Blech', 'brass pad', {
    x_feet: 1, x_saw: 1, a_lpf: 430, b_lpf: 520, x_rel: 0.1, a_il: 0.36, b_il: 0.42, a_al: 0.24, b_al: 0.3, a_fa: 0.95, b_fa: 1.25, x_fd: 4, x_fr: 1.8,
    a_a: 0.42, b_a: 0.55, x_d: 2, x_s: 0.9, x_r: 2.1, x_ib: 0.4, x_iv: 0.35, x_ab: 0.75, x_av: 0.35,
    det: -8, drv: 0.3, kt: 0.42, lfs: 4.7, alv: 0.18, age: 0.55, wid: 0.75, vol: 0.58, sre: 0.7, sde: 0.12, mix: 0.4,
  });
  add('fanfare', 'Weite Fanfare', 'Blech', 'brass lead', {
    a_feet: 0, b_feet: 1, x_saw: 1, a_lpf: 880, b_lpf: 1250, x_rel: 0.14, x_il: 0.44, a_al: 0.36, b_al: 0.44, a_fa: 0.12, b_fa: 0.17, x_fd: 1.5, x_fr: 0.8,
    a_a: 0.05, b_a: 0.07, x_d: 1.4, x_s: 0.84, x_r: 0.95, x_ib: 0.55, x_iv: 0.45, x_ab: 0.6, x_av: 0.3, mix: 0.56,
    det: 6, drv: 0.45, kt: 0.38, lfs: 5.3, alv: 0.24, tpb: -0.22, age: 0.55, wid: 0.6, vol: 0.54, sre: 0.68, sde: 0.2,
  });
  add('turm', 'Turmbläser', 'Blech', 'brass lead', {
    x_feet: 1, a_saw: 1, b_saw: 1, b_sqr: 1, b_pw: 0.62, a_lpf: 980, b_lpf: 700, x_rel: 0.08, x_il: 0.5, x_al: 0.3, x_fa: 0.26, x_fd: 2.2, x_fr: 0.9,
    x_a: 0.09, x_d: 1.5, x_s: 0.88, x_r: 1.2, x_ib: 0.4, x_iv: 0.4, x_ab: 0.7, x_av: 0.35, vmo: 2, por: 0.07,
    det: 5, drv: 0.42, kt: 0.42, lfs: 5.2, alv: 0.24, age: 0.45, wid: 0.8, vol: 0.77, sre: 0.68, sde: 0.22,
  });
  add('quintblech', 'Quintenblech', 'Blech', 'brass', {
    a_feet: 1, b_feet: 2, x_saw: 1, a_lpf: 640, b_lpf: 520, x_rel: 0.16, x_il: 0.45, x_al: 0.32, a_fa: 0.6, b_fa: 0.85, x_fd: 3, x_fr: 1.4,
    x_a: 0.25, x_d: 1.6, x_s: 0.86, x_r: 1.7, x_ib: 0.4, x_iv: 0.4, x_ab: 0.7, x_av: 0.3, mix: 0.4,
    det: 3, drv: 0.34, kt: 0.42, alv: 0.2, age: 0.5, wid: 0.65, vol: 0.58, sre: 0.7, sde: 0.16,
  });

  /* ---- Flächen ---- */
  add('streicher', 'Nachtstreicher', 'Flächen', 'pad', {
    x_feet: 1, a_saw: 1, b_saw: 0, b_sqr: 1, b_pwm: 0.75, b_pws: 0.42, b_pw: 0.55, a_hpf: 170, b_hpf: 120, a_lpf: 2600, b_lpf: 2100, x_rel: 0.05, x_il: 0.16, x_al: 0.06, x_fa: 0.9, x_fd: 3, x_fr: 2,
    a_a: 0.75, b_a: 1.0, x_d: 2, x_s: 0.92, x_r: 2.4, x_ib: 0.25, x_iv: 0.3, x_ab: 0.45, x_av: 0.2,
    det: 8, drv: 0.1, kt: 0.5, alv: 0.12, cht: 2, chs: 0.65, chd: 0.75, age: 0.5, wid: 0.8, vol: 0.58, sre: 0.6, sde: 0.1,
  });
  add('nebel', 'Nebelfläche', 'Flächen', 'pad', {
    a_feet: 0, b_feet: 1, a_saw: 0, a_sqr: 1, a_pwm: 0.6, a_pws: 0.23, b_saw: 1, a_lpf: 420, b_lpf: 620, x_rel: 0.22, x_il: 0.2, x_al: 0.16, x_fa: 2.4, x_fd: 6, x_fr: 3, a_sin: 0.25,
    x_a: 1.5, x_d: 3, x_s: 0.9, x_r: 3.6, x_ib: 0.25, x_iv: 0.25, x_ab: 0.5, x_av: 0.2,
    det: 13, drv: 0.2, kt: 0.5, lfs: 0.13, lvf: 0.08, alv: 0, cht: 1, chs: 0.32, chd: 0.6, age: 0.6, wid: 0.9, vol: 0.41, sre: 0.68, sde: 0.1,
  });
  add('glas', 'Glasfläche', 'Flächen', 'pad choir', {
    a_feet: 3, b_feet: 1, a_saw: 0, a_sin: 0.75, a_noi: 0.12, a_hpf: 2400, a_lpf: 7000, b_saw: 1, b_hpf: 900, b_reh: 0.3, b_lpf: 2600, b_rel: 0.2, x_il: 0.12, x_al: 0.12, x_fa: 1.8, x_fd: 5,
    a_a: 1.3, b_a: 1.8, x_d: 3, x_s: 0.85, x_r: 4, x_ib: 0.3, x_iv: 0.3, x_ab: 0.5, x_av: 0.2, mix: 0.42,
    det: -7, drv: 0.05, kt: 0.6, lfs: 0.21, lvf: 0.06, alv: 0, cht: 2, chs: 0.5, chd: 0.6, age: 0.5, wid: 1, vol: 0.52, sre: 0.78, sde: 0.25,
  });
  add('schwebe', 'Schwebebahn', 'Flächen', 'pad', {
    a_feet: 1, b_feet: 1, x_saw: 1, a_lpf: 700, b_lpf: 1100, a_rel: 0.55, b_rel: 0.5, x_hpf: 90, x_il: 0.1, x_al: 0.24, a_fa: 3.2, b_fa: 4.6, x_fd: 7, x_fr: 4,
    x_a: 1.1, x_d: 3, x_s: 0.88, x_r: 3.4, x_ib: 0.2, x_iv: 0.25, x_ab: 0.5, x_av: 0.2,
    det: 17, drv: 0.16, kt: 0.45, lfs: 0.09, lvf: 0.16, alv: 0, cht: 1, chs: 0.2, chd: 0.7, age: 0.6, wid: 1, vol: 0.49, sre: 0.68, sde: 0.16,
  });
  add('orgel', 'Orgel im Schacht', 'Flächen', 'pad choir', {
    a_feet: 0, b_feet: 2, x_saw: 0, x_sqr: 1, x_pw: 0.52, a_lpf: 520, b_lpf: 900, x_rel: 0.05, x_sin: 0.55, x_al: 0.05, x_fa: 0.4, x_fd: 2,
    x_a: 0.28, x_d: 2, x_s: 0.95, x_r: 1.9, x_ib: 0.2, x_iv: 0.2, x_ab: 0.4, x_av: 0.2, mix: 0.4,
    det: 3, drv: 0.12, kt: 0.55, alv: 0.1, cht: 2, chs: 0.8, chd: 0.5, age: 0.4, wid: 0.7, vol: 0.39, sre: 0.74, sde: 0.08,
  });

  /* ---- Soli ---- */
  add('dach', 'Einsamer Dachgarten', 'Soli', 'lead', {
    x_feet: 1, a_saw: 1, b_saw: 1, b_sqr: 1, b_pw: 0.7, a_lpf: 1050, b_lpf: 1400, a_rel: 0.24, b_rel: 0.2, x_il: 0.28, x_al: 0.2, x_fa: 0.09, x_fd: 1.6, x_fr: 0.7,
    x_a: 0.035, x_d: 1.4, x_s: 0.84, x_r: 0.85, x_ib: 0.45, x_iv: 0.4, x_ab: 0.75, x_av: 0.35, vmo: 1, por: 0.09,
    det: 6, drv: 0.4, kt: 0.5, lfs: 5.4, alv: 0.34, age: 0.4, wid: 0.45, vol: 0.71, sre: 0.7, sde: 0.42,
  });
  add('rohr', 'Rauchiges Rohr', 'Soli', 'lead', {
    x_feet: 1, a_saw: 0, a_sqr: 1, a_pw: 0.8, a_hpf: 330, a_reh: 0.36, a_lpf: 1900, a_rel: 0.32, a_noi: 0.13, b_saw: 1, b_hpf: 420, b_reh: 0.25, b_lpf: 1500, b_rel: 0.25, x_il: 0.22, x_al: 0.16, x_fa: 0.06, x_fd: 0.7, x_fr: 0.35,
    x_a: 0.045, x_d: 0.9, x_s: 0.8, x_r: 0.3, x_ib: 0.5, x_iv: 0.45, x_ab: 0.7, x_av: 0.45, a_sin: 0.18, vmo: 1, por: 0.06, tpb: -0.2,
    det: 5, drv: 0.62, kt: 0.35, lfs: 5.6, alv: 0.38, alf: 0.12, age: 0.35, wid: 0.25, vox: 0.16, vow: 0.62, vol: 0.68, sre: 0.6, sde: 0.34,
  });
  add('floete', 'Treppenhausflöte', 'Soli', 'lead', {
    a_feet: 1, b_feet: 3, a_saw: 0, b_saw: 0, a_sin: 0.9, b_sin: 0.22, a_noi: 0.32, a_hpf: 900, a_reh: 0.3, a_lpf: 3200, a_rel: 0.3, a_sqr: 1, a_pw: 0.55, a_vcf: 0.5, b_noi: 0.2, b_hpf: 2500, b_lpf: 6000, x_il: 0.1, x_al: 0.15, x_fa: 0.05, x_fd: 0.4,
    x_a: 0.07, x_d: 0.8, x_s: 0.85, x_r: 0.4, x_ib: 0.4, x_iv: 0.4, x_ab: 0.5, x_av: 0.3, vmo: 1, por: 0.035, tpb: -0.18,
    det: 2, drv: 0.1, kt: 0.7, lfs: 5.0, alv: 0.3, lva: 0.06, age: 0.3, wid: 0.3, vol: 0.64, sre: 0.76, sde: 0.4,
  });
  add('silber', 'Silberfaden', 'Soli', 'lead bell', {
    a_feet: 1, b_feet: 3, a_saw: 1, b_saw: 0, b_sin: 0.55, a_hpf: 300, a_lpf: 2300, a_rel: 0.35, x_il: 0.2, x_al: 0.12, x_fa: 0.2, x_fd: 1.5, x_fr: 0.8,
    x_a: 0.09, x_d: 1, x_s: 0.85, x_r: 1.1, x_ib: 0.35, x_iv: 0.35, x_ab: 0.6, x_av: 0.3, vmo: 1, por: 0.13, mix: 0.46,
    det: 4, drv: 0.22, kt: 0.55, lfs: 5.8, alv: 0.3, age: 0.4, wid: 0.5, cht: 1, chs: 0.5, chd: 0.4, vol: 0.71, sre: 0.76, sde: 0.46,
  });
  add('basarpfeife', 'Basarpfeife', 'Soli', 'lead bazaar', {
    x_feet: 1, a_saw: 0, a_sqr: 1, a_pw: 0.9, b_saw: 1, a_hpf: 700, a_reh: 0.46, a_lpf: 3600, a_rel: 0.32, b_hpf: 900, b_reh: 0.3, b_lpf: 2800, a_noi: 0.05, x_al: 0.1, x_fa: 0.03, x_fd: 0.5,
    x_a: 0.03, x_d: 0.6, x_s: 0.88, x_r: 0.22, x_ib: 0.35, x_iv: 0.35, x_ab: 0.5, x_av: 0.3, vmo: 1, por: 0.05, tpb: -0.24, mix: 0.42,
    det: 7, drv: 0.5, kt: 0.35, lfs: 6.1, alv: 0.34, age: 0.4, wid: 0.3, vol: 0.74, sre: 0.6, sde: 0.36,
  });

  /* ---- Bässe ---- */
  add('wasser', 'Tiefes Wasser', 'Bässe', 'bass', {
    a_feet: 0, b_feet: 1, a_saw: 1, b_saw: 1, a_sin: 0.75, a_lpf: 170, b_lpf: 210, x_rel: 0.1, x_il: 0.15, x_al: 0.12, x_fa: 0.8, x_fd: 4, x_fr: 2,
    x_a: 0.35, x_d: 3, x_s: 0.92, x_r: 2.2, x_ib: 0.3, x_iv: 0.3, x_ab: 0.5, x_av: 0.2, mix: 0.42,
    det: 7, drv: 0.28, kt: 0.35, lfs: 0.17, lvf: 0.05, alv: 0, age: 0.4, wid: 0.35, vol: 0.85, sre: 0.36, sde: 0,
  });
  add('motor', 'Motorraum', 'Bässe', 'bass', {
    a_feet: 0, b_feet: 0, x_saw: 1, a_lpf: 260, b_lpf: 330, x_rel: 0.4, x_il: 0.1, x_al: 0.1, x_fa: 1.2, x_fd: 5, x_fr: 2,
    x_a: 0.5, x_d: 3, x_s: 0.92, x_r: 2.6, x_ib: 0.3, x_iv: 0.25, x_ab: 0.5, x_av: 0.2,
    det: 15, drv: 0.4, kt: 0.3, lfs: 0.11, lvf: 0.14, alv: 0, cht: 1, chs: 0.15, chd: 0.4, age: 0.5, wid: 0.7, vol: 0.73, sre: 0.4, sde: 0,
  });
  add('gummi', 'Gummibass', 'Bässe', 'bass seq', {
    a_feet: 0, b_feet: 1, a_saw: 1, b_saw: 0, b_sqr: 1, b_pw: 0.6, x_lpf: 240, x_rel: 0.36, x_il: 0, x_al: 0.4, x_fa: 0.002, x_fd: 0.32, x_fr: 0.2, a_sin: 0.35,
    x_a: 0.003, x_d: 1.1, x_s: 0.35, x_r: 0.16, x_ib: 0.5, x_iv: 0.45, x_ab: 0.4, x_av: 0.2, mix: 0.4,
    det: 5, drv: 0.42, kt: 0.4, alv: 0, age: 0.3, wid: 0.2, vol: 0.80, sre: 0.16, sde: 0.06,
  });

  /* ---- Sequenzen ---- */
  add('puls', 'Pulsband', 'Sequenzen', 'seq', {
    a_feet: 0, b_feet: 1, a_saw: 1, b_saw: 0, b_sqr: 1, b_pw: 0.68, a_lpf: 330, b_lpf: 420, x_rel: 0.46, x_al: 0.46, x_fa: 0.002, a_fd: 0.2, b_fd: 0.26, x_fr: 0.12,
    x_a: 0.002, x_d: 0.42, x_s: 0.16, x_r: 0.14, x_ib: 0.65, x_iv: 0.5, x_ab: 0.4, x_av: 0.2,
    det: 8, drv: 0.42, kt: 0.35, alv: 0, age: 0.3, wid: 0.55, vol: 0.63, sre: 0.28, sde: 0.26,
  });
  add('zaehler', 'Stromzähler', 'Sequenzen', 'seq', {
    a_feet: 1, b_feet: 3, a_saw: 0, x_sqr: 1, b_saw: 0, a_pw: 0.6, b_pw: 0.8, x_hpf: 140, a_lpf: 700, b_lpf: 1300, x_rel: 0.4, x_al: 0.36, x_fa: 0.002, x_fd: 0.12, x_fr: 0.1,
    x_a: 0.002, x_d: 0.2, x_s: 0.04, x_r: 0.12, x_ib: 0.6, x_iv: 0.5, x_ab: 0.3, mix: 0.42,
    det: 5, drv: 0.3, kt: 0.5, alv: 0, age: 0.3, wid: 0.75, vol: 0.99, sre: 0.36, sde: 0.42,
  });
  add('perlen', 'Perlenkette', 'Sequenzen', 'seq bell', {
    a_feet: 1, b_feet: 3, x_saw: 1, a_sin: 0.4, b_sin: 0.25, x_hpf: 120, a_lpf: 520, b_lpf: 700, x_rel: 0.28, x_al: 0.36, x_fa: 0.002, x_fd: 0.42, x_fr: 0.5,
    x_a: 0.003, x_d: 0.8, x_s: 0.05, x_r: 0.7, x_ib: 0.55, x_iv: 0.5, x_ab: 0.3, mix: 0.4,
    det: 9, drv: 0.16, kt: 0.55, alv: 0, cht: 1, chs: 0.4, chd: 0.5, age: 0.4, wid: 0.9, vol: 0.71, sre: 0.52, sde: 0.42,
  });

  /* ---- Glocken und Saiten ---- */
  add('ringglocke', 'Ringglocke', 'Glocken und Saiten', 'bell', {
    a_feet: 1, b_feet: 4, x_saw: 0, x_sin: 0.85, x_vcf: 0, x_a: 0.002, a_d: 3.2, b_d: 1.5, x_s: 0, a_r: 2.4, b_r: 1.2, x_iv: 0.6, x_ib: 0, mix: 0.42,
    det: 6, drv: 0, kt: 0.5, alv: 0, rsp: 437, rdp: 0, rmo: 0.62, cht: 1, chs: 0.3, chd: 0.35, age: 0.3, wid: 0.9, vol: 0.51, sre: 0.76, sde: 0.42,
  });
  add('kristall', 'Kristall', 'Glocken und Saiten', 'bell seq', {
    a_feet: 3, b_feet: 5, x_saw: 0, x_sin: 0.8, b_saw: 1, b_hpf: 2600, b_lpf: 5200, b_vcf: 0.35, b_al: 0.15, x_fa: 0.002, x_fd: 0.2, x_a: 0.002, a_d: 1.5, b_d: 0.7, x_s: 0, x_r: 1.6, x_iv: 0.6, mix: 0.36,
    det: 8, drv: 0, kt: 0.6, alv: 0, cht: 1, chs: 0.45, chd: 0.4, age: 0.35, wid: 1, vol: 0.50, sre: 0.76, sde: 0.5,
  });
  add('harfe', 'Drahtharfe', 'Glocken und Saiten', 'bell keys seq', {
    x_feet: 1, a_saw: 1, b_saw: 0, b_sqr: 1, b_pw: 0.78, x_hpf: 110, a_lpf: 780, b_lpf: 900, x_rel: 0.18, x_al: 0.42, x_fa: 0.001, a_fd: 0.5, b_fd: 0.36, x_fr: 0.6, a_sin: 0.18,
    x_a: 0.002, x_d: 2.2, x_s: 0, x_r: 1.5, x_ib: 0.6, x_iv: 0.55,
    det: 10, drv: 0.12, kt: 0.6, alv: 0, age: 0.4, wid: 0.85, vol: 0.64, sre: 0.62, sde: 0.32,
  });
  add('saitenkasten', 'Saitenkasten', 'Glocken und Saiten', 'bell keys bazaar', {
    a_feet: 1, b_feet: 3, x_saw: 1, x_hpf: 260, a_lpf: 1300, b_lpf: 1700, x_rel: 0.24, x_al: 0.36, x_fa: 0.001, x_fd: 0.22, x_fr: 0.3,
    x_a: 0.001, a_d: 1.2, b_d: 0.8, x_s: 0, x_r: 0.7, x_ib: 0.6, x_iv: 0.6, mix: 0.4,
    det: 13, drv: 0.24, kt: 0.55, alv: 0, age: 0.6, wid: 0.7, vol: 0.82, sre: 0.5, sde: 0.26,
  });
  add('roehren', 'Röhrenglocken', 'Glocken und Saiten', 'bell', {
    f_c1: 1, f_m1: 3.53, f_i1: 0.62, f_t1: 3.2, f_c2: 2.01, f_m2: 5.41, f_i2: 0.42, f_t2: 0.9, f_fmx: 0.4, f_fat: 0.002, f_fde: 6, f_fsu: 0, f_fre: 4, f_fdt: 5, f_fvi: 0.6, f_fkl: 0.5,
    age: 0.3, wid: 0.8, alv: 0, vol: 0.38, sre: 0.76, sde: 0.26,
  }, true);
  add('glasspiel', 'Glasspiel', 'Glocken und Saiten', 'bell keys', {
    f_c1: 2, f_m1: 7.07, f_i1: 0.4, f_t1: 0.5, f_c2: 5.02, f_m2: 1, f_i2: 0.2, f_t2: 0.8, f_fmx: 0.3, f_fat: 0.001, f_fde: 2.6, f_fre: 1.8, f_fdt: 6, f_fvi: 0.6, f_fkl: 0.6,
    age: 0.3, wid: 1, alv: 0, vol: 0.44, sre: 0.74, sde: 0.46,
  }, true);
  add('spieluhr', 'Spieluhr', 'Glocken und Saiten', 'bell keys', {
    f_c1: 1, f_m1: 4, f_i1: 0.34, f_t1: 0.35, f_c2: 4, f_m2: 11, f_i2: 0.3, f_t2: 0.12, f_fmx: 0.3, f_fat: 0.001, f_fde: 1.5, f_fre: 1.1, f_fdt: 9, f_fvi: 0.55, f_fkl: 0.7,
    age: 0.6, wid: 0.8, alv: 0, vol: 0.51, sre: 0.62, sde: 0.4,
  }, true);

  /* ---- Chor ---- */
  add('geister', 'Geisterchor', 'Chor', 'choir pad', {
    x_feet: 1, a_saw: 1, b_saw: 0, b_sqr: 1, b_pwm: 0.6, b_pws: 0.6, x_noi: 0.07, x_hpf: 120, x_lpf: 4200, x_rel: 0.02, x_il: 0.12, x_al: 0, x_fa: 0.8, x_fd: 2,
    a_a: 0.55, b_a: 0.8, x_d: 2, x_s: 0.92, x_r: 1.7, x_ib: 0.2, x_iv: 0.3, x_ab: 0.4, x_av: 0.3,
    det: 7, drv: 0.05, kt: 0.2, lfs: 4.9, lvo: 0.0025, alv: 0.14, cht: 2, chs: 0.6, chd: 0.8, vox: 0.92, vow: 0.36, age: 0.5, wid: 0.9, vol: 0.47, sre: 0.76, sde: 0.12,
  });
  add('stimmen', 'Stimmen im Schacht', 'Chor', 'choir lead', {
    x_feet: 1, a_saw: 1, b_saw: 1, x_noi: 0.12, x_hpf: 200, x_lpf: 5200, x_il: 0.1, x_fa: 0.4, x_fd: 2,
    a_a: 0.28, b_a: 0.4, x_d: 2, x_s: 0.9, x_r: 1.1, x_ib: 0.2, x_iv: 0.35, x_ab: 0.4, x_av: 0.4, por: 0.05,
    det: 5, drv: 0.05, kt: 0.2, lfs: 5.3, lvo: 0.0025, alv: 0.26, cht: 2, chs: 0.7, chd: 0.55, vox: 0.95, vow: 0.66, age: 0.4, wid: 0.6, vol: 0.58, sre: 0.78, sde: 0.26,
  });

  /* ---- Tasten ---- */
  add('tine', 'Tine-Piano', 'Tasten', 'keys', {
    f_c1: 1, f_m1: 1, f_i1: 0.42, f_t1: 1.6, f_c2: 1, f_m2: 14, f_i2: 0.2, f_t2: 0.14, f_fmx: 0.36, f_fat: 0.002, f_fde: 3.4, f_fsu: 0, f_fre: 0.35, f_fdt: 3, f_fvi: 0.72, f_fkl: 0.5,
    lfs: 3.4, lva: 0.0, cht: 3, chs: 3.2, chd: 0.45, age: 0.35, wid: 0.5, alv: 0, vol: 0.58, sre: 0.52, sde: 0.24,
  }, true);
  add('klavier', 'Verstimmtes Klavier', 'Tasten', 'keys', {
    f_c1: 1, f_m1: 1, f_i1: 0.52, f_t1: 0.9, f_c2: 1, f_m2: 3, f_i2: 0.42, f_t2: 0.3, f_fmx: 0.38, f_fat: 0.002, f_fde: 4.2, f_fsu: 0, f_fre: 0.45, f_fdt: 10, f_fvi: 0.7, f_fkl: 0.8,
    cht: 1, chs: 0.17, chd: 0.55, age: 0.9, wid: 0.45, alv: 0, vol: 0.46, sre: 0.6, sde: 0.2,
  }, true);
  add('nachtklavier', 'Klavier hinter der Wand', 'Tasten', 'keys', {
    f_c1: 1, f_m1: 1, f_i1: 0.34, f_t1: 0.7, f_c2: 1, f_m2: 2, f_i2: 0.26, f_t2: 0.4, f_fmx: 0.36, f_fat: 0.005, f_fde: 4.5, f_fsu: 0, f_fre: 0.7, f_fdt: 5, f_fvi: 0.6, f_fkl: 0.8,
    cht: 1, chs: 0.23, chd: 0.35, age: 0.7, wid: 0.5, alv: 0, vol: 0.43, sre: 0.74, sde: 0.2,
  }, true);

  /* ---- Effekte ---- */
  add('sirene', 'Sirene, drei Blocks weiter', 'Effekte', '', {
    x_feet: 1, x_saw: 1, x_lpf: 900, x_rel: 0.3, x_hpf: 200, x_il: 0.3, x_al: 0.1, x_fa: 1, x_a: 0.8, x_r: 3, x_ab: 0.5,
    lfs: 0.17, lvo: 0.36, alv: 0, det: 9, drv: 0.3, vmo: 1, por: 0.4, age: 0.5, wid: 0.6, vol: 0.79, sre: 0.86, sde: 0.5,
  });
  add('funk', 'Funkspruch', 'Effekte', '', {
    x_feet: 1, a_saw: 1, b_sqr: 1, b_saw: 0, x_hpf: 500, x_reh: 0.4, x_lpf: 2400, x_rel: 0.5, x_a: 0.01, x_d: 0.4, x_s: 0.6, x_r: 0.4,
    lfw: 4, lfs: 9, lvf: 0.5, alv: 0, rsp: 90, rdp: 0.6, rat: 0.3, rde: 1.4, rmo: 0.85, drv: 0.6, det: 20, age: 0.5, wid: 0.6, vol: 0.63, sre: 0.5, sde: 0.56,
  });
  add('aufzug', 'Aufzug nach unten', 'Effekte', '', {
    x_feet: 1, x_saw: 1, a_lpf: 700, b_lpf: 900, x_rel: 0.25, x_il: 0.2, x_al: 0.3, x_fa: 0.5, x_fd: 4, x_a: 0.3, x_d: 3, x_s: 0.9, x_r: 5, x_ab: 0.6,
    por: 2.4, det: 14, drv: 0.3, alv: 0.1, age: 0.6, wid: 0.9, vol: 0.49, sre: 0.8, sde: 0.3,
  });
  add('leer', 'Leerer Klang', 'Effekte', '', { x_saw: 1, x_lpf: 2000, x_a: 0.01, x_r: 0.3, det: 5, vol: 0.53 });

  ZW.PRESETS = P;
  ZW.preset = (id) => P.find((p) => p.id === id);
  const cache = {};
  ZW.presetValues = (id) => { const p = ZW.preset(id); return p ? cache[id] || (cache[id] = ZW.fillPatch(p.v)) : null; };
})();
