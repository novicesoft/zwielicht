# Zwielicht

Zweikanal-Synthesizer mit Auto-Modus als Web-App fürs iPhone. Der Aufbau der Stimmen folgt dem Yamaha CS-80, Name, Aussehen, Klänge und Musik sind eigen.

Kein Build, keine Abhängigkeiten: reines HTML, CSS und JavaScript, ein statischer Webserver genügt.

## Aufs iPhone bringen

1. Ordner über **https** ausliefern, zum Beispiel im Heimnetz hinter dem Nginx Proxy Manager:

   ```sh
   docker run -d --name zwielicht --restart unless-stopped -p 8088:80 \
     -v "$PWD":/usr/share/nginx/html:ro nginx:alpine
   ```

   Danach im Proxy Manager einen Host mit Zertifikat auf Port 8088 zeigen lassen.
2. Adresse in Safari öffnen, Teilen, „Zum Home-Bildschirm“. Die App startet dann im Vollbild und läuft auch ohne Netz.

Https ist nötig, weil Safari den Audio-Thread (AudioWorklet) und den Offline-Vorrat nur dort freigibt. Über `http://` läuft die App auch, rechnet den Klang aber im Hauptthread und reagiert spürbar träger.

Am Rechner: `python3 -m http.server 8088` und `http://localhost:8088`. Die Reihe A bis Ä spielt Töne, die Leertaste startet den Auto-Modus.

Falls eine App vom Home-Bildschirm auf iOS 26.0 oder 26.1 stumm bleibt: Das ist ein [Fehler in WebKit](https://bugs.webkit.org/show_bug.cgi?id=291892). In Safari selbst läuft sie, ab iOS 26.2 soll er behoben sein.

## Spielen

| Geste | Wirkung |
| --- | --- |
| tiefer auf der Taste anschlagen | kräftiger |
| Finger hoch oder runter schieben | polyphoner Druck: Brillanz, Pegel, Vibrato, je Ton |
| Finger seitwärts schieben | Ton gleitet zur nächsten Taste (umstellbar) |
| Ribbon | zieht alle gehaltenen Töne, relativ zum ersten Berührpunkt |
| Regler doppelt tippen | Ausgangswert |
| Turm antippen | Klang dieser Spur öffnen |

Wer den Klang einer Spur ändert, hält ihn damit fest; der Auto-Modus wählt dann für diese Spur nichts Neues.

## Aufbau

```
engine/   Klangkern, läuft im Audio-Thread und in Node, kennt keinen Browser
  params.js     eine Tabelle für alle Parameter, von Oberfläche und Klangkern gelesen
  presets.js    Werksklänge
  dsp.js        Chorus, Formanten, Ringmodulator, Echo, Hall, Wetter, Ausgang
  voices.js     Zweikanal-Stimme, FM-Stimme, Schlagwerk
  core.js       Spuren, Stimmenvergabe, Mischung
  composer.js   Auto-Modus: Stimmungen, Harmonik, Themen, Arrangement
  worklet.js    Nachrichten zwischen Oberfläche und Klangkern
ui/       Oberfläche (ES-Module)
tools/    Stück ohne Browser rendern
sw.js     Offline-Vorrat, nach Änderungen VERSION hochzählen
```

Die Dateien in `engine/` hängen sich an `globalThis.ZW` statt zu importieren. So lädt dieselbe Datei als `<script>`, per `audioWorklet.addModule()` und in Node.

**Signalweg je Kanal:** VCO (Säge, Rechteck mit PWM, Rauschen) → Hochpass → Tiefpass (je 12 dB, mit Resonanz) → VCA. Der Sinus geht am Filter vorbei. Filter-Hüllkurve mit IL, AL, A, D, R: Start unter dem Reglerwert, hinauf über ihn, Rückfall auf ihn, beim Loslassen zurück zu IL. Zwei Kanäle je Stimme, zweifach überabgetastet, dahinter je Spur Formanten, Ringmodulator und Chorus.

### Neue Klänge

Eintrag in `engine/presets.js`. `x_` setzt beide Kanäle, `a_` nur I, `b_` nur II. Das Feld `use` sagt, welche Spuren den Klang im Auto-Modus bekommen dürfen; dazu gehört der Name in `patches` der Stimmung in `composer.js`.

### Neue Stimmungen

Eintrag in `MOODS` in `engine/composer.js`: Tempo, Leitern, Akkordfolgen, Form, Klänge, Raum. `form` nennt je Abschnitt Takte, Kraft, Akkordfolge, Thema und für jede Spur die Spielweise.

### Prüfen ohne Browser

```sh
node tools/render.mjs skyline 42 stueck.wav
```

rendert ein Stück als WAV und legt die gespielten Noten als JSON daneben. Gleiche Stimmung und gleiche Zahl ergeben dasselbe Stück.

## Lizenzen

Schrift: Sofia Sans, SIL Open Font License, siehe `fonts/OFL.txt`.
