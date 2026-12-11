# GSAT — Grain Size Analysis Tool

Use the website https://gsat-shiv.vercel.app/ and calculate your data

## How to cite

If you use GSAT in your work, please cite:

Pandey, A.K., Pandey, M., Saini, R., Gupta, R. and Chaudhari, N., 2026. Analyses of Glacial Sediments From
Princess Elizabeth Land, East Antarctica Using a Standardised Computational Approach: Grain Size Analysis Tool (GSAT).
*Earth Surface Processes and Landforms*, 51(9), p.e70413. https://doi.org/10.1002/esp.70413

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


## Verification (tests/run_tests.js, 373 checks)

- Matches GRADISTAT v8 (Blott & Pye 2001) to 1e-9 on data with an empty top sieve: F&W, all three moment
  types, gravel/sand/mud, Folk group. GRADISTAT's pan is matched with pan width = 8 − φ(finest) for F&W
  and 10 − φ(finest) for moments (GRADISTAT itself uses those two different limits).

## Licence

GSAT is released under the MIT Licence (see [LICENSE](LICENSE)). The bundled libraries in `js/vendor/` keep their own
licences (Chart.js and chartjs-plugin-datalabels: MIT; SheetJS: Apache-2.0).
