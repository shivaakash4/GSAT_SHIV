#!/usr/bin/env node
/* GSAT engine regression tests. Run: node tests/run_tests.js  (no dependencies) */
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '..', 'js', 'engine.js'));
const grad = require('./fixtures/gradistat_v8_replica.json');
const v1 = require('./fixtures/espl2026_input_data.json').samples;   // ESPL 2026 Tables 1-2 + demo samples
const s1 = require('./fixtures/espl2026_table_s1.json').samples;

let pass = 0, fail = 0;
const failures = [];
function close(name, got, want, tol) {
    const ok = Number.isFinite(got) && Number.isFinite(want) ? Math.abs(got - want) <= tol : got === want;
    if (ok) pass++; else { fail++; failures.push(`${name}: got ${got}, expected ${want} (tol ${tol})`); }
}
function eq(name, got, want) { close(name, got, want, 0); }
const rowsOf = (sizes, w) => sizes.map((s, i) => ({ size: s, weight: w[i] }));

// ---------------------------------------------------------------- A. GRADISTAT v8 on clean data
// GRADISTAT assumes the pan extends to 8 φ for percentiles and to 10 φ for moments; GSAT matches
// each when given the equivalent pan width. Data have an empty top sieve, so GRADISTAT's
// top-sieve defect does not apply.
for (const [name, fx] of Object.entries(grad)) {
    const sizes = fx.apertures_mm, w = fx.weights, g = fx.gradistat;
    const sieves = sizes.filter(s => s > 0);
    const finestPhi = E.mmToPhi(Math.min(...sieves));
    const hasPan = sizes.includes(0);

    const rFW = E.analyse(E.fromSieve(rowsOf(sizes, w), { panWidth: hasPan ? 8 - finestPhi : 1 }));
    close(`${name} F&W mean`, rFW.fw.log.mean, g.fw.Mz, 1e-9);
    close(`${name} F&W sorting`, rFW.fw.log.sd, g.fw.Sd, 1e-9);
    close(`${name} F&W skewness`, rFW.fw.log.skew, g.fw.Sk, 1e-9);
    close(`${name} F&W kurtosis`, rFW.fw.log.kurt, g.fw.Kg, 1e-9);

    const rM = E.analyse(E.fromSieve(rowsOf(sizes, w), { panWidth: hasPan ? 10 - finestPhi : 1 }));
    for (const k of ['mean', 'sd', 'skew', 'kurt']) {
        close(`${name} log moments ${k}`, rM.mom.log[k], g.mom_log[k], 1e-9);
        close(`${name} arithmetic moments ${k}`, rM.mom.arith[k], g.mom_arith[k], Math.abs(g.mom_arith[k]) * 1e-9 + 1e-9);
        close(`${name} geometric moments ${k}`, rM.mom.geo[k], g.mom_geo[k], Math.abs(g.mom_geo[k]) * 1e-9 + 1e-9);
    }
    // GRADISTAT interpolates at exactly 63 µm; GSAT uses a 0.063 mm sieve as the boundary (diff ≤ 0.01 %)
    const r = E.analyse(E.fromSieve(rowsOf(sizes, w), { panWidth: 1 }));
    close(`${name} gravel %`, r.gravel, g.frac.gravel, 0.01);
    close(`${name} sand %`, r.sand, g.frac.sand, 0.01);
    close(`${name} mud %`, r.mud, g.frac.mud, 0.01);
    eq(`${name} Folk group`, r.folk.name, g.group);
}

