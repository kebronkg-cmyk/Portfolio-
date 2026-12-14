# Hinweise für Claude

> **Version 8 ist umgesetzt** (siehe `PLAN-v8.md`). Der User achtet auf Credits, also knapp arbeiten.

## Vorschau-Links (GitHub Pages)
- Jeder Push auf `main` oder einen `claude/**`-Branch baut die Seite und veröffentlicht sie
  über `.github/workflows/deploy.yml` auf GitHub Pages (Build dauert ~1–2 Min.).
- **Aktuelle Version:** https://kebronkg-cmyk.github.io/Portfolio-/v2/
- **Version 1 (eingefroren, Commit `41fb9ad`):** https://kebronkg-cmyk.github.io/Portfolio-/
- Nach jedem Push: Skill `github-weblink` nutzen und den Link der aktuellen Version als
  klickbaren Markdown-Link nennen. Build-Status: https://github.com/kebronkg-cmyk/Portfolio-/actions
- Einmalige Einstellungen (erledigt): Pages-Source „GitHub Actions“; Environment `github-pages`
  erlaubt `claude/**`.

## Design-Leitplanken (vom User, Stand Version 7)
- **Alles dunkel**: Schwarz als Basis, Akzente **Grün `#8df0c2` und Blau `#6b99ff`**.
  Magenta/Rosa ist raus („sehr hässlich“). Kein Marmor, keine Verläufe. Wand-Hintergrund bleibt.
- Animationen zurückhaltend und seriös. Inhalte eines Themas kommen **zusammen** rein und bleiben
  („Für wen“ und „Ablauf“ je ein Bildschirm), nicht jedes Element einzeln. Kein Extra-Scroll nach dem Hero.
- Avatar = **sein Video** (IMG_2049.mp4), aber nur als ruhiges Startbild: Schleife 0:42–0:44
  (steht, kleine echte Kopfbewegungen), ausgeschnitten mit `tools/video/`, abgelegt in `public/clips/<d|m>/idle/`.
  **Keine Karte in der Hand mehr.** Die Projekte fliegen als große Website-Ansicht (Desktop + Handy) ein (`.show` / `.shot`).
- Scrollen: eine Geste (Rad, Wischen, Taste) = genau ein Schritt. Reihenfolge: Hero → Projekt 1 → 2 → Satz →
  3 → 4 → Für wen → Ablauf → Kontakt (`SLOTS`/`steps`/`go()` in `main.js`).
- Partikel („Nanobots“) **nur einmal**, zwischen Projekt 2 und 3: Zeichen-Chaos, das sich schnell zum Satz formt.
  Aussage ernsthaft und vertrauensbildend, keine flapsigen Sprüche.
- Muss so flüssig laufen wie Version 1: keine teuren Berechnungen pro Bildpunkt. Handy zuerst prüfen.
- Vibe von Version 1 / Referenz: Röhren-Look, flackernde Zeichen, Wand aus verschachtelten Rechtecken.
- Ziel der Seite: Anfragen (Formular in drei Schritten). Projekte nur als beste Ausschnitte.
- Installierte Skills (`.claude/skills/`): Emil Kowalskis Animations-Skills und Impeccable.
  Erst ausführen, wenn der User es sagt. Sein eigener „Google-Skill“ wurde noch nicht gefunden.
- Testen: Die Umgebung hat keine Grafikkarte. `npm run build`, dann `npx vite preview --port 4173`
  nur kurz im selben Befehl starten, mit `?debug` prüfen (Skripte liegen im Scratchpad der Sitzung).
