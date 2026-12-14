/* ============================================================
   세계지도 — 로컬 SVG (외부 CDN·런타임 요청 없음)
   ------------------------------------------------------------
   js/worldmap-data.js 의 Natural Earth 윤곽을 등장방형 투영으로 그리고,
   해외 교회 / 해외 지역 마커와 라벨을 겹치지 않게 배치합니다.
   · 마커 색 = 추출한 옥수색(#8AEAF8) 한 계열, 테두리 = 짙은 하늘옥색(#0891B2)
   · 모양 = 구분(교회는 네모 · 지역은 둥근 점 · 대한민국 본부는 별★)
   · 라벨의 작은 점 = 출석률 상태(양호/주의/관리 필요)
   ============================================================ */
(function () {
  'use strict';

  const D = window.WORLD_MAP || { w: 1000, h: 375, top: 79, bottom: -56, land: '' };
  const W = D.w, H = D.h;
  const NF = new Intl.NumberFormat('ko-KR');

  /* 옥수 한 계열 — 채움은 모두 옥수색(#8AEAF8), 테두리/상태는 짙은 하늘옥색(#0891B2) */
  const KIND_COLOR = { church: '#8AEAF8', region: '#8AEAF8' };
  const KIND_LINE = '#0891B2';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return NF.format(Math.round(Number(n) || 0)); }

  /* 태평양 중심 투영 — 경도 -30°(대서양)에서 잘라 왼쪽(유럽·아프리카·아시아)과
     오른쪽(아메리카, 가로 AMER_F 배로 축소)을 이어 붙인다. 빌드 스크립트와 동일한 식. */
  const SEAM = (D.seam != null) ? D.seam : -30;
  const MAIN_DEG = 180 - SEAM;            // 210
  const AMER_DEG = SEAM + 180;            // 150
  const AMER_F = (D.amerF != null) ? D.amerF : 0.7;
  const UNIT = W / (MAIN_DEG + AMER_DEG * AMER_F);
  const MAIN_W = MAIN_DEG * UNIT;
  const AMER_W = W - MAIN_W;

  function normLng(l) { return ((l + 180) % 360 + 360) % 360 - 180; }
  function lngToX(lng) {
    const l = normLng(Number(lng));
    if (l <= SEAM) return MAIN_W + (l + 180) / AMER_DEG * AMER_W;
    return (l - SEAM) / MAIN_DEG * MAIN_W;
  }
  function latToY(lat) { return (D.top - lat) / (D.top - D.bottom) * H; }
  function project(lat, lng) { return [lngToX(lng), latToY(lat)]; }

  function statusOf(rate, hasData) {
    if (!hasData) return { k: 'none', color: '#94a3b8', label: '미집계' };
    if (rate >= 85) return { k: 'good', color: '#0891B2', label: '양호' };
    if (rate >= 70) return { k: 'warn', color: '#d97706', label: '주의' };
    return { k: 'risk', color: '#d1495b', label: '관리 필요' };
  }

  /* 5각 별(★) 경로 — 바깥 반지름 R, 안쪽 반지름 R×0.382(황금비) */
  function starPath(R) {
    const r = R * 0.382;
    let d = '';
    for (let i = 0; i < 10; i++) {
      const a = ((-90 + i * 36) * Math.PI) / 180;
      const rad = (i % 2 === 0) ? R : r;
      d += (i ? 'L' : 'M') + (Math.cos(a) * rad).toFixed(2) + ',' + (Math.sin(a) * rad).toFixed(2);
    }
    return d + 'Z';
  }

  /* 글자 폭 근사 — 라벨 겹침 판정용 */
  function textW(s, fs) {
    let w = 0;
    const str = String(s || '');
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) w += fs * 0.99;
      else if (c >= 0x3130 && c <= 0x318F) w += fs * 0.92;
      else if (c >= 48 && c <= 57) w += fs * 0.56;
      else if (c === 32) w += fs * 0.33;
      else w += fs * 0.55;
    }
    return w;
  }

  /* 모바일 지도 안 라벨 표시 — false 로 두면 모바일은 하단 칩 목록만 쓰고 라벨을 숨긴다 */
  const COMPACT_LABELS = true;

  /* 모바일 확대 뷰 — 좁은 지도에서도 라벨이 서로 얽하지 않도록 나라별 첫 방향을 잡아 준다 */
  const COMPACT_PREF = {
    de: 'right',
    ru: 'right',
    in: 'left',
    mm: 'leftUp',
    th: 'downRight',
    vn: 'rightUp',
    'jp-osaka': 'right',
    cm: 'left',
    rw: 'rightUp',
    bi: 'rightDown'
  };

  /* ---------- 마커 + 라벨 배치 ---------- */
  function place(marks, vb, k, opt) {
    const pad = (opt.compact ? 4 : 2.5) * k;
    /* 모바일(compact)은 라벨 11개가 모두 들어가도록 글자·캡슐을 한 단계 줄인다 */
    const fs = (opt.compact ? 9.0 : 10.2) * k;
    const padX = (opt.compact ? 4.2 : 5) * k;
    const chipH = (opt.compact ? 12.8 : 15) * k;
    const dotR = (opt.compact ? 2.9 : 3.3) * k;
    const gap = (opt.compact ? 2.2 : 2.4) * k;
    /* 라벨은 나라 이름만 — 숫자는 넣지 않고, 출석률 상태만 아주 작은 점으로 남긴다 */
    const stR = 1.35 * k;
    const stGap = (opt.compact ? 3.4 : 4) * k;
    const box = { x0: vb.x + pad, y0: vb.y + pad, x1: vb.x + vb.w - pad, y1: vb.y + vb.h - pad };

    const obstacles = marks.map(function (m) {
      const rr = m.kind === 'church' ? dotR * 2.2 : (m.kind === 'home' ? dotR * 2.6 : dotR);
      return { x: m.x, y: m.y, r: rr + 2.8 * k };
    });

    const dirs = {
      right: { align: 'left', valign: 'mid', dx: 8, dy: 0 },
      left: { align: 'right', valign: 'mid', dx: 8, dy: 0 },
      up: { align: 'center', valign: 'top', dx: 0, dy: 7 },
      down: { align: 'center', valign: 'bottom', dx: 0, dy: 7 },
      rightUp: { align: 'left', valign: 'top', dx: 7, dy: 3 },
      rightDown: { align: 'left', valign: 'bottom', dx: 7, dy: 3 },
      leftUp: { align: 'right', valign: 'top', dx: 7, dy: 3 },
      leftDown: { align: 'right', valign: 'bottom', dx: 7, dy: 3 },
      downRight: { align: 'left', valign: 'bottom', dx: 8, dy: 7 },
      downLeft: { align: 'right', valign: 'bottom', dx: 8, dy: 7 }
    };
    const pushes = opt.compact ? [0, 7, 14, 23, 34, 47, 62] : [0, 10, 20, 32, 46, 62];

    function rectOf(m, align, valign, dx, dy, chipW) {
      let x, y;
      if (align === 'left') x = m.x + dx * k;
      else if (align === 'right') x = m.x - dx * k - chipW;
      else x = m.x - chipW / 2 + dx * k;
      if (valign === 'mid') y = m.y - chipH / 2 + dy * k;
      else if (valign === 'top') y = m.y - dy * k - chipH;
      else y = m.y + dy * k;
      if (x < box.x0) x = box.x0;
      if (x + chipW > box.x1) x = box.x1 - chipW;
      if (y < box.y0) y = box.y0;
      if (y + chipH > box.y1) y = box.y1 - chipH;
      return { x: x, y: y, w: chipW, h: chipH };
    }

    const placed = obstacles.slice();
    const taken = [];
    const chips = [];

    marks.slice().sort(function (a, b) { return (b.weight || 0) - (a.weight || 0); })
      .forEach(function (m) {
        const pre = m.pref || 'right';
        const seq = [pre].concat(Object.keys(dirs)
          .filter(function (d) { return d !== pre; }));

        const nameW = textW(m.name, fs);
        const dotW = m.kind === 'home' ? 0 : (stR * 2 + stGap);
        const chipW = nameW + dotW + padX * 2;
        /* 캡슐 사이 최소 간격 — 모바일처럼 좁은 지도에서도 서로 붙지 않게 */
        const chipGap = (opt.compact ? 2.6 : 3) * k;

        let best = null, bestPen = Infinity;
        seq.forEach(function (dirName) {
          pushes.forEach(function (push) {
            const d = dirs[dirName];
            const r = rectOf(m, d.align, d.valign, d.dx + push, d.dy + push * 0.5, chipW);
            let pen = push * 2.2 + (dirName === pre ? 0 : (opt.compact ? 10 : 0));
            placed.forEach(function (p) {
              const nx = Math.max(r.x, Math.min(p.x, r.x + r.w));
              const ny = Math.max(r.y, Math.min(p.y, r.y + r.h));
              const dist = Math.hypot(p.x - nx, p.y - ny);
              if (dist < p.r + gap) pen += (p.r + gap - dist) * 300;
            });
            taken.forEach(function (q) {
              const gx = Math.max(0, Math.max(q.x - (r.x + r.w), r.x - (q.x + q.w)));
              const gy = Math.max(0, Math.max(q.y - (r.y + r.h), r.y - (q.y + q.h)));
              const near = Math.hypot(gx, gy);
              if (near < chipGap) pen += (chipGap - near) * 900;
            });
            if (pen < bestPen - 0.5) { bestPen = pen; best = r; }
          });
        });

        taken.push(best);
        chips.push({ m: m, r: best, nameW: nameW, dotW: dotW, chipW: chipW });
      });

    return { chips: chips, fs: fs, padX: padX, chipH: chipH, dotR: dotR, stR: stR, k: k };
  }

  /* ---------- SVG ---------- */
  function html(opts) {
    const list = (opts.churches || []).filter(function (c) {
      return c.lat !== null && c.lat !== undefined && isFinite(c.lat) &&
        c.lng !== null && c.lng !== undefined && isFinite(c.lng);
    });
    const widthPx = Math.max(300, Number(opts.width) || 940);
    const compact = widthPx < 760;
    const vb = compact
      ? { x: lngToX(-18), y: latToY(74), w: lngToX(150) - lngToX(-18), h: latToY(-38) - latToY(74) }
      : { x: -2, y: 0, w: W + 4, h: H };
    const k = vb.w / widthPx;

    const marks = list.map(function (c) {
      const p = project(c.lat, c.lng);
      const kind = c.kind === 'region' ? 'region' : 'church';
      return Object.assign({}, c, {
        x: p[0], y: p[1],
        kind: kind,
        color: KIND_COLOR[kind],
        weight: Number(c.att) || 0,
        pref: (compact ? COMPACT_PREF[c.id] : null) || c.pref,
        st: statusOf(c.rate, c.hasData)
      });
    });

    /* 대한민국(본부) 기준 마커 — 해외 집계에 포함되지 않는 참고 표시 */
    const HOME = Object.assign({ name: '대한민국(안드레)', lat: 35.1796, lng: 129.0756 }, opts.home || {});
    const homeMark = (HOME.lat != null && HOME.lng != null && isFinite(HOME.lat) && isFinite(HOME.lng))
      ? (function () {
        const p = project(HOME.lat, HOME.lng);
        return {
          id: '__home', name: HOME.name, kind: 'home', color: '#475569',
          lat: HOME.lat, lng: HOME.lng, x: p[0], y: p[1],
          att: null, hasData: false, weight: 0, pref: 'leftUp'
        };
      })()
      : null;

    const L = place(homeMark ? marks.concat([homeMark]) : marks, vb, k, { compact: compact });

    /* 격자 */
    let grat = '';
    for (let lng = -180; lng <= 180; lng += 30) {
      const x = lngToX(lng).toFixed(1);
      grat += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + H + '"/>';
    }
    for (let lat = -30; lat <= 60; lat += 30) {
      const y = latToY(lat).toFixed(1);
      grat += '<line x1="0" y1="' + y + '" x2="' + W + '" y2="' + y + '"/>';
    }
    const eqY = latToY(0).toFixed(1);

    /* 마커 */
    let mk = '', lbls = '';
    L.chips.forEach(function (c, i) {
      const m = c.m, r = L.dotR, st = m.st;
      const active = opts.activeId === m.id;
      const delay = (i * 0.24).toFixed(2);
      const cy = c.r.y + L.chipH / 2 + L.fs * 0.34;
      const nameX = c.r.x + L.padX + c.dotW;

      const showLabel = !(compact && !COMPACT_LABELS);
      let leader = '';
      if (showLabel) {
        const cx = Math.max(c.r.x, Math.min(m.x, c.r.x + c.r.w));
        const cyL = Math.max(c.r.y, Math.min(m.y, c.r.y + c.r.h));
        if (Math.hypot(cx - m.x, cyL - m.y) > r + 3 * k) {
          leader = '<line class="wm-lead" x1="' + m.x.toFixed(1) + '" y1="' + m.y.toFixed(1) +
            '" x2="' + cx.toFixed(1) + '" y2="' + cyL.toFixed(1) + '"/>';
        }
      }

      /* 대한민국(본부) 기준 마커: 5각 별(★), 집계·클릭 대상 아님 */
      if (m.kind === 'home') {
        const R = (compact ? 7.7 : 7.4) * k;
        mk += '<g class="wm-home" aria-hidden="true">' +
          '<circle class="wm-home__halo" cx="' + m.x.toFixed(1) + '" cy="' + m.y.toFixed(1) + '" r="' + (R * 1.9).toFixed(1) + '" fill="#0891B2"/>' +
          '<path class="wm-home__star" d="' + starPath(R) + '" fill="#8AEAF8" stroke="#0E7490" stroke-width="1.25" ' +
          'stroke-linejoin="round" filter="url(#wmHomeShadow)" transform="translate(' + m.x.toFixed(1) + ',' + m.y.toFixed(1) + ')"/>' +
          '</g>';
        lbls += showLabel ? leader +
          '<g class="wm-chipbox wm-chipbox--home">' +
          '<rect class="wm-chip__bg wm-chip__bg--home" x="' + c.r.x.toFixed(1) + '" y="' + c.r.y.toFixed(1) +
          '" width="' + c.r.w.toFixed(1) + '" height="' + c.r.h.toFixed(1) + '" rx="' + (L.chipH / 2).toFixed(1) + '"/>' +
          '<text class="wm-chip__t wm-chip__t--home" x="' + (c.r.x + L.padX).toFixed(1) + '" y="' + cy.toFixed(1) +
          '" font-size="' + L.fs.toFixed(2) + '">' + esc(m.name) + '</text>' +
          '</g>' : '';
        return;
      }

      let shape;
      /* 진한 바다 위에서도 윤곽이 서도록 마커 둘레에 얇은 흰 테를 한 겹 둔다 */
      const rimW = 1.25 * k;
      if (m.kind === 'region') {
        shape = '<circle class="wm-m__rim" r="' + (r + rimW).toFixed(1) + '"/>' +
          '<circle class="wm-m__dot wm-m__dot--circle" r="' + r.toFixed(1) + '" style="fill:' + m.color + ';stroke:' + KIND_LINE + '"/>';
      } else {
        const half = r * 1.5;
        shape = '<rect class="wm-m__rim" x="' + (-half - rimW).toFixed(1) + '" y="' + (-half - rimW).toFixed(1) +
          '" width="' + (2 * (half + rimW)).toFixed(1) + '" height="' + (2 * (half + rimW)).toFixed(1) +
          '" rx="' + (0.9 * k + 1.1).toFixed(1) + '"/>' +
          '<rect class="wm-m__dot wm-m__dot--square" x="' + (-half).toFixed(1) + '" y="' + (-half).toFixed(1) +
          '" width="' + (2 * half).toFixed(1) + '" height="' + (2 * half).toFixed(1) +
          '" rx="' + (0.9 * k).toFixed(1) + '" style="fill:' + m.color + ';stroke:' + KIND_LINE + '"/>';
      }

      /* 캡슐 라벨 = 나라 이름만 (재적·구분 점 없음). 출석률 상태만 아주 작은 점으로 표시 */
      const label = (showLabel ?
        '<g class="wm-chipbox" data-map-id="' + esc(m.id) + '">' +
        '<rect class="wm-chip__bg" x="' + c.r.x.toFixed(1) + '" y="' + c.r.y.toFixed(1) +
        '" width="' + c.r.w.toFixed(1) + '" height="' + c.r.h.toFixed(1) + '" rx="' + (L.chipH / 2).toFixed(1) + '"/>' +
        '<circle class="wm-chip__dot" cx="' + (c.r.x + L.padX + L.stR).toFixed(1) + '" cy="' + (c.r.y + L.chipH / 2).toFixed(1) +
        '" r="' + L.stR.toFixed(2) + '" fill="' + st.color + '"/>' +
        '<text class="wm-chip__t" x="' + nameX.toFixed(1) + '" y="' + cy.toFixed(1) + '" font-size="' + L.fs.toFixed(2) + '">' + esc(m.name) + '</text>' +
        '</g>' : '');

      mk += '<g class="wm-m wm-m--' + m.kind + (active ? ' is-new' : '') + '" data-map-id="' + esc(m.id) + '" transform="translate(' +
        m.x.toFixed(1) + ',' + m.y.toFixed(1) + ')" tabindex="0" role="button" aria-label="' +
        esc(m.name + ' · ' + (m.kind === 'church' ? '해외 교회' : '해외 지역') +
          ' · 재적 ' + fmt(m.att) + '명 · 출석률 ' + (m.hasData ? m.rate.toFixed(1) + '%' : '미집계')) + '">' +
        '<circle class="wm-m__pulse" r="' + (r + 1.8).toFixed(1) + '" style="fill:' + m.color + ';animation-delay:' + delay + 's"/>' +
        '<circle class="wm-m__halo" r="' + (r + 4.2 * k).toFixed(1) + '" style="fill:' + m.color + '"/>' +
        shape +
        '<circle class="wm-m__hit" r="' + (12 * k).toFixed(1) + '"/>' +
        '</g>';
      lbls += (showLabel ? leader + label : '');
    });

    return '<svg class="wm__svg" viewBox="' + vb.x.toFixed(1) + ' ' + vb.y.toFixed(1) + ' ' + vb.w.toFixed(1) + ' ' + vb.h.toFixed(1) + '" ' +
      'preserveAspectRatio="xMidYMid meet" role="img" aria-label="해외 교회·해외 지역 세계지도 (대한민국(안드레) 위치 참고 표시)">' +
      '<defs>' +
      '<linearGradient id="wmSea" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#275E9C"/><stop offset="50%" stop-color="#19427A"/><stop offset="100%" stop-color="#102F55"/>' +
      '</linearGradient>' +
      '<radialGradient id="wmGlow" cx="50%" cy="46%" r="64%">' +
      '<stop offset="0" stop-color="#D6E8FA" stop-opacity=".20"/><stop offset="62%" stop-color="#D6E8FA" stop-opacity=".05"/><stop offset="100%" stop-color="#D6E8FA" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<radialGradient id="wmVig" cx="50%" cy="50%" r="76%">' +
      '<stop offset="48%" stop-color="#061A31" stop-opacity="0"/><stop offset="100%" stop-color="#061A31" stop-opacity=".26"/>' +
      '</radialGradient>' +
      '<filter id="wmChipShadow" x="-30%" y="-60%" width="160%" height="240%" color-interpolation-filters="sRGB">' +
      '<feDropShadow dx="0" dy="1" stdDeviation="1.1" flood-color="#0f172a" flood-opacity=".10"/>' +
      '</filter>' +
      '<filter id="wmHomeShadow" x="-90%" y="-90%" width="280%" height="280%" color-interpolation-filters="sRGB">' +
      '<feDropShadow dx="0" dy=".7" stdDeviation=".9" flood-color="#0f172a" flood-opacity=".38"/>' +
      '</filter>' +
      '</defs>' +
      '<rect class="wm__sea" x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#wmSea)"/>' +
      '<rect class="wm__glow" x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#wmGlow)"/>' +
      '<rect class="wm__vig" x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#wmVig)"/>' +
      '<g class="wm__grat">' + grat + '</g>' +
      '<line class="wm__equator" x1="0" y1="' + eqY + '" x2="' + W + '" y2="' + eqY + '"/>' +
      '<g class="wm__land"><path d="' + D.land + '"/></g>' +
      '<g class="wm__marks">' + mk + '</g>' +
      '<g class="wm__lbls" filter="url(#wmChipShadow)">' + lbls + '</g>' +
      '</svg>';
  }

  window.WorldMap = {
    html: html,
    statusOf: statusOf,
    project: project,
    KIND_COLOR: KIND_COLOR,
    KIND_LINE: KIND_LINE,
    ready: function () { return !!(D && D.land); }
  };
})();
