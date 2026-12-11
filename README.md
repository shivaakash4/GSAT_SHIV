# GSAT — Grain Size Analysis Tool

Static website. Deploy the whole folder to Vercel (or any static host) as is. Everything it needs is bundled,
so it also works offline (fonts fall back to system fonts without internet).

Bundled libraries (js/vendor/): Chart.js 4.4.1 (MIT), chartjs-plugin-datalabels 2.2.0 (MIT), SheetJS xlsx 0.18.5 (Apache-2.0).
Styles: css/gsat.css is built with Tailwind CSS 3. After changing classes in any .html or .js file, rebuild it:
`npx tailwindcss@3 -i css/tailwind.input.css --content "./*.html,./js/*.js" --minify -o css/gsat.css`

```
index.html          Home page (choose Sieve or Laser)
sieve.html          Sieve module (multi-sample batch)
laser.html          Laser module (instrument exports, read in the browser, never uploaded)
js/engine.js        Shared statistics engine (browser + Node)
js/report.js        Shared result tables and master CSV
js/ternary.js       Folk (1954) gravel–sand–mud and sand–silt–clay triangles
js/plotstyle.js     Plot style panel: grid lines, colour palettes, size-class shading, D10/D50/D90 lines
tests/run_tests.js  Regression tests: `node tests/run_tests.js`
tests/fixtures/     GRADISTAT v8 replica outputs; ESPL 2026 input data and Table S1 values
```

## What the engine computes (both modules)

- Folk & Ward (1957) graphic measures: logarithmic (φ) and geometric (µm), with verbal classes
- Method of moments: logarithmic (φ), geometric (µm) and arithmetic (µm); Blott & Pye (2001) descriptions
- D10/D16/D25/D50/D75/D84/D90 (µm), D90/D10, D90−D10, D75/D25, D75−D25, up to 3 modes, sample type
- 16 Blott & Pye (2001) size classes (cobbles → clay); fractions that sieving cannot resolve (inside the pan) are reported as "not resolved", never estimated
- Folk (1954) gravel–sand–mud group, sand–silt–clay group (laser), GRADISTAT-style full sediment name
- Warnings whenever a result depends on an assumption (open top class, pan width, missing 2 mm / 63 µm sieve, material at the instrument range limits)
- Auto-generated methods paragraph

## Calculation model

Each sieve fraction is a class between adjacent sieves. The coarsest sieve's material sits in an open top
class (width = spacing between the two coarsest sieves, or user-set); the pan is a class of user-set width
(default 1 φ). Laser bins use their instrument edges. Percentiles, moments, size classes and plots all use
this one class list.

**ESPL 2026.** With default settings GSAT reproduces the GSAT values in Table S1 of Pandey et al. (2026, ESPL
51:e70413) to 2 dp (ARb4 mean printed as -1.18; recomputes as -1.81), and the "Sam Boggs" moments column.

## Verification (tests/run_tests.js, 373 checks)

- Matches GRADISTAT v8 (Blott & Pye 2001) to 1e-9 on data with an empty top sieve: F&W, all three moment
  types, gravel/sand/mud, Folk group. GRADISTAT's pan is matched with pan width = 8 − φ(finest) for F&W
  and 10 − φ(finest) for moments (GRADISTAT itself uses those two different limits).
- Reproduces ESPL 2026 Table S1 (GSAT column and 'Sam Boggs' moments) for all 17 samples.
- Analytical checks on a normal distribution (Mz, σ, Sk, KG = 1.00, moment kurtosis = 3).

## Known GRADISTAT v8 differences (by design)

GRADISTAT requires an empty size class above the coarsest material (Blott & Pye 2001). If that is not
entered, it fails silently: it anchors its curve at 0 % / 0 φ and gives that material a
mid-point of 0 φ (1 µm in its geometric moments); D10/D90 reuse values left over from the φ95 step; a top sieve
of exactly 2 mm yields 0 % gravel. GSAT does not reproduce these.

## Not yet included

Single-sample unmixing and end-member modelling (QGrain), Blott & Pye (2012) classification, combined
sieve + laser samples, uncertainty estimates, offline bundling of the CDN libraries.