// ---------------------------------------------------------------- B2. ESPL 2026 Table S1 (GSAT column, 2 dp)
// v2 with default settings reproduces the published GSAT values; ARb4 mean excluded (printed -1.18, computes -1.81)
for (const [name, t] of Object.entries(s1)) {
    const fx = v1[name];
    const r = E.analyse(E.fromSieve(rowsOf(fx.sizes_mm, fx.weights), { panWidth: 1 }));
    const got = [r.fw.log.mean, r.fw.log.sd, r.fw.log.skew, r.fw.log.kurt];
    ['mean', 'sorting', 'skewness', 'kurtosis'].forEach((k, i) => {
        if (name === 'ARb4' && i === 0) return;
        close(`Table S1 ${name} GSAT ${k}`, got[i], t.gsat_fw_table_s1[i], 0.0051);
    });
    // the 'Sam Boggs' moments column = v2 logarithmic moments (published to full precision)
    const m = [r.mom.log.mean, r.mom.log.sd, r.mom.log.skew, r.mom.log.kurt];
    ['mean', 'sd', 'skew', 'kurt'].forEach((k, i) => close(`Table S1 ${name} Boggs moments ${k}`, m[i], t.boggs_moments_table_s1[i], name === 'M6' ? 0.05 : 0.01));
}

// ---------------------------------------------------------------- C. internal consistency
for (const [name, fx] of Object.entries(v1)) {
    const r = E.analyse(E.fromSieve(rowsOf(fx.sizes_mm, fx.weights), { panWidth: 1 }));
    const resolved = r.classes.reduce((s, c) => s + (c.value || 0), 0);
    close(`${name} classes + unresolved = 100`, resolved + r.unresolved, 100, 1e-9);
    close(`${name} gravel+sand+mud = 100`, r.gravel + r.sand + r.mud, 100, 1e-9);
    const gravelClasses = r.classes.filter(c => c.group === 'gravel').reduce((s, c) => s + c.value, 0);
    close(`${name} gravel classes sum to gravel %`, gravelClasses, r.gravel, 1e-9);
    close(`${name} geometric F&W mean = 2^-Mz`, r.fw.geo.mean, 1000 * Math.pow(2, -r.fw.log.mean), 1e-9);
}
// adding an empty sieve above the stack must not change anything
{
    const s = v1.demo_Till;
    const a = E.analyse(E.fromSieve(rowsOf(s.sizes_mm, s.weights), { panWidth: 1 }));
    const b = E.analyse(E.fromSieve(rowsOf([16, ...s.sizes_mm], [0, ...s.weights]), { panWidth: 1 }));
    for (const k of ['mean', 'sd', 'skew', 'kurt']) {
        close(`empty-top invariance F&W ${k}`, b.fw.log[k], a.fw.log[k], 1e-12);
        close(`empty-top invariance moments ${k}`, b.mom.log[k], a.mom.log[k], 1e-12);
    }
}
// audit regressions (2026-12-10)
{
    const an = (sizes, w, o = { panWidth: 1 }) => E.analyse(E.fromSieve(rowsOf(sizes, w), o));
    const sum = (r, g) => r.classes.filter(c => c.group === g).reduce((a, c) => a + (c.value || 0), 0);
    // 0.063 mm sieve: sand classes must add up to sand %
    let r = an([2, 1, 0.5, 0.25, 0.125, 0.063, 0], [5, 10, 30, 30, 15, 6, 4]);
    close('0.063 sieve: sand classes = sand %', sum(r, 'sand'), r.sand, 1e-9);
    // no 2 mm sieve: gravel classes must add up to gravel %
    r = an([8, 4, 1, 0.5, 0.25, 0.125, 0.0625, 0], [5, 10, 30, 30, 15, 5, 3, 2]);
    close('no 2 mm sieve: gravel classes = gravel %', sum(r, 'gravel'), r.gravel, 1e-9);
    close('no 2 mm sieve: sand classes = sand %', sum(r, 'sand'), r.sand, 1e-9);
    // coarsest sieve finer than 2 mm with a wide top class: no gravel anywhere
    r = an([0.5, 0.25, 0.125, 0.0625, 0], [40, 30, 20, 8, 2], { panWidth: 1, topWidth: 3 });
    close('top sieve < 2 mm: gravel classes zero', sum(r, 'gravel'), 0, 1e-12);
    close('top sieve < 2 mm: sand classes = sand %', sum(r, 'sand'), r.sand, 1e-9);
    // empty pan row leaves nothing unresolved
    r = an([1, 0.5, 0], [10, 0, 0]);
    eq('empty pan: nothing unresolved', r.classes.some(c => c.value === null), false);
    eq('empty pan: name keeps sand subclass', r.sedimentName, 'Very Well Sorted Very Coarse Sand');
    // modes ignore the open top class and pan
    r = an([8, 4, 2, 1, 0.5, 0.25, 0.125, 0.0625, 0], [150.5, 85.2, 45, 25, 15, 10.5, 5, 12, 45]);
    eq('till: modes only from measured classes', r.modes.every(m => m.cls !== 0 && m.cls !== r.dist.classes.length - 1), true);
    // sizes typed in micrometres are flagged
    r = an([2000, 1000, 500, 0], [10, 20, 30, 5]);
    eq('micrometre input warned', r.warnings.some(w => /mm, not µm/.test(w)), true);
}
eq('Folk SSC silt:clay exactly 2 is silty', E.folkSSC(60, 26.6666666667, 13.3333333333).code, 'zS');
eq('Folk SSC silt:clay exactly 0.5 is clayey', E.folkSSC(60, 13.3333333333, 26.6666666667).code, 'cS');
// Folk (1954) group spot checks (thresholds as GRADISTAT)
eq('Folk 71/17/11', E.folkGSM(71.4, 17.2, 11.4).code, 'msG');
eq('Folk 40/40/20', E.folkGSM(40, 40, 20).code, 'msG');
eq('Folk 30 exactly is gS', E.folkGSM(30, 68, 2).code, 'gS');
eq('Folk 0.005 gravel is slightly gravelly', E.folkGSM(0.005, 90, 9.995).code, '(g)S');
eq('Folk SSC 60/30/10', E.folkSSC(60, 30, 10).code, 'zS');
eq('Folk SSC 5/40/55', E.folkSSC(5, 40, 55).code, 'M');

