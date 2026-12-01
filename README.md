# Narko-bandekort, ekstern udgave
Mappen `docs/` er den statiske side (hedder docs, fordi GitHub Pages udgiver den mappe) (Leaflet og skrifttyper ligger lokalt, ingen eksterne kald).
`build/build.py` bygger datafilerne i `docs/data/` fra jeres Excel og GeoJSON; `build/test_ekstern.py` er accepttesten.
Rå Excel-data hører ikke hjemme i dette repo (S2). Tekster og tal skal godkendes, før siden publiceres.

## Indlejring (iframe)

Siden er bygget som en app, der fylder hele den ramme, den vises i, så den kan sættes ind på fx Observatoriets side på ku.dk:

```html
<iframe src="https://frejarnfred.github.io/narko-bandekort-ekstern/"
        title="Spildevand og grupperinger i Danmark"
        style="width:100%;height:640px;border:0" loading="lazy"></iframe>
```

- Anbefalet højde: 600–720 px på computer. Under 760 px bredde lægger panelet sig under kortet.
- Startstof kan vælges i adressen, fx `?stof=Amfetamin`.
- Efter ændringer i `docs/`: kør `python3 build/stamp.py`, så browsere henter de nye filer i stedet for gamle fra cachen.
- Kortet zoomer først med musehjulet, når man har klikket i det, så siden udenom kan rulles normalt.

## Intern udgave

Ligger under `docs/intern/` og udgives på `/intern/`. Den genbruger kortet fra den eksterne udgave (`docs/app.js`) og tilføjer grupperingernes navne, narkorelevans (nationalt), datastyrke, profiler og kildelisten med citater, filtre og CSV-eksport. Alt stammer fra offentligt tilgængelige nyhedskilder.

Byg data: `python3 build/build_intern.py <excel.xlsx> build/regioner_geo.json docs/intern/data` og derefter `python3 build/stamp.py`.
