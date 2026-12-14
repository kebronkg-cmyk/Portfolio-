# Hinweise für Claude

> **Offen: Version 8.** Der User hat ein neues Konzept gewünscht. Vor jeder Arbeit `PLAN-v8.md` lesen.
> Erst umsetzen, wenn der User „los“ sagt. Er achtet auf Credits, also knapp arbeiten.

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
- Avatar = **sein Video** (IMG_2049.mp4), Frame für Frame ausgeschnitten (BiRefNet), grau abgelegt in
  `public/clips/<d|m>/<szene>/NNN.webp` + `public/clips/clips.json` (Ecken der schwarzen Karte pro Frame).
  Scroll gibt nur das Ziel vor; der Abspielkopf läuft in natürlicher Geschwindigkeit hin (`gl/footage.js`).
  Auf die schwarze Karte in seiner Hand wird das Projekt projiziert (reines Schwarz im Frame = Karte).
- Szenen: idle (Hero), spin (Pizza balanciert auf dem Finger), side (holt sie von rechts),
  catch (fängt sie von oben, lächelt), flip (dreht sie um), walk (kommt mit der Karte nah ran = Kontakt).
  Zuordnung pro Projekt über `clip` in `content.js`; Halte-Zeitpunkte in `HOLD` in `gl/stage.js`.
- Partikel („Nanobots“) **nur einmal**: Zeichen-Chaos, das sich von selbst zu einem Satz formt.
  Aussage ernsthaft und vertrauensbildend, keine flapsigen Sprüche.
- Muss so flüssig laufen wie Version 1: keine teuren Berechnungen pro Bildpunkt. Handy zuerst prüfen.
- Vibe von Version 1 / Referenz: Röhren-Look, flackernde Zeichen, Wand aus verschachtelten Rechtecken.
- Ziel der Seite: Anfragen (Formular in drei Schritten). Projekte nur als beste Ausschnitte.
- Installierte Skills (`.claude/skills/`): Emil Kowalskis Animations-Skills und Impeccable.
  Erst ausführen, wenn der User es sagt. Sein eigener „Google-Skill“ wurde noch nicht gefunden.
- Testen: Die Umgebung hat keine Grafikkarte. `npm run build`, dann `npx vite preview --port 4173`
  nur kurz im selben Befehl starten, mit `?debug` prüfen (Skripte liegen im Scratchpad der Sitzung).
