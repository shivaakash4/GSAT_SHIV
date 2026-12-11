/*! GSAT plot style: grid lines, colour palettes, size-class shading and D10/D50/D90 guide lines (shared by both pages). */
(function (root) {
    'use strict';
    const KEY = 'gsatPlotStyle';
    // sample lines and points always use this multicolour set
    const SAMPLE_COLORS = ['#1e293b', '#2563eb', '#16a34a', '#dc2626', '#9333ea', '#ea580c', '#0d9488', '#ca8a04', '#db2777', '#4f46e5', '#0891b2', '#65a30d', '#be123c', '#7c3aed'];
    // palettes for the composition charts (pie and gravel–sand–mud bars)
    const PALETTES = {
        classic: { name: 'GSAT classic', gravel: '#6699CC', sand: '#BDB76B', silt: '#E69F00', mud: '#8B6F47' },
        earth: { name: 'Earth tones', gravel: '#7B8794', sand: '#E9C46A', silt: '#C9A27E', mud: '#8D6E63' },
        okabe: { name: 'Colour-blind safe (Okabe–Ito)', gravel: '#0072B2', sand: '#E69F00', silt: '#009E73', mud: '#D55E00' },
        pastel: { name: 'Pastel', gravel: '#A8C5DA', sand: '#F6E3A1', silt: '#F4B183', mud: '#C9B6A6' },
        grey: { name: 'Greyscale', gravel: '#3F3F3F', sand: '#D9D9D9', silt: '#A6A6A6', mud: '#7F7F7F' }
    };
    const state = Object.assign({ grid: true, palette: 'classic', shading: true, dLines: true }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
    if (!PALETTES[state.palette]) state.palette = 'classic';
    const listeners = [];

    function color(i) { return SAMPLE_COLORS[i % SAMPLE_COLORS.length]; }
    // colour for a composition part: 'gravel' | 'sand' | 'silt' | 'mud'
    function compColor(part) { return (PALETTES[state.palette] || PALETTES.classic)[part]; }

    // when a palette runs out of colours, later samples get dashed / dotted lines so no two look alike
    function dash(i) {
        const cycle = Math.floor(i / SAMPLE_COLORS.length);
        return [[], [7, 4], [2, 3], [10, 3, 2, 3]][cycle % 4];
    }
    // log-axis tick labels only at 1, 2, 5 × 10^n
    function tick125(v, chartWidth) {
        if (!(v > 0)) return '';
        const m = v / Math.pow(10, Math.floor(Math.log10(v) + 1e-9));
        const keep = chartWidth && chartWidth < 760 ? [1, 5] : [1, 2, 5];   // fewer labels on narrow charts
        return keep.some(k => Math.abs(m - k) < 1e-6) ? +v.toPrecision(6) : '';
    }
    // title naming the sample on single-sample charts (shown on screen and in downloads)
    const sampleTitle = (name) => ({ display: true, text: name, font: { size: 14, weight: 'bold' }, padding: { top: 4, bottom: 10 } });
    // true while a hi-res export is being drawn: no sample is emphasised in exported figures
    let exporting = false;
    const isActive = (i, current) => !exporting && i === current;

    // Shaded size-class bands behind log-size charts. Options per chart:
    // plugins.sizeBands = { unit: 'um' | 'mm', clayUm: 2 | 3.9 }
    const BAND_COLORS = { clay: 'rgba(148,163,184,0.28)', silt: 'rgba(203,213,225,0.30)', sand: 'rgba(253,230,138,0.30)', gravel: 'rgba(186,230,253,0.35)' };
    const sizeBandsPlugin = {
        id: 'sizeBands',
        beforeDatasetsDraw(chart, args, opts) {
            if (!state.shading || !opts || !opts.unit) return;
            const x = chart.scales.x, area = chart.chartArea;
            if (!x || x.type !== 'logarithmic') return;
            const k = opts.unit === 'mm' ? 0.001 : 1;
            const clay = (opts.clayUm || 2) * k;
            const bands = [['CLAY', 'clay', 0, clay], ['SILT', 'silt', clay, 63 * k], ['SAND', 'sand', 63 * k, 2000 * k], ['GRAVEL', 'gravel', 2000 * k, Infinity]];
            const ctx = chart.ctx;
            ctx.save();
            bands.forEach(([label, key, lo, hi]) => {
                const x1 = Math.max(area.left, lo > 0 ? x.getPixelForValue(lo) : area.left);
                const x2 = Math.min(area.right, Number.isFinite(hi) ? x.getPixelForValue(hi) : area.right);
                if (!(x2 > x1 + 1)) return;
                ctx.fillStyle = BAND_COLORS[key];
                ctx.fillRect(x1, area.top, x2 - x1, area.bottom - area.top);
                if (x2 - x1 > 34) {
                    ctx.fillStyle = '#334155'; ctx.font = `700 11px Inter, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
                    ctx.fillText(label, (x1 + x2) / 2, area.top + 6);
                }
                if (lo > 0 && x1 > area.left + 1) {
                    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.moveTo(x1, area.top); ctx.lineTo(x1, area.bottom); ctx.stroke();
                }
            });
            ctx.restore();
        }
    };

    // dashed horizontal guide datasets at 10 / 50 / 90 % (shown in the legend as Dx(10) etc.)
    function dLineDatasets(xMin, xMax) {
        if (!state.dLines) return [];
        return [[10, [3, 3]], [50, [6, 3]], [90, [10, 4]]].map(([y, dash]) => ({
            label: `Dx(${y})`, data: [{ x: xMin, y }, { x: xMax, y }], borderColor: '#111827', borderWidth: 1.2, borderDash: dash,
            pointRadius: 0, fill: false, tension: 0, datalabels: { display: false }, order: 99
        }));
    }

    // apply grid on/off to every axis of a Chart.js config
    function apply(cfg) {
        const scales = (cfg.options = cfg.options || {}).scales = cfg.options.scales || {};
        Object.values(scales).forEach(s => { s.grid = Object.assign({}, s.grid, { display: state.grid, drawOnChartArea: state.grid }); });
        return cfg;
    }

    function set(patch) {
        Object.assign(state, patch);
        try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { }
        listeners.forEach(fn => fn(state));
    }
    function onChange(fn) { listeners.push(fn); }

    // builds the panel controls into an element
    function mountPanel(el, opts = {}) {
        el.innerHTML = `
            <div class="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-bold text-gray-700">
                <span class="uppercase text-xs tracking-wider text-gray-500">Plot style</span>
                <label class="flex items-center gap-2"><input type="checkbox" data-k="grid" class="w-4 h-4"> Grid lines</label>
                <label class="flex items-center gap-2"><input type="checkbox" data-k="shading" class="w-4 h-4"> Clay / silt / sand / gravel shading</label>
                <label class="flex items-center gap-2"><input type="checkbox" data-k="dLines" class="w-4 h-4"> D10 / D50 / D90 lines</label>
                ${opts.composition === false ? '' : `<label class="flex items-center gap-2">Pie / bar colours
                    <select data-k="palette" class="border border-gray-300 rounded p-1 bg-white">${Object.entries(PALETTES).map(([k, p]) => `<option value="${k}">${p.name}</option>`).join('')}</select></label>`}
            </div>`;
        el.querySelectorAll('[data-k]').forEach(inp => {
            const k = inp.dataset.k;
            if (inp.type === 'checkbox') { inp.checked = !!state[k]; inp.addEventListener('change', () => set({ [k]: inp.checked })); }
            else { inp.value = state[k]; inp.addEventListener('change', () => set({ [k]: inp.value })); }
        });
    }

    if (root.Chart) root.Chart.register(sizeBandsPlugin);
    root.GSATPlotStyle = { state, color, compColor, dash, tick125, sampleTitle, isActive, setExporting: (v) => { exporting = v; }, apply, dLineDatasets, set, onChange, mountPanel, PALETTES };
})(typeof self !== 'undefined' ? self : this);
