/*! GSAT shared result rendering and CSV export (sieve and laser pages). */
(function (root) {
    'use strict';
    const E = root.GSATEngine;
    const fmt = (v, d = 2) => Number.isFinite(v) ? v.toFixed(d) : 'n/a';
    const fmtSig = (v, s = 4) => Number.isFinite(v) ? (+v.toPrecision(s)).toString() : 'n/a';
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;

    function shownStats(res) {
        return { fwLog: res.fw.log, momLog: res.mom.log, fwGeo: res.fw.geo, momGeo: res.mom.geo, momArith: res.mom.arith, D50um: res.D.D50 };
    }

    function descriptionsFor(st, res) {
        const d = E.describe;
        const meanFn = res.meanScale === 'Wentworth' ? d.meanWentworth : d.meanBP2001;
        return {
            fwMean: meanFn(st.fwLog.mean), fwSorting: d.fwSorting(st.fwLog.sd), fwSkew: d.fwSkewness(st.fwLog.skew), fwKurt: d.fwKurtosis(st.fwLog.kurt),
            momMean: meanFn(st.momLog.mean), momSorting: d.momSorting(st.momLog.sd), momSkew: d.momSkewness(st.momLog.skew), momKurt: d.momKurtosis(st.momLog.kurt)
        };
    }

    function statsHTML(res) {
        const st = shownStats(res);
        const ds = descriptionsFor(st, res);
        const row = (label, log, logD, geo, ar) => `<tr class="border-b border-gray-100"><td class="py-1 pr-2 font-bold text-gray-700">${label}</td><td class="py-1 px-2 text-right">${log}</td><td class="py-1 px-2 text-gray-600">${logD}</td><td class="py-1 px-2 text-right">${geo}</td>${ar !== undefined ? `<td class="py-1 px-2 text-right">${ar}</td>` : ''}</tr>`;
        const head = (cols) => `<thead><tr class="text-xs uppercase text-gray-500">${cols.map(c => `<th class="py-1 px-2 text-left">${c}</th>`).join('')}</tr></thead>`;

        const fwTable = `<table class="w-full text-sm">${head(['', 'Logarithmic (φ)', 'Description', 'Geometric'])}<tbody>
            ${row('Mean', fmt(st.fwLog.mean), ds.fwMean, fmt(st.fwGeo.mean, 1) + ' µm')}
            ${row('Sorting', fmt(st.fwLog.sd), ds.fwSorting, fmt(st.fwGeo.sd, 3))}
            ${row('Skewness', fmt(st.fwLog.skew), ds.fwSkew, fmt(st.fwGeo.skew))}
            ${row('Kurtosis', fmt(st.fwLog.kurt), ds.fwKurt, fmt(st.fwGeo.kurt))}
        </tbody></table>`;
        const ma = st.momArith;
        const momTable = `<table class="w-full text-sm">${head(['', 'Logarithmic (φ)', 'Description', 'Geometric', 'Arithmetic'])}<tbody>
            ${row('Mean', fmt(st.momLog.mean), ds.momMean, fmt(st.momGeo.mean, 1) + ' µm', ma ? fmt(ma.mean, 1) + ' µm' : '—')}
            ${row('Sorting', fmt(st.momLog.sd), ds.momSorting, fmt(st.momGeo.sd, 3), ma ? fmt(ma.sd, 1) + ' µm' : '—')}
            ${row('Skewness', fmt(st.momLog.skew), ds.momSkew, fmt(st.momGeo.skew), ma ? fmt(ma.skew) : '—')}
            ${row('Kurtosis', fmt(st.momLog.kurt), ds.momKurt, fmt(st.momGeo.kurt), ma ? fmt(ma.kurt) : '—')}
        </tbody></table>`;

        const D = res.D, I = res.indices;
        const modes = res.modes.slice(0, 3).map((m, i) => `Mode ${i + 1}: ${fmtSig(m.um)} µm (${fmt(m.phi)} φ)`).join('<br>') || 'not determined';
        const dTable = `<table class="w-full text-sm"><tbody>
            <tr><td class="py-0.5 font-bold text-gray-700">D10 / D50 / D90</td><td class="text-right">${fmtSig(D.D10)} / ${fmtSig(st.D50um)} / ${fmtSig(D.D90)} µm</td></tr>
            <tr><td class="py-0.5 font-bold text-gray-700">D90 / D10</td><td class="text-right">${fmt(I['D90/D10'])}</td></tr>
            <tr><td class="py-0.5 font-bold text-gray-700">D90 − D10</td><td class="text-right">${fmtSig(I['D90-D10'])} µm</td></tr>
            <tr><td class="py-0.5 font-bold text-gray-700">D75 / D25</td><td class="text-right">${fmt(I['D75/D25'])}</td></tr>
            <tr><td class="py-0.5 font-bold text-gray-700">D75 − D25</td><td class="text-right">${fmtSig(I['D75-D25'])} µm</td></tr>
            <tr><td class="py-0.5 font-bold text-gray-700 align-top">Modes</td><td class="text-right">${modes}</td></tr>
        </tbody></table>`;

        return `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="p-4 bg-gray-50 rounded border border-gray-200"><h4 class="font-bold text-base mb-2 border-b pb-1">Folk & Ward (1957) graphic measures</h4>${fwTable}</div>
            <div class="p-4 bg-gray-50 rounded border border-gray-200"><h4 class="font-bold text-base mb-2 border-b pb-1">Percentile sizes, indices and modes</h4>${dTable}</div>
            <div class="p-4 bg-gray-50 rounded border border-gray-200 md:col-span-2"><h4 class="font-bold text-base mb-2 border-b pb-1">Method of moments</h4>${momTable}
            <p class="text-xs text-gray-500 mt-1">Moment descriptions: Blott & Pye (2001). Kurtosis is not reduced by 3 (normal = 3). Geometric values are exact transforms of the logarithmic ones; geometric sorting, skewness and kurtosis have no units.</p></div>
        </div>`;
    }

    function classTableHTML(res) {
        const rows = res.classes.filter(c => c.key !== 'cobble' || (c.value || 0) > 0).map(c => {
            // nominal class limits (63, 31, 16, 8, 4, 2 µm; mm above 1 mm)
            const nominal = (phi) => { const um = E.phiToUm(phi); return um >= 1000 ? `${+(um / 1000).toPrecision(3)} mm` : `${Math.round(um)} µm`; };
            const sizeRange = c.key === 'clay' ? `< ${nominal(c.coarse)}` : c.key === 'cobble' ? '> 64 mm' : `${nominal(c.fine)} – ${nominal(c.coarse)}`;
            const val = c.value === null ? '<span class="text-gray-400">not resolved</span>' : `${fmt(c.value)}${c.assumed ? ' *' : ''}`;
            return `<tr class="border-b border-gray-100"><td class="py-0.5 pr-2 font-bold">${c.name}</td><td class="px-2 text-gray-500">${sizeRange}</td><td class="px-2 text-right">${val}</td></tr>`;
        }).join('');
        const unres = res.unresolved > 0.005 && res.unresolvedLabel ? `<tr class="bg-amber-50"><td class="py-0.5 pr-2 font-bold" colspan="2">${res.unresolvedLabel}</td><td class="px-2 text-right">${fmt(res.unresolved)}</td></tr>` : '';
        const anyAssumed = res.classes.some(c => c.assumed);
        return `<table class="w-full text-sm"><thead><tr class="text-xs uppercase text-gray-500"><th class="text-left">Class (Blott & Pye 2001)</th><th class="text-left px-2">Size</th><th class="text-right px-2">%</th></tr></thead><tbody>${rows}${unres}</tbody></table>
            ${anyAssumed ? '<p class="text-xs text-gray-500 mt-1">* includes material in the open top class, split using the assumed top class width.</p>' : ''}`;
    }

    // Master CSV for a batch
    function csv(results) {
        const R = results;
        const line = (label, f) => [csvCell(label), ...R.map(r => { try { const v = f(r); return csvCell(v === null || v === undefined ? '' : v); } catch (e) { return csvCell(''); } })].join(',') + '\n';
        const st = R.map(shownStats);
        const S = (i) => st[i];
        let out = line('Metric', r => r.sampleName);
        out += line('Folk (1954) group', r => r.folk.name);
        out += line('Folk code', r => r.folk.code);
        out += line('Sediment name', r => r.sedimentName);
        out += line('Sample type', r => r.sampleType);
        out += line('Folk SSC group', r => r.ssc ? `${r.ssc.name} (${r.ssc.code})` : 'n/a');
        out += line('Gravel %', r => fmt(r.gravel, 3));
        out += line('Sand %', r => fmt(r.sand, 3));
        out += line('Mud %', r => fmt(r.mud, 3));
        out += line('Silt %', r => r.silt === null ? 'not resolved' : fmt(r.silt, 3));
        out += line('Clay %', r => r.clay === null ? 'not resolved' : fmt(r.clay, 3));
        out += '\nFolk & Ward (1957)\n';
        const idx = (r) => R.indexOf(r);
        out += line('Mean (phi)', r => fmt(S(idx(r)).fwLog.mean, 4));
        out += line('Mean description', r => descriptionsFor(S(idx(r)), r).fwMean);
        out += line('Sorting (phi)', r => fmt(S(idx(r)).fwLog.sd, 4));
        out += line('Sorting description', r => descriptionsFor(S(idx(r)), r).fwSorting);
        out += line('Skewness (phi)', r => fmt(S(idx(r)).fwLog.skew, 4));
        out += line('Skewness description', r => descriptionsFor(S(idx(r)), r).fwSkew);
        out += line('Kurtosis', r => fmt(S(idx(r)).fwLog.kurt, 4));
        out += line('Kurtosis description', r => descriptionsFor(S(idx(r)), r).fwKurt);
        out += line('Geometric mean (um)', r => fmt(S(idx(r)).fwGeo.mean, 2));
        out += line('Geometric sorting', r => fmt(S(idx(r)).fwGeo.sd, 4));
        out += line('Geometric skewness', r => fmt(S(idx(r)).fwGeo.skew, 4));
        out += '\nMethod of moments\n';
        out += line('Log mean (phi)', r => fmt(S(idx(r)).momLog.mean, 4));
        out += line('Log sorting (phi)', r => fmt(S(idx(r)).momLog.sd, 4));
        out += line('Log skewness', r => fmt(S(idx(r)).momLog.skew, 4));
        out += line('Log kurtosis', r => fmt(S(idx(r)).momLog.kurt, 4));
        out += line('Log sorting description', r => descriptionsFor(S(idx(r)), r).momSorting);
        out += line('Log skewness description', r => descriptionsFor(S(idx(r)), r).momSkew);
        out += line('Log kurtosis description', r => descriptionsFor(S(idx(r)), r).momKurt);
        out += line('Geometric mean (um)', r => fmt(S(idx(r)).momGeo.mean, 2));
        out += line('Geometric sorting', r => fmt(S(idx(r)).momGeo.sd, 4));
        out += line('Geometric skewness', r => fmt(S(idx(r)).momGeo.skew, 4));
        out += line('Geometric kurtosis', r => fmt(S(idx(r)).momGeo.kurt, 4));
        out += line('Arithmetic mean (um)', r => S(idx(r)).momArith ? fmt(S(idx(r)).momArith.mean, 2) : 'n/a');
        out += line('Arithmetic sorting (um)', r => S(idx(r)).momArith ? fmt(S(idx(r)).momArith.sd, 2) : 'n/a');
        out += line('Arithmetic skewness', r => S(idx(r)).momArith ? fmt(S(idx(r)).momArith.skew, 4) : 'n/a');
        out += line('Arithmetic kurtosis', r => S(idx(r)).momArith ? fmt(S(idx(r)).momArith.kurt, 4) : 'n/a');
        out += '\nPercentiles and indices\n';
        ['D10', 'D16', 'D25', 'D50', 'D75', 'D84', 'D90'].forEach(k => { out += line(`${k} (um)`, r => fmtSig(r.D[k], 5)); });
        ['D90/D10', 'D90-D10', 'D75/D25', 'D75-D25'].forEach(k => { out += line(k, r => fmtSig(r.indices[k], 5)); });
        out += line('Mode 1 (um)', r => r.modes[0] ? fmtSig(r.modes[0].um, 5) : '');
        out += line('Mode 2 (um)', r => r.modes[1] ? fmtSig(r.modes[1].um, 5) : '');
        out += line('Mode 3 (um)', r => r.modes[2] ? fmtSig(r.modes[2].um, 5) : '');
        out += '\nSize classes (%; Blott & Pye 2001)\n';
        R[0].classes.forEach((c, j) => { out += line(c.name, r => r.classes[j].value === null ? 'not resolved' : fmt(r.classes[j].value, 3)); });
        out += line('Not resolved (pan)', r => fmt(r.unresolved, 3));
        out += '\nAssumptions and warnings\n';
        out += line('Percentiles in top class', r => r.assumed.top.join(' ') || 'none');
        out += line('Percentiles in pan', r => r.assumed.pan.join(' ') || 'none');
        out += line('Warnings', r => r.warnings.join(' | ') || 'none');
        out += line('Methods text', r => E.methodsText(r));
        return out;
    }

    function download(filename, text, type = 'text/csv') {
        const blob = new Blob([text], { type });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    root.GSATReport = { fmt, fmtSig, esc, csvCell, shownStats, descriptionsFor, statsHTML, classTableHTML, csv, download };
})(typeof self !== 'undefined' ? self : this);
