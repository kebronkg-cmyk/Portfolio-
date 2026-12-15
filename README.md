# Portfolio – Kebron.g

Scroll-getriebene Portfolio-Seite: Schwarz mit Grün und Blau. Der Avatar ist ein echtes Video von dir,
Bild für Bild freigestellt. Auf die schwarze Karte in deiner Hand werden die Projekte projiziert.

- **Aktuelle Version:** [kebronkg-cmyk.github.io/Portfolio-/v2/](https://kebronkg-cmyk.github.io/Portfolio-/v2/)
- **Version 1 (eingefroren):** [kebronkg-cmyk.github.io/Portfolio-/](https://kebronkg-cmyk.github.io/Portfolio-/)
- Was noch fehlt: [`BRIEFING.md`](BRIEFING.md) · Analyse der Referenz: [`ANALYSE.md`](ANALYSE.md)

## Ablauf der Seite

1. **Start** – du stehst vor der Wand aus verschachtelten Rechtecken, die KEBRON / DEVELOPER / DESIGNER schreibt
2. **Aussage** – einmalig: ein Chaos flackernder Zeichen formt von selbst den Satz
3. **Arbeiten** – pro Projekt eine Szene aus dem Video: Karte auf dem Finger balancieren (Pizza),
   von rechts holen, von oben fangen, umdrehen; dann zeigst du die Seite auf der Karte
4. **Für wen** und 5. **Ablauf** – je ein Bildschirm, alle Punkte kommen zusammen rein und bleiben
6. **Kontakt** – du kommst mit der Karte nah an die Kamera; Antippen öffnet das Formular (drei Schritte)

## Lokal starten

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # fertige Seite in /dist
```

Hilfe beim Prüfen: `?debug` (kein Einblenden, `__goto('work', 0.2)` in der Konsole).

## Aufbau

```
src/
  content.js            ← alle Texte (DE/EN), Projekte (+ welche Video-Szene), Links
  main.js               ← Scroll, Abschnitte, Overlays, Formular, Boot
  styles/main.css       ← Schwarz/Grün/Blau, Layout, Handy
  ui/                   ← Preloader, Cursor-Schild, Sprache
  gl/
    footage.js          ← lädt die Video-Bilder, Abspielkopf in natürlichem Tempo, Karten-Ecken
    compositeShader.js  ← Wand (Quadtree + Schrift), dein Video, Projekt auf der Karte, Tiefe
    particles.js        ← Zeichen-Schwarm, der einmal einen Satz formt
    post.js             ← Röhren-Effekt, Glitch
    stage.js            ← Kamera, Szenen, Leistungsregelung, Zusammenspiel
public/clips/           ← freigestellte Video-Bilder (d = Desktop, m = Handy) + clips.json
tools/video/            ← Skripte: Video → freigestellte Bilder (siehe README dort)
```

- Ohne WebGL zeigt die Seite Texte und Projektbilder statisch.
- `prefers-reduced-motion` wird respektiert.
- Schwache Geräte: Die Bildschirm-Auflösung sinkt automatisch.
- Keine externen Requests, keine Cookies, Schriften lokal.

## Veröffentlichen

Jeder Push auf `main` oder `claude/**` baut über `.github/workflows/deploy.yml` beide Versionen
und veröffentlicht sie auf GitHub Pages.
