/* ============================================================
   Charts — 의존성 없는 SVG 차트
   ============================================================ */
(function () {
  'use strict';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function smooth(pts) {
    if (!pts.length) return '';
    if (pts.length === 1) return 'M' + pts[0].x + ',' + pts[0].y;
    let d = 'M' + pts[0].x + ',' + pts[0].y;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      d += ' C' + c1x.toFixed(2) + ',' + c1y.toFixed(2) + ' ' + c2x.toFixed(2) + ',' + c2y.toFixed(2) + ' ' + p2.x.toFixed(2) + ',' + p2.y.toFixed(2);
    }
    return d;
  }

  /* 주별 출석률 추이 */
  function trend(opts) {
    const points = opts.points || [];
    const target = opts.target;
    const color = opts.color || '#0891B2';
    const fillColor = opts.fill || color;
    const W = opts.width || 920;
    const H = opts.height || 218;
    const pad = { l: 42, r: 20, t: 24, b: 30 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;

    if (!points.length) {
      return '<div class="upload__empty" style="padding:40px 0">표시할 주차 데이터가 없습니다.</div>';
    }

    const vals = points.map(function (p) { return p.value; });
    if (typeof target === 'number') vals.push(target);
    let lo = Math.min.apply(null, vals);
    let hi = Math.max.apply(null, vals);
    if (!isFinite(lo) || !isFinite(hi)) { lo = 0; hi = 100; }
    lo -= 4; hi += 4;
    if (hi - lo < 10) { lo -= 5; hi += 5; }
    lo = Math.max(0, lo);

    // 보기 좋은 눈금 간격
    let step = (hi - lo) / 4;
    if (step <= 1) step = 1;
    else if (step <= 2) step = 2;
    else if (step <= 2.5) step = 2.5;
    else if (step <= 5) step = 5;
    else step = Math.ceil(step / 5) * 5;
    while ((hi - lo) / step > 5) step *= 2;
    lo = Math.max(0, Math.floor(lo / step) * step);
    hi = Math.ceil(hi / step) * step;

    const x = function (i) {
      return points.length === 1 ? pad.l + iw / 2 : pad.l + (iw * i) / (points.length - 1);
    };
    const y = function (v) {
      return pad.t + ih - ((v - lo) / (hi - lo)) * ih;
    };

    const pts = points.map(function (p, i) { return { x: x(i), y: y(p.value), v: p.value, label: p.label, i: i }; });
    const line = smooth(pts);
    const area = line + ' L' + pts[pts.length - 1].x.toFixed(2) + ',' + (pad.t + ih) + ' L' + pts[0].x.toFixed(2) + ',' + (pad.t + ih) + ' Z';

    // 눈금
    let grid = '';
    const ticks = Math.round((hi - lo) / step);
    for (let i = 0; i <= ticks; i++) {
      const v = lo + step * i;
      const gy = y(v);
      grid += '<line x1="' + pad.l + '" y1="' + gy.toFixed(1) + '" x2="' + (W - pad.r) + '" y2="' + gy.toFixed(1) + '" stroke="#eef2f7" stroke-width="1"/>';
      grid += '<text x="' + (pad.l - 9) + '" y="' + (gy + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.5" fill="#94a3b8" font-weight="600" font-variant-numeric="tabular-nums">' + Math.round(v) + '%</text>';
    }

    // 목표선
    let goal = '';
    if (typeof target === 'number') {
      const gy = y(target);
      goal = '<line x1="' + pad.l + '" y1="' + gy.toFixed(1) + '" x2="' + (W - pad.r) + '" y2="' + gy.toFixed(1) + '" stroke="#cbd5e1" stroke-width="1.3" stroke-dasharray="5 5"/>' +
        '<rect x="' + (W - pad.r - 62) + '" y="' + (gy - 18).toFixed(1) + '" width="62" height="15" rx="7.5" fill="#fff"/>' +
        '<text x="' + (W - pad.r - 31) + '" y="' + (gy - 7).toFixed(1) + '" text-anchor="middle" font-size="9" fill="#94a3b8" font-weight="650">목표 ' + target + '%</text>';
    }

    // 점 + 값
    let dots = '';
    pts.forEach(function (p) {
      const last = p.i === pts.length - 1;
      dots += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (last ? 4.6 : 3.4) + '" fill="#fff" stroke="' + color + '" stroke-width="' + (last ? 2.4 : 1.8) + '"/>';
      if (pts.length <= 10) {
        dots += '<text x="' + p.x.toFixed(1) + '" y="' + (p.y - 11).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="650" fill="' + (last ? color : '#64748b') + '">' + p.v.toFixed(1) + '</text>';
      }
      dots += '<text x="' + p.x.toFixed(1) + '" y="' + (pad.t + ih + 19) + '" text-anchor="middle" font-size="9.5" fill="' + (last ? '#334155' : '#94a3b8') + '" font-weight="' + (last ? '650' : '600') + '">' + esc(p.label) + '</text>';
    });

    return '' +
      '<svg class="trend" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="주별 출석률 추이 그래프" preserveAspectRatio="xMidYMid meet">' +
      '<defs><linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + fillColor + '" stop-opacity=".55"/>' +
      '<stop offset="100%" stop-color="' + fillColor + '" stop-opacity="0"/>' +
      '</linearGradient></defs>' +
      grid +
      '<path d="' + area + '" fill="url(#trendFill)"/>' +
      '<path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      goal + dots +
      '</svg>';
  }

  /* 출석률 링 — opts.to 를 주면 옥수색→짙은 하늘옥색 그라데이션 */
  let ringSeq = 0;
  function ring(value, opts) {
    opts = opts || {};
    const size = opts.size || 74;
    const stroke = opts.stroke || 7;
    const color = opts.color || '#8AEAF8';
    const to = opts.to || '';
    const gid = 'ringGrad' + (++ringSeq);
    const paint = to ? 'url(#' + gid + ')' : color;
    const defs = to
      ? '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="' + color + '"/><stop offset="100%" stop-color="' + to + '"/></linearGradient></defs>'
      : '';
    const track = opts.track || '#eef2f7';
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const pct = Math.max(0, Math.min(100, Number(value) || 0));
    return '' +
      '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" aria-hidden="true">' + defs +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + track + '" stroke-width="' + stroke + '"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + paint + '" stroke-width="' + stroke +
      '" stroke-linecap="round" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + (c * (1 - pct / 100)).toFixed(2) + '"/>' +
      '</svg>';
  }

  window.Charts = { trend: trend, ring: ring };
})();
