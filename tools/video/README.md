# Video → Avatar

So entstehen die Bilder in `public/clips/` aus deinem Video (Pfade in den Skripten anpassen):

1. `extract.sh` – schneidet die Szenen mit ffmpeg heraus (15 Bilder/s).
2. `matte.py` – stellt dich frei (rembg, Modell `birefnet-general-lite`). Läuft in Portionen,
   weil das Modell sonst Speicher frisst: `while python3 matte.py 12; [ $? -eq 3 ]; do :; done`
3. `track.py` – findet in jedem Bild die vier Ecken der schwarzen Karte; `review.py` zeichnet sie
   zur Kontrolle auf Übersichtsbilder.
4. `compose.py idle spin side catch flip walk` – schreibt die fertigen WebP-Bilder (grau + Maske,
   Karte = reines Schwarz) und `clips.json`.

Benötigt: ffmpeg, Python mit `opencv-python-headless numpy pillow rembg onnxruntime`.