// ---------------------------------------------------------------- D. laser bins: analytical check
// Normal distribution in φ (mean 2, sd 0.5) on 0.05 φ bins: F&W -> Mz 2, Sd 0.5, Sk 0, KG 1.00;
// moments -> mean 2, sd 0.5, skew 0, kurtosis 3.
{
    const lower = [], upper = [], vals = [];
    const pdf = (x) => Math.exp(-0.5 * ((x - 2) / 0.5) ** 2);
    for (let phi = -1; phi < 6.9999; phi += 0.05) {
        upper.push(E.phiToUm(phi)); lower.push(E.phiToUm(phi + 0.05)); vals.push(pdf(phi + 0.025));
    }
    const r = E.analyse(E.fromBins(lower, upper, vals));
    close('normal F&W mean', r.fw.log.mean, 2, 0.002);
    close('normal F&W sorting', r.fw.log.sd, 0.5, 0.003);
    close('normal F&W skewness', r.fw.log.skew, 0, 0.002);
    close('normal F&W kurtosis', r.fw.log.kurt, 1.0, 0.01);
    close('normal moments mean', r.mom.log.mean, 2, 1e-6);
    close('normal moments sd', r.mom.log.sd, 0.5, 0.002);
    close('normal moments skew', r.mom.log.skew, 0, 1e-6);
    close('normal moments kurt', r.mom.log.kurt, 3, 0.01);
    eq('normal is unimodal', r.modality, 'Unimodal');
    eq('normal name', r.sedimentName, 'Well Sorted Medium Sand');
    // two components -> bimodal
    const v2 = lower.map((_, i) => { const x = -1 + i * 0.05 + 0.025; return Math.exp(-0.5 * ((x - 1) / 0.4) ** 2) + 0.6 * Math.exp(-0.5 * ((x - 5) / 0.5) ** 2); });
    eq('two components bimodal', E.analyse(E.fromBins(lower, upper, v2)).modality, 'Bimodal');
}
// edgesFromSizes: lower-edge layout with a closing edge (Beckman LS 13 320 style)
{
    const sizes = [0.375, 0.5, 1, 2];
    const e = E.edgesFromSizes(sizes, 'lower', 4);
    eq('lower edges last upper', e.upper[3], 4);
    eq('lower edges first upper', e.upper[0], 0.5);
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) { console.log(failures.slice(0, 40).join('\n')); process.exit(1); }
