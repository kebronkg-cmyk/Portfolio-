# Plan Version 8: Neues Konzept (umgesetzt)

Stand: Feedback des Users zu Version 7 (Video-Avatar mit Karte in der Hand).
Umgesetzt: Hero-Schleife ohne Karte, einfliegende Websites, ein Schritt pro Geste, Satz zwischen Projekt 2 und 3, Kontakt groß und mittig.
Offen: ein neuer kurzer Clip (links/rechts schauen, lächeln) würde den Hero noch lebendiger machen.

## Feedback zu Version 7 (vom User)
- Die Projektion auf die Karte in der Hand ist zu schwach und unscharf, flackert weg und wieder da
  (z. B. bei Omer's Hair). Sie ist nicht sauber im Viereck, man sieht die Rückseite der Karte, und alles ruckelt.
- Das Video ist nicht flüssig. Er steht „komisch“ da, Lachen bricht ab, die Bewegungen wirken nicht real.
  Die Pizza-Szene wirkt albern.
- Am Ende nach „Ablauf“ zuckt er nach vorne und wieder zurück.
- Zu viel Leere zwischen Hero, Partikel-Satz und erstem Projekt.
- Partikel-Satz am Anfang soll weg: direkt vom Hero zum ersten Projekt.
  Der Satz (Inhalt bleibt) soll mitten zwischen die Projekte und „cooler“ aussehen.
- Schriftzug DEVELOPER/DESIGNER: auf dem iPad „überragend“, auf dem Handy ok.
  Am Computer wirkt er schwach und zu klein und wird teils von der oberen Zeile (Meta-Tags) verdeckt.
- Scrollen ist noch nicht fein abgestimmt und nervt: kürzere Abstände, bei jedem Punkt sicher landen.
- „Projekt anfragen“ im Kontakt größer und mittig.
- Er selbst soll größer im Bild sein (auch auf dem iPad).

## Neues Konzept (Empfehlung, vom User selbst vorgeschlagen)
1. **Hero:** Er ist nur das Startbild, größer, mit kleiner, echter Bewegung (schaut links, schaut rechts,
   lächelt) als ruhige Schleife. Nur durchgehende Videostücke, keine Schnitte mitten im Lachen.
   Der Schriftzug bleibt im Stil der iPad-Ansicht: größer, und nichts darf ihn verdecken.
2. **Keine Karte mehr in der Hand.** Projekte fliegen als große, scharfe Website-Ansichten ein
   (echtes Bild/DOM, kein Shader auf der Karte). Beim Scrollen fliegt die aktuelle raus und die nächste rein.
3. **Scrollen:** eine Geste = ein Schritt (Projekt 1 → 2 → Satz → 3 → 4 → Für wen → Ablauf → Kontakt).
   Kurze Abschnitte, fester Stopp pro Schritt, kein Leerlauf dazwischen.
4. **Satz** („Deine Website spricht zuerst…“) zwischen Projekt 2 und 3. Es ist der einzige Partikel-Moment,
   die Zeichen formen sich schnell zum Satz. Kein Extra-Scroll.
5. **Kontakt:** keine Lauf-Szene mehr (sie verursacht das Zucken). Ruhiges Bild von ihm, und
   „Projekt anfragen“ groß und mittig.

### Alternative (nur falls er die Karte in der Hand doch behalten will)
Eine saubere, digitale Karte wird in seine Hände eingesetzt und mitgeführt. Hände und Karte bleiben stabil,
man sieht keine Rückseite. Das ist deutlich aufwändiger und riskanter; ich empfehle das neue Konzept oben.

## Bestes Ausgangsmaterial (vor dem Bauen klären)
Am saubersten wird es mit einem **neuen kurzen Clip (5–8 s)**:
- Bildausschnitt von der Hüfte aufwärts.
- Ruhiger, einfarbiger Hintergrund und gutes Licht.
- Ablauf: steht ruhig, schaut links, schaut rechts, lächelt kurz, zurück zur Mitte.
- Hände ohne Gegenstand.

Ohne neuen Clip nehmen wir die ruhigsten Stellen aus IMG_2049.mp4. Das Rohmaterial muss dafür neu
hochgeladen werden: Der Scratchpad der alten Sitzung ist weg, die Pipeline liegt aber in `tools/video/`.

## Umsetzung (Reihenfolge, sparsam)
1. Video: Hero-Schleife schneiden und freistellen (`tools/video/`). Die Clips spin/side/catch/flip/walk
   werden aus `public/clips/` entfernt; das spart auch Ladezeit.
2. `gl/stage.js`: Karten-Logik raus (Homographie, `HOLD`, Sheets). Er bleibt groß im Hero.
3. Projekte als einfliegende Website-Bilder (CSS/DOM mit transform/opacity, flüssig auf dem Handy).
4. Scroll-Schritte in `main.js` neu: ein Stopp pro Schritt, kurze Abschnitte.
5. Satz zwischen Projekt 2 und 3, Hero-Schriftzug größer und frei, Kontakt mit großem CTA.
6. Prüfen: Handy, iPad, Desktop. Danach pushen und den Link nennen.
