/*! GSAT ternary diagrams: Folk (1954) gravel–sand–mud and sand–silt–clay, drawn on a canvas. */
(function (root) {
    'use strict';
    const SQ3 = Math.sqrt(3) / 2;
    const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';

    const SCHEMES = {
        GSM: {
            title: 'Folk (1954) gravel–sand–mud',
            apex: 'Gravel', left: 'Mud', right: 'Sand',
            levels: [80, 30, 5],
            ratios: [{ f: 0.9, to: 80, label: '9:1' }, { f: 0.5, to: 80, label: '1:1' }, { f: 0.1, to: 5, label: '1:9' }],
            ratioCaption: 'Sand : Mud ratio',
            // Folk (1954) convention: gravel axis not to scale, low-gravel bands stretched
            // [gravel %, drawn height fraction]; 'trace' is any gravel > 0
            vmap: [[0, 0.07], [5, 0.18], [30, 0.44], [80, 0.80], [100, 1]],   // gravel = 0 plots on the base line
            trace: 0,
            fields: [['G', 90, 0.5, 13], ['mG', 55, 0.25, 12], ['msG', 55, 0.7, 12], ['sG', 55, 0.95, 11, 'out'],
                     ['gM', 17, 0.25, 12], ['gmS', 17, 0.7, 12], ['gS', 17, 0.95, 11, 'out'],
                     ['(g)M', 1.2, 0.05, 10], ['(g)sM', 1.2, 0.3, 10], ['(g)mS', 1.2, 0.7, 10], ['(g)S', 1.2, 0.95, 10],
                     ['M', -1, 0.05, 10], ['sM', -1, 0.3, 10], ['mS', -1, 0.7, 10], ['S', -1, 0.95, 10]],
            baseFields: [],
            note: 'Gravel axis not to scale: low-gravel bands enlarged. Points on the base line contain no gravel.'
        },
        SSC: {
            title: 'Folk (1954) sand–silt–clay',
            apex: 'Sand', left: 'Clay', right: 'Silt',
            levels: [90, 50, 10],
            ratios: [{ f: 2 / 3, to: 90, label: '2:1' }, { f: 1 / 3, to: 90, label: '1:2' }],
            ratioCaption: 'Silt : Clay ratio',
            fields: [['S', 95.5, 0.5, 11], ['zS', 70, 0.84, 12], ['mS', 70, 0.5, 12], ['cS', 70, 0.16, 12],
                     ['sZ', 30, 0.84, 12], ['sM', 30, 0.5, 12], ['sC', 30, 0.16, 12],
                     ['Z', 4, 0.84, 11], ['M', 4, 0.5, 11], ['C', 4, 0.16, 11]],
            baseFields: [],
            note: 'Sand, silt and clay normalised to 100% (gravel excluded).'
        }
    };

    // apex % -> drawn height fraction (piecewise linear; identity when no vmap)
    function vfrac(S, pct) {
        if (!S.vmap) return pct / 100;
        const m = S.vmap;
        if (pct <= 0) return 0;
        for (let i = 1; i < m.length; i++) {
            if (pct <= m[i][0]) {
                const [x0, y0] = m[i - 1], [x1, y1] = m[i];
                // the trace band is a single band: any gravel > 0 and < 0.01 % plots just above the base
                return y0 + (pct - x0) * (y1 - y0) / (x1 - x0);
            }
        }
        return 1;
    }

    function layout(width, nPoints) {
        const side = 70;
        const B = width - 2 * side;
        const h = B * SQ3;
        const top = 64;
        const cols = Math.max(1, Math.floor((width - 40) / 150));
        const rows = Math.ceil(nPoints / cols);
        const baseBlock = 64;               // ratio labels, base codes, caption
        const noteBlock = 22;
        const legendBlock = rows ? rows * 18 + 14 : 0;
        return { side, B, h, top, cols, rows, height: Math.round(top + h + baseBlock + noteBlock + legendBlock + 8) };
    }

    // points: [{label, apex, left, right, color, active}]
    function draw(canvas, type, points, opts = {}) {
        const S = SCHEMES[type];
        const pts = (points || []).filter(p => p && [p.apex, p.left, p.right].every(Number.isFinite) && p.apex + p.left + p.right > 0);
        const W = opts.width || 520;
        const L = layout(W, pts.length);
        const H = L.height;
        const scale = opts.scale || (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
        canvas.width = Math.round(W * scale);
        canvas.height = Math.round(H * scale);
        if (!opts.offscreen) { canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; canvas.style.maxWidth = '100%'; canvas.style.height = 'auto'; }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, W, H);

        const x0 = L.side, yBase = L.top + L.h;
        const P = (a, r) => ({ x: x0 + L.B * (r + a / 2), y: yBase - L.h * a });   // a = apex fraction, r = right fraction
        const font = (w, s) => `${w} ${s}px ${FONT}`;
        const text = (s, x, y, align, f, color) => { ctx.font = f; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y); };

        // title
        text(S.title, W / 2, 18, 'center', font(700, 14), '#0f172a');

        // triangle fill
        const A = P(1, 0), Lp = P(0, 0), Rp = P(0, 1);
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(Lp.x, Lp.y); ctx.lineTo(Rp.x, Rp.y); ctx.closePath();
        ctx.fillStyle = '#f8fafc'; ctx.fill();

        // field boundaries
        ctx.lineWidth = 1; ctx.strokeStyle = '#94a3b8';
        S.levels.forEach(v => {
            const a = vfrac(S, v), p1 = P(a, 0), p2 = P(a, 1 - a);
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
            text(`${v}%`, p1.x - 8, p1.y, 'right', font(600, 11), '#475569');
        });
        S.ratios.forEach(R => {
            const top = vfrac(S, R.to), p1 = P(0, R.f), p2 = P(top, R.f * (1 - top));
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(p1.x, yBase); ctx.lineTo(p1.x, yBase + 5); ctx.strokeStyle = '#0f172a'; ctx.stroke(); ctx.strokeStyle = '#94a3b8';
            text(R.label, p1.x, yBase + 14, 'center', font(600, 11), '#475569');
        });
        if (S.trace !== undefined) {
            ctx.setLineDash([4, 3]);
            const a = S.vmap ? S.vmap[0][1] : S.trace / 100, p1 = P(a, 0), p2 = P(a, 1 - a);
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
            ctx.setLineDash([]);
        }

        // outline
        ctx.lineWidth = 1.8; ctx.strokeStyle = '#0f172a';
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(Lp.x, Lp.y); ctx.lineTo(Rp.x, Rp.y); ctx.closePath(); ctx.stroke();

        // field codes
        S.fields.forEach(([code, a, f, size, place]) => {
            const h = a < 0 ? (S.vmap ? S.vmap[0][1] / 2 : 0) : vfrac(S, a); const p = P(h, f * (1 - h));
            if (place === 'out') {   // field too narrow: label outside the right edge with a leader line
                const e = P(h, 1 - h);
                ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(e.x + 14, p.y); ctx.lineWidth = 0.8; ctx.strokeStyle = '#94a3b8'; ctx.stroke();
                text(code, e.x + 17, p.y, 'left', font(700, size), '#64748b');
            } else text(code, p.x, p.y, 'center', font(700, size), '#64748b');
        });
        S.baseFields.forEach(([code, f]) => { const p = P(0, f); text(code, p.x, yBase + 31, 'center', font(700, 11), '#64748b'); });

        // vertex labels, kept clear of the field labels
        text(S.apex, A.x, A.y - 16, 'center', font(700, 14), '#0f172a');
        text(S.left, Lp.x, yBase + (S.baseFields.length ? 50 : 32), 'center', font(700, 14), '#0f172a');
        text(S.right, Rp.x, yBase + (S.baseFields.length ? 50 : 32), 'center', font(700, 14), '#0f172a');
        text(S.ratioCaption, W / 2, yBase + (S.baseFields.length ? 50 : 32), 'center', font(600, 11), '#475569');
        if (S.note) text(S.note, W / 2, yBase + 70, 'center', font(500, 10), '#64748b');

        // points: inactive first so the selected sample is on top
        const order = pts.map((p, i) => i).sort((i, j) => (pts[i].active === true) - (pts[j].active === true));
        order.forEach(i => {
            const p = pts[i], t = p.apex + p.left + p.right;
            // height from the (possibly stretched) apex axis; position along it keeps the exact right:left ratio
            const h = vfrac(S, 100 * p.apex / t);
            const lr = p.left + p.right;
            const q = P(h, (lr > 0 ? p.right / lr : 0.5) * (1 - h));
            ctx.beginPath(); ctx.arc(q.x, q.y, p.active ? 6.5 : 5, 0, 2 * Math.PI);
            ctx.fillStyle = p.color || '#2563eb'; ctx.fill();
            ctx.lineWidth = p.active ? 2.5 : 1.2; ctx.strokeStyle = p.active ? '#ef4444' : '#ffffff'; ctx.stroke();
        });

        // legend
        if (pts.length) {
            const legendTop = yBase + (S.note ? 92 : 56);
            const colW = (W - 40) / L.cols;
            pts.forEach((p, i) => {
                const c = i % L.cols, r = Math.floor(i / L.cols);
                const x = 20 + c * colW, y = legendTop + r * 18;
                ctx.beginPath(); ctx.arc(x + 6, y, 5, 0, 2 * Math.PI);
                ctx.fillStyle = p.color || '#2563eb'; ctx.fill();
                ctx.lineWidth = p.active ? 2.5 : 1; ctx.strokeStyle = p.active ? '#ef4444' : '#ffffff'; ctx.stroke();
                let label = String(p.label);
                ctx.font = font(p.active ? 700 : 500, 11);
                while (ctx.measureText(label).width > colW - 22 && label.length > 3) label = label.slice(0, -2) + '…';
                text(label, x + 16, y, 'left', font(p.active ? 700 : 500, 11), '#0f172a');
            });
        }
        return canvas;
    }

    function exportPNG(type, points, opts = {}) {
        const c = document.createElement('canvas');
        draw(c, type, points, { ...opts, scale: opts.scale || 4, width: opts.width || 640, offscreen: true });
        return c.toDataURL('image/png');
    }

    root.GSATTernary = { draw, exportPNG, SCHEMES, layout, vfrac };
})(typeof self !== 'undefined' ? self : this);
