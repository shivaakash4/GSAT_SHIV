/*!
 * GSAT engine v2 — shared statistics for sieve and laser grain-size data.
 * Runs in the browser (window.GSATEngine) and in Node (require('./engine.js')).
 *
 * Model: every sample is a list of size classes, each with a coarse and a fine φ limit and a
 * weight %. Sieve data become classes between adjacent sieves, plus an open top class above the
 * coarsest sieve and a pan class below the finest sieve (widths are explicit, user-set
 * assumptions). Laser data become fully bounded instrument bins. Every statistic is computed from
 * that one class list, so percentiles, moments, size classes and plots share the same assumptions.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.GSATEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const VERSION = '2.0.0';
    const EPS = 1e-9;
    const fin = Number.isFinite;
    const phiToUm = (phi) => 1000 * Math.pow(2, -phi);
    const umToPhi = (um) => -Math.log2(um / 1000);
    const mmToPhi = (mm) => -Math.log2(mm);
    const titleCase = (s) => s.replace(/\b\w/g, c => c.toUpperCase());

    // ------------------------------------------------------------------ size classes
    // Blott & Pye (2001) modification of the Udden–Wentworth scale (as used by GRADISTAT).
    function sizeClasses(clayPhi) {
        const list = [
            { key: 'cobble', name: 'Cobbles and Coarser', group: 'gravel', coarse: -Infinity, fine: -6 },
            { key: 'vcGravel', name: 'Very Coarse Gravel', group: 'gravel', coarse: -6, fine: -5 },
            { key: 'cGravel', name: 'Coarse Gravel', group: 'gravel', coarse: -5, fine: -4 },
            { key: 'mGravel', name: 'Medium Gravel', group: 'gravel', coarse: -4, fine: -3 },
            { key: 'fGravel', name: 'Fine Gravel', group: 'gravel', coarse: -3, fine: -2 },
            { key: 'vfGravel', name: 'Very Fine Gravel', group: 'gravel', coarse: -2, fine: -1 },
            { key: 'vcSand', name: 'Very Coarse Sand', group: 'sand', coarse: -1, fine: 0 },
            { key: 'cSand', name: 'Coarse Sand', group: 'sand', coarse: 0, fine: 1 },
            { key: 'mSand', name: 'Medium Sand', group: 'sand', coarse: 1, fine: 2 },
            { key: 'fSand', name: 'Fine Sand', group: 'sand', coarse: 2, fine: 3 },
            { key: 'vfSand', name: 'Very Fine Sand', group: 'sand', coarse: 3, fine: 4 },
            { key: 'vcSilt', name: 'Very Coarse Silt', group: 'silt', coarse: 4, fine: 5 },
            { key: 'cSilt', name: 'Coarse Silt', group: 'silt', coarse: 5, fine: 6 },
            { key: 'mSilt', name: 'Medium Silt', group: 'silt', coarse: 6, fine: 7 },
            { key: 'fSilt', name: 'Fine Silt', group: 'silt', coarse: 7, fine: 8 },
            { key: 'vfSilt', name: 'Very Fine Silt', group: 'silt', coarse: 8, fine: 9 },
            { key: 'clay', name: 'Clay', group: 'clay', coarse: 9, fine: Infinity }
        ];
        if (clayPhi === 8) {
            // Wentworth / Folk (1954) clay limit at 3.9 µm: no "very fine silt" class
            return list.filter(c => c.key !== 'vfSilt').map(c => c.key === 'clay' ? { ...c, coarse: 8 } : c);
        }
        return list;
    }

    // ------------------------------------------------------------------ verbal descriptions
    const describe = {
        // Mean size: Blott & Pye (2001) / GRADISTAT names
        meanBP2001(phi) {
            if (!fin(phi)) return 'n/a';
            if (phi <= -5) return 'Very Coarse Gravel';
            if (phi <= -4) return 'Coarse Gravel';
            if (phi <= -3) return 'Medium Gravel';
            if (phi <= -2) return 'Fine Gravel';
            if (phi <= -1) return 'Very Fine Gravel';
            if (phi <= 0) return 'Very Coarse Sand';
            if (phi <= 1) return 'Coarse Sand';
            if (phi <= 2) return 'Medium Sand';
            if (phi <= 3) return 'Fine Sand';
            if (phi <= 4) return 'Very Fine Sand';
            if (phi <= 5) return 'Very Coarse Silt';
            if (phi <= 6) return 'Coarse Silt';
            if (phi <= 7) return 'Medium Silt';
            if (phi <= 8) return 'Fine Silt';
            if (phi <= 9) return 'Very Fine Silt';
            return 'Clay';
        },
        // Mean size: Wentworth (1922) names (GSAT v1 behaviour)
        meanWentworth(phi) {
            if (!fin(phi)) return 'n/a';
            if (phi < -8) return 'Boulder';
            if (phi < -6) return 'Cobble';
            if (phi < -2) return 'Pebble';
            if (phi < -1) return 'Granule';
            if (phi < 0) return 'Very Coarse Sand';
            if (phi < 1) return 'Coarse Sand';
            if (phi < 2) return 'Medium Sand';
            if (phi < 3) return 'Fine Sand';
            if (phi < 4) return 'Very Fine Sand';
            if (phi < 5) return 'Coarse Silt';
            if (phi < 6) return 'Medium Silt';
            if (phi < 7) return 'Fine Silt';
            if (phi < 8) return 'Very Fine Silt';
            return 'Clay';
        },
        // Folk & Ward (1957) graphic measures (φ)
        fwSorting(sd) {
            if (!fin(sd)) return 'n/a';
            if (sd < 0.35) return 'Very well sorted';
            if (sd < 0.50) return 'Well sorted';
            if (sd < 0.71) return 'Moderately well sorted';
            if (sd < 1.00) return 'Moderately sorted';
            if (sd < 2.00) return 'Poorly sorted';
            if (sd < 4.00) return 'Very poorly sorted';
            return 'Extremely poorly sorted';
        },
        fwSkewness(sk) {
            if (!fin(sk)) return 'n/a';
            if (sk > 0.3) return 'Strongly fine skewed';
            if (sk > 0.1) return 'Fine skewed';
            if (sk >= -0.1) return 'Near symmetrical';
            if (sk >= -0.3) return 'Coarse skewed';
            return 'Strongly coarse skewed';
        },
        fwKurtosis(kg) {
            if (!fin(kg)) return 'n/a';
            if (kg < 0.67) return 'Very platykurtic';
            if (kg < 0.90) return 'Platykurtic';
            if (kg < 1.11) return 'Mesokurtic';
            if (kg < 1.50) return 'Leptokurtic';
            if (kg < 3.00) return 'Very leptokurtic';
            return 'Extremely leptokurtic';
        },
        // Logarithmic method of moments (φ): descriptive terms of Blott & Pye (2001, Table 2)
        momSorting(sd) {
            if (!fin(sd)) return 'n/a';
            if (sd < 0.35) return 'Very well sorted';
            if (sd < 0.50) return 'Well sorted';
            if (sd < 0.70) return 'Moderately well sorted';
            if (sd < 1.00) return 'Moderately sorted';
            if (sd < 2.00) return 'Poorly sorted';
            if (sd < 4.00) return 'Very poorly sorted';
            return 'Extremely poorly sorted';
        },
        momSkewness(sk) {
            if (!fin(sk)) return 'n/a';
            if (sk > 1.30) return 'Very fine skewed';
            if (sk > 0.43) return 'Fine skewed';
            if (sk >= -0.43) return 'Symmetrical';
            if (sk >= -1.30) return 'Coarse skewed';
            return 'Very coarse skewed';
        },
        momKurtosis(k) {
            if (!fin(k)) return 'n/a';
            if (k < 1.70) return 'Very platykurtic';
            if (k < 2.55) return 'Platykurtic';
            if (k < 3.70) return 'Mesokurtic';
            if (k < 7.40) return 'Leptokurtic';
            return 'Very leptokurtic';
        }
    };

    // ------------------------------------------------------------------ Folk (1954)
    // Gravel–sand–mud groups. Thresholds as in GRADISTAT: gravel > 80 / > 30 / > 5 / > 0 (trace);
    // sand:mud ≥ 9, ≥ 1, ≥ 1/9.
    function folkGSM(gravel, sand, mud) {
        let ratio;
        if (mud <= EPS && sand <= EPS) ratio = 0;
        else if (mud <= EPS) ratio = 10;
        else if (sand <= EPS) ratio = 0.01;
        else ratio = sand / mud;
        const pick = (names) => {
            if (gravel > 80) return 'Gravel';
            if (gravel > 30) return names[0];
            if (gravel > 5) return names[1];
            if (gravel > EPS) return names[2];
            return names[3];
        };
        let name;
        if (ratio >= 9) name = pick(['Sandy Gravel', 'Gravelly Sand', 'Slightly Gravelly Sand', 'Sand']);
        else if (ratio >= 1) name = pick(['Muddy Sandy Gravel', 'Gravelly Muddy Sand', 'Slightly Gravelly Muddy Sand', 'Muddy Sand']);
        else if (ratio >= 1 / 9) name = pick(['Muddy Gravel', 'Gravelly Mud', 'Slightly Gravelly Sandy Mud', 'Sandy Mud']);
        else name = pick(['Muddy Gravel', 'Gravelly Mud', 'Slightly Gravelly Mud', 'Mud']);
        return { name, code: FOLK_GSM_CODES[name] };
    }
    const FOLK_GSM_CODES = {
        'Gravel': 'G', 'Sandy Gravel': 'sG', 'Muddy Sandy Gravel': 'msG', 'Muddy Gravel': 'mG',
        'Gravelly Sand': 'gS', 'Gravelly Muddy Sand': 'gmS', 'Gravelly Mud': 'gM',
        'Slightly Gravelly Sand': '(g)S', 'Slightly Gravelly Muddy Sand': '(g)mS',
        'Slightly Gravelly Sandy Mud': '(g)sM', 'Slightly Gravelly Mud': '(g)M',
        'Sand': 'S', 'Muddy Sand': 'mS', 'Sandy Mud': 'sM', 'Mud': 'M'
    };

    // Sand–silt–clay groups (Folk 1954): sand 90 / 50 / 10 %; silt:clay 2:1 and 1:2.
    function folkSSC(sand, silt, clay) {
        const tot = sand + silt + clay;
        if (tot <= EPS) return null;
        const s = 100 * sand / tot;
        const r = clay <= EPS ? Infinity : silt / clay;
        const band = r >= 2 ? 0 : r > 0.5 ? 1 : 2;
        let name;
        if (s >= 90) name = 'Sand';
        else if (s >= 50) name = ['Silty Sand', 'Muddy Sand', 'Clayey Sand'][band];
        else if (s >= 10) name = ['Sandy Silt', 'Sandy Mud', 'Sandy Clay'][band];
        else name = ['Silt', 'Mud', 'Clay'][band];
        const codes = { 'Sand': 'S', 'Silty Sand': 'zS', 'Muddy Sand': 'mS', 'Clayey Sand': 'cS', 'Sandy Silt': 'sZ', 'Sandy Mud': 'sM', 'Sandy Clay': 'sC', 'Silt': 'Z', 'Mud': 'M', 'Clay': 'C' };
        return { name, code: codes[name], sandPct: s, siltPct: 100 * silt / tot, clayPct: 100 * clay / tot };
    }

    // ------------------------------------------------------------------ building distributions
    // rows: [{size (mm, 0 = pan), weight}]. opts: {panWidth (Δφ), topWidth (Δφ or null = auto)}
    function fromSieve(rows, opts = {}) {
        const bySize = new Map();
        rows.forEach(r => {
            const size = Number(r.size), w = Number(r.weight);
            if (!fin(size) || !fin(w)) return;
            const key = size <= 0 ? 0 : size;
            bySize.set(key, (bySize.get(key) || 0) + Math.max(0, w));   // duplicate sizes / pans summed
        });
        const sieves = [...bySize.entries()].filter(([s]) => s > 0).map(([size, weight]) => ({ size, weight, phi: mmToPhi(size) }))
            .sort((a, b) => b.size - a.size);
        const panWeight = bySize.has(0) ? bySize.get(0) : null;
        if (sieves.length === 0) return null;
        const total = sieves.reduce((s, x) => s + x.weight, 0) + (panWeight || 0);
        if (!(total > 0)) return null;

        const topWidthAuto = sieves.length >= 2 ? sieves[1].phi - sieves[0].phi : 1;
        const topWidth = opts.topWidth > 0 ? opts.topWidth : topWidthAuto;
        const panWidth = opts.panWidth > 0 ? opts.panWidth : 1;
        const finestPhi = sieves[sieves.length - 1].phi;

        const classes = sieves.map((s, i) => ({
            kind: i === 0 ? 'top' : 'sieve',
            coarsePhi: i === 0 ? s.phi - topWidth : sieves[i - 1].phi,
            finePhi: s.phi,
            weight: s.weight,
            label: `${s.size} mm`,
            sieveMm: s.size
        }));
        if (panWeight !== null) classes.push({ kind: 'pan', coarsePhi: finestPhi, finePhi: finestPhi + panWidth, weight: panWeight, label: 'Pan', sieveMm: 0 });
        classes.forEach(c => { c.pct = 100 * c.weight / total; });
        return {
            type: 'sieve', classes, total, topWidth, topWidthAuto, panWidth,
            sieves, hasPan: panWeight !== null, finestPhi, coarsestPhi: sieves[0].phi,
            finestMm: sieves[sieves.length - 1].size, coarsestMm: sieves[0].size
        };
    }

    // Instrument bins with explicit edges (µm). lowerUm[i] < upperUm[i]; values are % (any total, normalised).
    function fromBins(lowerUm, upperUm, values) {
        const classes = [];
        let raw = 0;
        for (let i = 0; i < values.length; i++) {
            const v = Number(values[i]);
            if (!fin(v) || !(lowerUm[i] > 0) || !(upperUm[i] > lowerUm[i])) continue;
            raw += Math.max(0, v);
            classes.push({ kind: 'bin', coarsePhi: umToPhi(upperUm[i]), finePhi: umToPhi(lowerUm[i]), weight: Math.max(0, v), lowerUm: lowerUm[i], upperUm: upperUm[i], label: `${+lowerUm[i].toPrecision(4)}–${+upperUm[i].toPrecision(4)} µm` });
        }
        if (!(raw > 0)) return null;
        classes.sort((a, b) => a.coarsePhi - b.coarsePhi);
        classes.forEach(c => { c.pct = 100 * c.weight / raw; });
        // measured range = first/last bins holding material
        const nz = classes.filter(c => c.pct > 0);
        return { type: 'bins', classes, total: raw, rawSum: raw, coarseLimitPhi: classes[0].coarsePhi, fineLimitPhi: classes[classes.length - 1].finePhi, firstNonZero: nz[0], lastNonZero: nz[nz.length - 1] };
    }

    // Builds bin edges from an instrument size column.
    // mode 'lower': sizes are lower channel edges (Beckman LS 13 320, Malvern export); an extra final edge may be given.
    // mode 'upper': sizes are upper edges. mode 'centre': sizes are bin centres (geometric mid-points between neighbours).
    function edgesFromSizes(sizesUm, mode, extraEdgeUm) {
        const n = sizesUm.length;
        const asc = sizesUm[n - 1] > sizesUm[0];
        const s = asc ? sizesUm.slice() : sizesUm.slice().reverse();
        const ratio = n >= 2 ? s[1] / s[0] : 2;
        const ratioEnd = n >= 2 ? s[n - 1] / s[n - 2] : 2;
        let lower = [], upper = [];
        if (mode === 'lower') {
            lower = s;
            upper = s.map((x, i) => i < n - 1 ? s[i + 1] : (extraEdgeUm > x ? extraEdgeUm : x * ratioEnd));
        } else if (mode === 'upper') {
            upper = s;
            lower = s.map((x, i) => i > 0 ? s[i - 1] : (extraEdgeUm > 0 && extraEdgeUm < x ? extraEdgeUm : x / ratio));
        } else {
            const mid = (a, b) => Math.sqrt(a * b);
            lower = s.map((x, i) => i > 0 ? mid(s[i - 1], x) : x / Math.sqrt(ratio));
            upper = s.map((x, i) => i < n - 1 ? mid(x, s[i + 1]) : x * Math.sqrt(ratioEnd));
        }
        return { lower, upper, reversed: !asc };
    }

    // ------------------------------------------------------------------ core helpers
    function cumPoints(dist) {
        const pts = [{ phi: dist.classes[0].coarsePhi, cum: 0 }];
        let cum = 0;
        dist.classes.forEach((c, i) => {
            cum += c.pct;
            pts.push({ phi: c.finePhi, cum: i === dist.classes.length - 1 ? 100 : Math.min(cum, 100), cls: i });
        });
        return pts;
    }

    // φ at which p % of the sample is coarser; also returns the class it falls in
    function percentile(pts, p) {
        for (let k = 0; k < pts.length - 1; k++) {
            const a = pts[k], b = pts[k + 1];
            if (b.cum > a.cum && p > a.cum && p <= b.cum) {
                return { phi: a.phi + (p - a.cum) * (b.phi - a.phi) / (b.cum - a.cum), cls: k };
            }
        }
        return { phi: pts[pts.length - 1].phi, cls: pts.length - 2 };
    }

    // cumulative % coarser than φ (linear within each class)
    function cumAt(pts, phi) {
        if (phi <= pts[0].phi) return 0;
        for (let k = 0; k < pts.length - 1; k++) {
            const a = pts[k], b = pts[k + 1];
            if (phi <= b.phi) return b.phi > a.phi ? a.cum + (phi - a.phi) * (b.cum - a.cum) / (b.phi - a.phi) : b.cum;
        }
        return 100;
    }

    function moments(xs, ws) {
        let m = 0;
        xs.forEach((x, i) => { m += ws[i] * x; });
        m /= 100;
        let v = 0, s3 = 0, s4 = 0;
        xs.forEach((x, i) => { const d = x - m; v += ws[i] * d * d; s3 += ws[i] * d * d * d; s4 += ws[i] * d * d * d * d; });
        const sd = Math.sqrt(v / 100);
        return { mean: m, sd, skew: (s3 / 100) / Math.pow(sd, 3), kurt: (s4 / 100) / Math.pow(sd, 4) };
    }

    // ------------------------------------------------------------------ analysis
    // opts: { clayPhi: 9 (2 µm, Blott & Pye 2001 / GRADISTAT) or 8 (3.9 µm, Wentworth / Folk 1954),
    //         meanScale: 'BP2001' | 'Wentworth' }
    function analyse(dist, opts = {}) {
        const clayPhi = opts.clayPhi === 8 ? 8 : 9;
        const meanScale = opts.meanScale === 'Wentworth' ? 'Wentworth' : 'BP2001';
        const C = dist.classes;
        const pts = cumPoints(dist);
        const isSieve = dist.type === 'sieve';
        const topIdx = isSieve ? 0 : -1;
        const panIdx = isSieve && dist.hasPan ? C.length - 1 : -1;

        // --- percentiles (φ at % coarser)
        const P = {}, flags = { top: [], pan: [] };
        const labelFor = (p) => `D${100 - p}`;   // % finer convention (D95 = φ5)
        [1, 5, 10, 16, 25, 50, 75, 84, 90, 95, 99].forEach(p => {
            const r = percentile(pts, p);
            P[p] = r.phi;
            if ([5, 10, 16, 25, 50, 75, 84, 90, 95].includes(p)) {
                if (r.cls === topIdx && C[topIdx].pct > 0) flags.top.push(labelFor(p));
                if (r.cls === panIdx) flags.pan.push(labelFor(p));
            }
        });

        // --- Folk & Ward (1957) graphic measures
        const Mz = (P[16] + P[50] + P[84]) / 3;
        const Sd = (P[84] - P[16]) / 4 + (P[95] - P[5]) / 6.6;
        const Sk = (P[16] + P[84] - 2 * P[50]) / (2 * (P[84] - P[16])) + (P[5] + P[95] - 2 * P[50]) / (2 * (P[95] - P[5]));
        const Kg = (P[95] - P[5]) / (2.44 * (P[75] - P[25]));
        const fwLog = { mean: Mz, sd: Sd, skew: Sk, kurt: Kg };
        // geometric (µm) versions are exact transforms of the φ values
        const fwGeo = { mean: phiToUm(Mz), sd: Math.pow(2, Sd), skew: -Sk, kurt: Kg };

        // --- method of moments: logarithmic (φ), geometric (µm), arithmetic (µm)
        const w = C.map(c => c.pct);
        const midPhi = C.map(c => (c.coarsePhi + c.finePhi) / 2);
        const momLog = moments(midPhi, w);
        const momGeo = { mean: phiToUm(momLog.mean), sd: Math.pow(2, momLog.sd), skew: -momLog.skew, kurt: momLog.kurt };
        const momArith = moments(C.map(c => (phiToUm(c.coarsePhi) + phiToUm(c.finePhi)) / 2), w);

        // --- percentile sizes and indices (D-values in % finer, µm)
        const D = { D10: phiToUm(P[90]), D16: phiToUm(P[84]), D25: phiToUm(P[75]), D50: phiToUm(P[50]), D75: phiToUm(P[25]), D84: phiToUm(P[16]), D90: phiToUm(P[10]), D1: phiToUm(P[99]), D99: phiToUm(P[1]) };
        const indices = {
            'D90/D10': D.D90 / D.D10, 'D90-D10': D.D90 - D.D10, 'D75/D25': D.D75 / D.D25, 'D75-D25': D.D75 - D.D25,
            'phi10-phi90': P[90] - P[10], 'phi25-phi75': P[75] - P[25]
        };

        // --- gravel / sand / mud
        const warnings = [];
        const nearSieve = (phi) => isSieve ? dist.sieves.find(s => Math.abs(s.phi - phi) < 0.05) : null;
        const cumAtBoundary = (phi) => { const s = nearSieve(phi); return s ? cumAt(pts, s.phi) : cumAt(pts, phi); };
        let gravel, mud;
        if (isSieve) {
            gravel = dist.coarsestPhi > -1 + 0.05 ? 0 : cumAtBoundary(-1);
            if (dist.coarsestPhi > -1 + 0.05 && C[0].pct > 0) warnings.push(`The coarsest sieve (${dist.coarsestMm} mm) is finer than 2 mm and holds ${C[0].pct.toFixed(1)}%: any gravel in it is counted as sand.`);
            if (dist.finestPhi < 4 - 0.05) {
                mud = dist.hasPan ? C[panIdx].pct : 0;
                if (mud > 0) warnings.push(`Finest sieve is ${dist.finestMm} mm (> 0.063 mm): the pan includes very fine sand, so mud % is an upper bound and the class name may be too muddy.`);
            } else {
                mud = 100 - cumAtBoundary(4);
            }
            if (!nearSieve(-1) && dist.coarsestPhi < -1 && (dist.finestPhi > -1 || dist.hasPan)) warnings.push('No 2 mm sieve: the gravel/sand split is interpolated between the sieves either side of 2 mm.');
            if (!nearSieve(4) && dist.finestPhi > 4.05) warnings.push('No 0.063 mm sieve: the sand/mud split is interpolated between the sieves either side of 63 µm.');
        } else {
            gravel = cumAt(pts, -1);
            mud = 100 - cumAt(pts, 4);
        }
        gravel = Math.max(0, Math.min(100, gravel));
        mud = Math.max(0, Math.min(100 - gravel, mud));
        if (mud < 1e-6) mud = 0;
        const sand = Math.max(0, 100 - gravel - mud);

        // --- size classes; parts of the distribution that were not measured are left unresolved.
        // Boundaries snap to a sieve within 0.05 φ (e.g. 0.063 mm for 63 µm), and when the coarsest sieve is finer
        // than 2 mm nothing is counted as gravel, so the classes always add up to the gravel / sand / mud split.
        const noGravel = isSieve && dist.coarsestPhi > -1 + 0.05;
        const classCum = (phi) => {
            if (!Number.isFinite(phi)) return phi < 0 ? 0 : 100;
            if (noGravel && phi <= -1 + EPS) return 0;
            if (noGravel && phi < dist.coarsestPhi) return 0;
            return cumAtBoundary(phi);
        };
        const panHolds = isSieve && dist.hasPan && C[panIdx].pct > 0;
        const resolvedFinePhi = panHolds ? dist.finestPhi : Infinity;
        const topClass = isSieve && C[0].pct > 0 ? C[0] : null;
        const classes = sizeClasses(clayPhi).map(sc => {
            const a = Math.max(sc.coarse, pts[0].phi), b = sc.fine;
            let value;
            if (b > resolvedFinePhi + 0.05) value = null;
            else value = sc.fine <= pts[0].phi ? 0 : Math.max(0, classCum(b) - classCum(a));
            const assumed = !!(topClass && value > 0 && sc.coarse < topClass.finePhi - EPS && sc.fine > topClass.coarsePhi + EPS);
            return { ...sc, value, assumed };
        });
        const resolvedSum = classes.reduce((s, c) => s + (c.value || 0), 0);
        const unresolved = Math.max(0, 100 - resolvedSum);
        const unresolvedLabel = panHolds ? `Not resolved (finer than ${dist.finestMm} mm)` : null;

        const siltClasses = classes.filter(c => c.group === 'silt');
        const clayClass = classes.find(c => c.group === 'clay');
        const siltClayResolved = siltClasses.every(c => c.value !== null) && clayClass.value !== null;
        const silt = siltClayResolved ? siltClasses.reduce((s, c) => s + c.value, 0) : null;
        const clay = siltClayResolved ? clayClass.value : null;
        // silt actually caught on sieves finer than 63 µm (sieve data only)
        const siltSieved = isSieve ? Math.max(0, mud - (dist.hasPan ? C[panIdx].pct : 0)) : null;

        // --- Folk (1954) groups and the full sediment name
        const gsm = folkGSM(gravel, sand, mud);
        const ssc = siltClayResolved ? folkSSC(sand, silt, clay) : null;
        const fwSortText = describe.fwSorting(Sd);
        const name = sedimentName(gsm.name, classes, gravel, sand, mud, siltClayResolved ? { silt, clay } : null, fwSortText, unresolved);

        // --- modes: local maxima of weight % per unit φ
        // Open classes (top, pan) have assumed widths, so their density is not measured: they are left out of
        // mode detection (as in Blott & Pye 2001) and flagged if they would form a peak.
        const dens = C.map(c => c.pct / Math.max(c.finePhi - c.coarsePhi, EPS));
        const closed = C.map((c, i) => i !== topIdx && i !== panIdx);
        const maxD = Math.max(0, ...dens.filter((d, i) => closed[i]));
        const modes = [];
        dens.forEach((d, i) => {
            if (!closed[i]) return;
            let j = i - 1; while (j >= 0 && !closed[j]) j--;
            let k = i + 1; while (k < dens.length && !closed[k]) k++;
            const prev = j >= 0 ? dens[j] : -1, next = k < dens.length ? dens[k] : -1;
            if (d > 0 && d > prev && d >= next && d >= 0.03 * maxD) modes.push({ phi: midPhi[i], um: phiToUm(midPhi[i]), density: d, pct: C[i].pct, cls: i });
        });
        const openPeaks = [];
        const openPeak = (i, nb) => C[i].pct >= 1 && dens[i] > dens[nb] && dens[i] >= 0.03 * maxD;
        if (topIdx >= 0 && C.length > 1 && openPeak(topIdx, 1)) openPeaks.push(`material coarser than ${dist.coarsestMm} mm`);
        if (panIdx >= 0 && C.length > 1 && openPeak(panIdx, panIdx - 1)) openPeaks.push(`material in the pan`);
        modes.sort((x, y) => y.density - x.density);
        const modality = modes.length === 0 ? 'Mode not determined' : modes.length === 1 ? 'Unimodal' : modes.length === 2 ? 'Bimodal' : modes.length === 3 ? 'Trimodal' : 'Polymodal';
        const sampleType = `${modality}, ${titleCase(fwSortText)}`;

        // --- warnings about assumptions
        if (isSieve) {
            if (flags.top.length) warnings.unshift(`${flags.top.join(', ')} ${flags.top.length > 1 ? 'fall' : 'falls'} in the open top class (coarser than ${dist.coarsestMm} mm) and ${flags.top.length > 1 ? 'depend' : 'depends'} on the assumed top class width (Δφ = ${dist.topWidth.toFixed(2)}).`);
            if (flags.pan.length) warnings.unshift(`${flags.pan.join(', ')} ${flags.pan.length > 1 ? 'fall' : 'falls'} in the pan (finer than ${dist.finestMm} mm) and ${flags.pan.length > 1 ? 'depend' : 'depends'} on the assumed pan class width (Δφ = ${dist.panWidth.toFixed(2)}).`);
            if (dist.coarsestMm > 128) warnings.push(`The coarsest sieve is ${dist.coarsestMm} mm: check that sizes were entered in mm, not µm.`);
            if (C[0].pct > 5) warnings.push(`The coarsest sieve (${dist.coarsestMm} mm) holds ${C[0].pct.toFixed(1)}% with no measured upper limit: moment statistics depend on the assumed top class width.`);
        } else {
            if (dist.firstNonZero && dist.firstNonZero === C[0] && C[0].pct > 0.5) warnings.push(`${C[0].pct.toFixed(1)}% sits in the coarsest instrument bin: the distribution may extend beyond the measured range.`);
            const last = C[C.length - 1];
            if (last.pct > 0.5) warnings.push(`${last.pct.toFixed(1)}% sits in the finest instrument bin: the distribution may extend below the measured range.`);
            if (Math.abs(dist.rawSum - 100) > 0.5) warnings.push(`Input values sum to ${dist.rawSum.toFixed(2)}, not 100: they were normalised.`);
        }
        const domGravel = classes.filter(c => c.group === 'gravel' && c.value > EPS).sort((x, y) => y.value - x.value)[0];
        if (domGravel && domGravel.assumed && gravel > EPS && name.includes(domGravel.name.replace(' Gravel', ''))) {
            warnings.push(`The sediment name uses "${domGravel.name}", the class holding the open top-class material: it depends on the assumed top class width.`);
        }
        if (openPeaks.length) warnings.push(`A further mode may lie outside the measured sieve range (${openPeaks.join('; ')}); it is not counted in the sample type.`);
        if (modes.length > 1) warnings.push(`The sample is ${modality.toLowerCase()}: single-mode descriptions of sorting, skewness and kurtosis are of limited meaning.`);

        const panPct = panIdx >= 0 ? C[panIdx].pct : 0;
        return {
            engineVersion: VERSION, model: 'v2', type: dist.type, dist, clayPhi, meanScale,
            percentiles: { p1: P[1], p5: P[5], p10: P[10], p16: P[16], p25: P[25], p50: P[50], p75: P[75], p84: P[84], p90: P[90], p95: P[95], p99: P[99] },
            D, indices,
            fw: { log: fwLog, geo: fwGeo, D50mm: phiToUm(P[50]) / 1000 },
            mom: { log: momLog, geo: momGeo, arith: momArith },
            descriptions: {
                mean: meanScale === 'Wentworth' ? describe.meanWentworth(Mz) : describe.meanBP2001(Mz),
                fwSorting: fwSortText, fwSkewness: describe.fwSkewness(Sk), fwKurtosis: describe.fwKurtosis(Kg),
                momMean: meanScale === 'Wentworth' ? describe.meanWentworth(momLog.mean) : describe.meanBP2001(momLog.mean),
                momSorting: describe.momSorting(momLog.sd), momSkewness: describe.momSkewness(momLog.skew), momKurtosis: describe.momKurtosis(momLog.kurt)
            },
            gravel, sand, mud, silt, clay, siltSieved, panPct, siltClayResolved,
            classes, unresolved, unresolvedLabel,
            folk: gsm, ssc, sedimentName: name,
            modes, modality, sampleType,
            assumed: flags, warnings,
            panWarning: panPct > 5
        };
    }

    // Full sediment name (Blott & Pye 2001 conventions)
    function sedimentName(group, classes, gravel, sand, mud, siltClay, sortingText, unresolvedAmount = 0) {
        const dominant = (grp, order) => {
            const cs = classes.filter(c => c.group === grp && c.key !== 'cobble');
            const known = cs.filter(c => c.value !== null);
            // ties go to the coarser class
            let best = null;
            known.forEach(c => { if (best === null || c.value > best.value + EPS) best = c; });
            if (!best || !(best.value > EPS)) return null;
            // unresolved classes could only change the answer if they could hold more than the leader
            if (known.length < cs.length && unresolvedAmount >= best.value) return null;
            return best.name;
        };
        const gName = dominant('gravel') || 'Gravel';
        const gDes = gName.replace('Gravel', 'Gravelly');
        const sName = dominant('sand') || 'Sand';
        const sDes = sName.replace('Sand', 'Sandy');
        let mName = 'Mud', mDes = 'Muddy';
        if (siltClay) {
            const { silt, clay } = siltClay;
            const r = clay <= EPS ? (silt > EPS ? 10 : 0) : silt / clay;
            if (silt > EPS || clay > EPS) {
                if (r >= 2) { mName = dominant('silt') || 'Silt'; mDes = mName.replace('Silt', 'Silty'); }
                else if (r <= 0.5) { mName = 'Clay'; mDes = 'Clayey'; }
            }
        }
        const sortT = titleCase(sortingText);
        switch (group) {
            case 'Gravel': return gName;
            case 'Sandy Gravel': return 'Sandy ' + gName;
            case 'Muddy Sandy Gravel': return `${mDes} Sandy ${gName}`;
            case 'Muddy Gravel': return `${mDes} ${gName}`;
            case 'Gravelly Sand': return `${gDes} ${sName}`;
            case 'Gravelly Muddy Sand': return `${gDes} ${mDes} ${sName}`;
            case 'Gravelly Mud': return `${gDes} ${mName}`;
            case 'Slightly Gravelly Sand': return `Slightly ${gDes} ${sName}`;
            case 'Slightly Gravelly Muddy Sand': return `Slightly ${gDes} ${mDes} ${sName}`;
            case 'Slightly Gravelly Sandy Mud': return `Slightly ${gDes} ${sDes} ${mName}`;
            case 'Slightly Gravelly Mud': return `Slightly ${gDes} ${mName}`;
            case 'Sand': return `${sortT} ${sName}`;
            case 'Muddy Sand': return `${mDes} ${sName}`;
            case 'Sandy Mud': return `${sDes} ${mName}`;
            case 'Mud': return mName;
            default: return group;
        }
    }

    // ------------------------------------------------------------------ methods text
    function methodsText(res, opts = {}) {
        const parts = [];
        if (res.type === 'sieve') {
            const d = res.dist;
            parts.push(`Grain-size statistics were calculated with GSAT (Pandey et al., 2026). Weights retained on ${d.sieves.length} sieves (${d.coarsestMm}–${d.finestMm} mm)${d.hasPan ? ' and the pan' : ''} were converted to weight percentages.`);
            parts.push(`Each sieve fraction was treated as a class between adjacent sieve apertures; the material retained on the coarsest sieve was assigned an open class ${d.topWidth.toFixed(2)} φ wide${d.hasPan ? `, and the pan a class ${d.panWidth.toFixed(2)} φ wide below the finest sieve` : ''}. The cumulative curve was interpolated linearly in φ within classes.`);
        } else {
            parts.push(`Grain-size statistics were calculated with GSAT (Pandey et al., 2026) from ${res.dist.classes.length} instrument size bins (${(res.dist.classes[res.dist.classes.length - 1].lowerUm).toPrecision(3)}–${(res.dist.classes[0].upperUm).toPrecision(4)} µm); the cumulative curve was interpolated linearly in φ within bins.`);
        }
        parts.push('Graphic measures follow Folk and Ward (1957); method-of-moments statistics (logarithmic, geometric and arithmetic) follow Krumbein and Pettijohn (1938) as implemented by Blott and Pye (2001), using class mid-points.');
        parts.push(`Size classes follow the Blott and Pye (2001) modification of the Udden–Wentworth scale (clay < ${res.clayPhi === 8 ? '3.9' : '2'} µm), and textural groups follow Folk (1954).`);
        if (res.type === 'sieve' && res.dist.hasPan) parts.push('Silt and clay were not separated within the pan fraction.');
        return parts.join(' ');
    }

    return {
        VERSION, phiToUm, umToPhi, mmToPhi,
        sizeClasses, describe, folkGSM, folkSSC, FOLK_GSM_CODES,
        fromSieve, fromBins, edgesFromSizes, cumPoints, percentile, cumAt, analyse, sedimentName, methodsText
    };
});
