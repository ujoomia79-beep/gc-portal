/* ============================================================
   해외교회 통합관리 포털 — 화면 (v1.2 시안)
   ============================================================ */
(function () {
  'use strict';

  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  const NUM_FIELDS = window.NUM_FIELDS;

  let S = null;
  const state = { view: 'all', week: null, editing: false, finance: 'week', session: null, tipId: null, focusId: null };
  const upload = { file: null, analysis: null, kind: '', sheet: '', name: '' };
  const TARGET = 85;

  /* ---------- 구분(해외 교회 / 해외 지역) ---------- */
  /* 색은 같은 옥수색 계열(#8AEAF8), 모양으로 구분합니다. 교회 = 네모, 지역 = 둥근 점 */
  const KIND_META = {
    church: { label: '해외 교회', title: '해외교회', color: '#8AEAF8', line: '#0891B2', shape: 'square' },
    region: { label: '해외 지역', title: '해외지역', color: '#8AEAF8', line: '#0891B2', shape: 'circle' }
  };
  function kindOf(c) {
    if (!c) return 'church';
    return c.kind === 'region' ? 'region' : 'church';
  }
  function kindCounts() {
    const n = { church: 0, region: 0 };
    S.churches.forEach(function (c) { n[kindOf(c)]++; });
    return n;
  }
  function kindSummary(n) {
    return '해외 교회 ' + n.church + ' · 해외 지역 ' + n.region;
  }

  /* ---------- 표기 ---------- */
  const NF = new Intl.NumberFormat('ko-KR');
  function fmt(n) { return NF.format(Math.round(Number(n) || 0)); }
  function money(n) { return '₩' + fmt(n); }
  function moneyShort(n) {
    const v = Math.round(Number(n) || 0);
    const a = Math.abs(v);
    if (a >= 100000000) {
      const eok = v / 100000000;
      return (Math.abs(eok) >= 10 ? fmt(eok) : eok.toFixed(1).replace(/\.0$/, '')) + '억원';
    }
    if (a >= 10000) {
      const man = v / 10000;
      return (Math.abs(man) >= 100 ? fmt(man) : man.toFixed(1).replace(/\.0$/, '')) + '만원';
    }
    return fmt(v) + '원';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function weekLabel(iso) {
    if (!iso) return '—';
    const p = iso.split('-');
    const y = p[0], m = Number(p[1]), d = Number(p[2]);
    const wk = Math.floor((d - 1) / 7) + 1;
    return y + '.' + pad2(m) + '.' + pad2(d) + ' (' + m + '월 ' + wk + '주차)';
  }
  function weekShort(iso) {
    if (!iso) return '';
    const p = iso.split('-');
    return Number(p[1]) + '.' + Number(p[2]);
  }
  function deltaText(d, unit) {
    if (d == null || !isFinite(d)) return '<span style="opacity:.6">지난주 —</span>';
    if (Math.abs(d) < 0.05) return '지난주와 동일';
    if (unit === 'money') return (d > 0 ? '▲ ' : '▼ ') + moneyShort(Math.abs(d));
    return (d > 0 ? '▲ ' : '▼ ') + (unit === '%' ? Math.abs(d).toFixed(1) + '%p' : fmt(Math.abs(d)) + (unit || ''));
  }

  /* ---------- 데이터 셀렉터 ---------- */
  function allChurches() { return S.churches; }
  function viewChurches() {
    return state.view === 'all' ? S.churches : S.churches.filter(function (c) { return c.id === state.view; });
  }
  function churchById(id) {
    return S.churches.filter(function (c) { return c.id === id; })[0] || null;
  }
  function recOf(cid, week) {
    return (S.records[cid] || {})[week] || null;
  }
  function agg(list, week) {
    const t = Store.blankRecord();
    if (!week) return t;
    list.forEach(function (c) {
      const r = recOf(c.id, week);
      if (!r) return;
      NUM_FIELDS.forEach(function (k) { t[k] += Number(r[k] || 0); });
    });
    return t;
  }
  function hasAny(list, week) {
    return list.some(function (c) { return !!recOf(c.id, week); });
  }
  function rateOf(a) { return a.att ? (a.present / a.att) * 100 : 0; }
  function prevWeek(week) {
    const i = S.weeks.indexOf(week);
    return i > 0 ? S.weeks[i - 1] : null;
  }
  function monthTotals(list, week) {
    const mk = week.slice(0, 7);
    const weeks = S.weeks.filter(function (w) { return w.slice(0, 7) === mk && w <= week; });
    let income = 0, expense = 0;
    weeks.forEach(function (w) {
      list.forEach(function (c) {
        const r = recOf(c.id, w);
        if (!r) return;
        income += Number(r.income || 0);
        expense += Number(r.expense || 0);
      });
    });
    let balance = 0, audit = 0, prevCarryOver = 0, hqSupport = 0, cash = 0, krBank = 0, vaultCash = 0;
    const last = weeks[weeks.length - 1];
    if (last) {
      list.forEach(function (c) {
        const r = recOf(c.id, last);
        if (!r) return;
        balance += Number(r.balance || 0);
        audit += Number(r.auditBalance || 0);
        prevCarryOver += Number(r.prevCarryOver || 0);
        hqSupport += Number(r.hqSupport || 0);
        cash += Number(r.cash || 0);
        krBank += Number(r.krBank || 0);
        vaultCash += Number(r.vaultCash || 0);
      });
    }
    return {
      income: income, expense: expense, balance: balance, audit: audit, weeks: weeks.length,
      prevCarryOver: prevCarryOver, hqSupport: hqSupport, cash: cash, krBank: krBank, vaultCash: vaultCash
    };
  }
  function canEditNow() { return state.view !== 'all' && Auth.canEdit(state.view); }
  function currentRole() { return Auth.current() || { name: '—', roleLabel: '', note: '' }; }

  /* ---------- 공통 조각 ---------- */
  function num(field, value, cls, opts) {
    opts = opts || {};
    const locked = !!opts.locked || !canEditNow();
    return '<span class="edit ' + (locked ? 'locked ' : '') + (cls || '') + '" data-f="' + field + '"' +
      (opts.month ? ' data-m="1"' : '') +
      ' data-locked="' + (locked ? '1' : '0') + '">' + (opts.money ? '₩' : '') + fmt(value) + '</span>';
  }

  /* ============================================================
     렌더
     ============================================================ */
  function renderAll() {
    if (!S || !Auth.current()) return;
    renderNav();
    renderTopbar();
    renderPage();
  }

  function renderNav() {
    const totalAtt = agg(S.churches, state.week).att;
    let html = '' +
      '<button class="navitem ' + (state.view === 'all' ? 'is-active' : '') + '" type="button" data-view="all">' +
      '<span class="navitem__dot navitem__dot--all" style="background:#0891B2"></span>' +
      '<span class="navitem__name">전체 통합 현황</span>' +
      '<span class="navitem__n">' + fmt(totalAtt) + '</span>' +
      '</button>';

    const groups = [
      { k: 'church', items: S.churches.filter(function (c) { return kindOf(c) === 'church'; }) },
      { k: 'region', items: S.churches.filter(function (c) { return kindOf(c) === 'region'; }) }
    ];

    groups.forEach(function (g) {
      if (!g.items.length) return;
      html += '<p class="navgroup navgroup--' + g.k + '"><i class="navgroup__pin navgroup__pin--' + g.k + '" style="background:' + KIND_META[g.k].line + '"></i>' +
        '<span class="navgroup__t">' + KIND_META[g.k].label + '</span></p>';
      g.items.forEach(function (c) {
        const r = recOf(c.id, state.week);
        const meta = KIND_META[kindOf(c)];
        html += '' +
          '<button class="navitem ' + (state.view === c.id ? 'is-active' : '') + '" type="button" data-view="' + esc(c.id) + '" title="' + esc(c.name) + '">' +
          '<span class="navitem__dot navitem__dot--' + kindOf(c) + '" style="background:' + esc(meta.line) + '"></span>' +
          '<span class="navitem__name">' + esc(c.name) + '</span>' +
          '<span class="navitem__n">' + (r ? fmt(r.att) : '–') + '</span>' +
          '</button>';
      });
    });
    $('#churchNav').innerHTML = html;

    const role = currentRole();
    $('#permNote').innerHTML =
      '<b><span class="locksvg"><svg><use href="#i-lock"/></svg></span>' + esc(role.name) + '</b>' +
      esc(role.note || '');
  }

  function renderTopbar() {
    const isAll = state.view === 'all';
    const c = isAll ? null : churchById(state.view);
    $('#viewTitle').textContent = isAll ? '전체 통합 현황' : (c ? c.name : '현황');

    let sub;
    if (isAll) {
      sub = kindSummary(kindCounts()) + ' 통합 · ' + weekLabel(state.week);
    } else if (c) {
      const r = recOf(c.id, state.week);
      sub = KIND_META[kindOf(c)].label + ' · ' + c.region + ' · ' + weekLabel(state.week) + ' · ' + (r ? '집계 완료' : '데이터 없음');
    } else sub = weekLabel(state.week);
    $('#viewSub').textContent = sub;

    const sel = $('#weekSelect');
    sel.innerHTML = S.weeks.slice().reverse().map(function (w) {
      return '<option value="' + w + '"' + (w === state.week ? ' selected' : '') + '>' + weekLabel(w) + '</option>';
    }).join('');

    const i = S.weeks.indexOf(state.week);
    $('#prevWeek').disabled = i <= 0;
    $('#nextWeek').disabled = i < 0 || i >= S.weeks.length - 1;

    const btn = $('#editBtn');
    btn.classList.toggle('is-on', state.editing);
    btn.querySelector('span').textContent = state.editing ? '수정 종료' : '직접 수정';
  }

  function renderPage() {
    document.body.classList.toggle('editmode', state.editing);
    const list = viewChurches();
    const hasData = hasAny(list, state.week);

    /* 안내 바 */
    const bar = $('#noticeBar');
    let notice = '';
    let noticeClass = '';
    const reporting = list.filter(function (c) { return !!recOf(c.id, state.week); }).length;
    if (state.editing && state.view === 'all') {
      notice = '<svg><use href="#i-alert"/></svg><span><b>전체 보기</b>는 합계라 수정할 수 없습니다. 왼쪽에서 수정할 해외교회를 선택해 주세요.</span>';
    } else if (state.editing && !canEditNow()) {
      notice = '<svg><use href="#i-lock"/></svg><span><b>' + esc(currentRole().name) + '</b>에는 이 해외교회를 수정할 수 없습니다. 열람 전용입니다.</span>';
    } else if (!hasData && state.week) {
      notice = '<svg><use href="#i-alert"/></svg><span>이 주차의 데이터가 없습니다. <b>엑셀 업로드</b>로 한 번에 채우거나 <b>직접 수정</b>으로 입력해 주세요.</span>';
    } else if (state.view === 'all' && reporting < list.length) {
      noticeClass = 'notice--info';
      notice = '<svg><use href="#i-alert"/></svg><span>이 주차는 <b>' + list.length + '곳 중 ' + reporting + '곳</b>만 집계되었습니다. 미입력 ' + (list.length - reporting) + '곳은 합계에서 빠져 있습니다.</span>';
    }
    if (notice) { bar.innerHTML = notice; bar.className = 'notice ' + noticeClass; bar.hidden = false; } else { bar.hidden = true; }

    $('#kpis').innerHTML = kpiHTML(list);
    renderMap();
    renderCountry();
    $('#grid').innerHTML = cardMember(list) + cardFinance(list) + cardLeader(list) + cardMission(list) + cardTrend(list) + cardGrowth(list);

    const up = S.meta.updatedAt ? new Date(S.meta.updatedAt) : null;
    const upTxt = up
      ? up.toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      : '—';
    $('#pageFoot').innerHTML = '<span>기준 주차 <b>' + esc(weekLabel(state.week)) + '</b></span><span>·</span><span>최근 업데이트 <b>' + esc(upTxt) + '</b></span><span>·</span><span>v2.5 시안 (데모 데이터)</span>';
  }

  /* ---------- 나라 프로필 카드 (나라별 상세 화면 맨 위) ----------
     왼쪽 = 나라 확대 지도(COUNTRY_MAPS), 오른쪽 = 성장 단계 패널 + 그 밑에 부동산 현황
     부동산 현황(담당 교회·모임방·센터)은 churches[].info 에 저장되고 숫자를 눌러 바로 고칩니다. */
  function infoNum(key, value) {
    const locked = !canEditNow();
    return '<span class="edit edit--info' + (locked ? ' locked' : '') + '" data-i="' + key +
      '" data-locked="' + (locked ? '1' : '0') + '">' + fmt(value) + '</span>';
  }

  /* 나라 프로필 숫자 박스 — 평소 화면에서도 눌러서 바로 수정 (권한 없으면 잠금 표시) */
  function statBox(key, label, value, unit) {
    const locked = !canEditNow();
    return '<div class="cstat__box' + (locked ? ' is-locked' : '') + '" data-i-box="' + key + '"' +
      (locked ? ' title="' + (state.view === 'all' ? '전체 보기에서는 수정할 수 없습니다' : '수정 권한이 없습니다') + '"' : ' title="눌러서 바로 수정"') + '>' +
      '<span>' + label + '</span>' +
      '<b>' + infoNum(key, value) + '</b><em>' + unit + '</em>' +
      (locked ? '' : '<svg class="cstat__pen"><use href="#i-pencil"/></svg>') +
      '</div>';
  }

  /* 도시 이름 폭 근사 — 라벨 겹칩 판정용 */
  function cmTextW(s, fs) {
    let w = 0;
    const str = String(s || '');
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) w += fs * 0.99;
      else if (c === 32) w += fs * 0.33;
      else if (c >= 48 && c <= 57) w += fs * 0.56;
      else w += fs * 0.55;
    }
    return w;
  }

  /* 확대 지도 위 주요 도시 — 점 + 이름 라벨을 서로 겹치지 않게 배치 */
  function countryCitiesSVG(m) {
    const cities = m.cities || [];
    if (!cities.length) return '';
    const dot = m.dot || [0, 0];
    const fs = 9.2;
    /* 장애물: 담당 교회 핀 + 모든 도시 점 — 라벨이 점을 덮지 않도록 */
    const boxes = [{ x: dot[0] - 7, y: dot[1] - 7, w: 14, h: 14 }];
    cities.forEach(function (ct) {
      if (Math.hypot(ct.x - dot[0], ct.y - dot[1]) >= 3.5) {
        boxes.push({ x: ct.x - 2.6, y: ct.y - 2.6, w: 5.2, h: 5.2 });
      }
    });
    const GAP = 2.2;
    let out = '';

    function hit(a, b) {
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      return (w > 0 && h > 0) ? w * h : 0;
    }

    cities.forEach(function (ct) {
      const nearPin = Math.hypot(ct.x - dot[0], ct.y - dot[1]) < 3.5;
      const w = cmTextW(ct.n, fs);
      const h = fs + 1.2;
      /* 담당 교회 지점(핀)과 같은 곳이면 핀 테두리를 비켜 이름을 붙인다 */
      const dx = nearPin ? 13 : 5.5;
      const dv = nearPin ? 10 : 7;
      const cands = [
        { ax: 'start', bx: ct.x + dx, by: ct.y - fs * 0.62, ty: ct.y + fs * 0.35 },
        { ax: 'end', bx: ct.x - dx - w, by: ct.y - fs * 0.62, ty: ct.y + fs * 0.35 },
        { ax: 'middle', bx: ct.x - w / 2, by: ct.y - dv - fs, ty: ct.y - dv },
        { ax: 'middle', bx: ct.x - w / 2, by: ct.y + dv, ty: ct.y + dv + fs * 0.8 }
      ];
      let best = null, bestPen = Infinity;
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        let bx = c.bx;
        if (bx < 2) bx = 2;
        if (bx + w > 358) bx = 358 - w;
        let by = c.by;
        if (by < 2) by = 2;
        if (by + h > 238) by = 238 - h;
        const r = { x: bx, y: by, w: w, h: h };
        let pen = i * 0.4;
        for (let j = 0; j < boxes.length; j++) {
          pen += hit({ x: r.x - GAP, y: r.y - GAP, w: r.w + GAP * 2, h: r.h + GAP * 2 }, boxes[j]) * 40;
        }
        if (pen < bestPen) {
          bestPen = pen;
          best = { ax: c.ax, tx: (c.ax === 'start' ? bx : (c.ax === 'end' ? bx + w : bx + w / 2)), ty: c.ty + (by - c.by), box: r };
          if (pen === 0) break;
        }
      }
      boxes.push(best.box);

      const cls = ct.k === 'church' ? ' cm-city--church' : (ct.k === 'cap' ? ' cm-city--cap' : '');
      out += '<g class="cm-city' + cls + '" data-city="' + esc(ct.n) + '">' +
        (nearPin ? '' : '<circle class="cm-city__dot" cx="' + ct.x + '" cy="' + ct.y + '" r="1.9"/>') +
        '<text class="cm-city__t" x="' + best.tx.toFixed(1) + '" y="' + best.ty.toFixed(1) +
        '" text-anchor="' + best.ax + '" font-size="' + fs + '">' + esc(ct.n) + '</text>' +
        '</g>';
    });
    return out;
  }

  function countryMapSVG(c, opts) {
    opts = opts || {};
    const m = window.COUNTRY_MAPS && window.COUNTRY_MAPS[c.id];
    if (!m) return '';
    const vb = String(m.vb).split(' ');
    const w = vb[2] || 360, h = vb[3] || 240;
    const shape = kindOf(c) === 'region'
      ? '<circle class="cm-pin__dot" r="4.4"/>'
      : '<rect class="cm-pin__dot" x="-4.2" y="-4.2" width="8.4" height="8.4" rx="1.5"/>';
    /* 행정구역 경계는 국가 모양으로 잘라 낸다 — 10m 행정구역 해안선이 110m 국가 윤곽보다
       섬세해서 바다 쪽으로 삐져나온 조각이 점처럼 보이는 것을 막는다. */
    const clipId = 'cmClip-' + (c.id || 'x') + (opts.suffix ? '-' + opts.suffix : '');
    return '<svg class="cm' + (opts.big ? ' cm--big' : '') + '" viewBox="' + m.vb +
      '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' +
      esc(c.name) + ' 확대 지도">' +
      '<defs><clipPath id="' + clipId + '"><path d="' + m.target + '"/></clipPath></defs>' +
      '<rect class="cm__sea" x="0" y="0" width="' + w + '" height="' + h + '"/>' +
      '<path class="cm__nb" d="' + m.neighbors + '"/>' +
      '<path class="cm__tg" d="' + m.target + '"/>' +
      (m.borders ? '<g clip-path="url(#' + clipId + ')"><path class="cm__adm" d="' + m.borders + '"/></g>' : '') +
      '<path class="cm__tgs" d="' + m.target + '"/>' +
      '<g class="cm-pin" transform="translate(' + m.dot[0] + ',' + m.dot[1] + ')">' +
      '<circle class="cm-pin__halo" r="10.5"/>' + shape + '</g>' +
      '<g class="cm-cities">' + countryCitiesSVG(m) + '</g>' +
      '</svg>';
  }

  /* 나라 정보 블록 — 지도를 클릭해 여는 모달 안에서 나라 이름·구분·주언어·수도·인구·종교 분포만 보여 줍니다.
     부동산 현황(담당 교회·모임방·센터)은 모달에서 빼고, 나라 카드의 점검사항 바로 밑에서 고칩니다. */
  function countryInfoBlock(c) {
    const info = (window.COUNTRY_INFO && window.COUNTRY_INFO[c.id]) || {};
    const rel = (info.religions || []).filter(function (r) { return r.p > 0; });
    const pct = function (p) { return (p % 1 ? Number(p).toFixed(1) : String(p)) + '%'; };
    const bar = rel.map(function (r) {
      return '<i style="flex:' + r.p + ' 0 0;background:' + esc(r.c) + '"></i>';
    }).join('');
    const legend = rel.map(function (r) {
      return '<li><i style="background:' + esc(r.c) + '"></i>' + esc(r.n) + '<b>' + pct(r.p) + '</b></li>';
    }).join('');
    const kind = kindOf(c);
    return '<div class="cinfo">' +
      '<div class="cinfo__head">' +
        '<span class="ccard__eyebrow">COUNTRY PROFILE</span>' +
        '<div class="ccard__title"><h2>' + esc(info.name || c.name) + '</h2>' +
          '<span class="ccard__badge ccard__badge--' + kind + '"><i></i>' + KIND_META[kind].label + '</span></div>' +
        '<p class="ccard__place">' + esc(c.place || '') + ' · ' + esc(info.region || c.region) + '</p>' +
      '</div>' +
      '<dl class="cfacts">' +
        '<div><dt>주언어</dt><dd>' + esc(info.lang || '—') + '</dd></div>' +
        '<div><dt>수도</dt><dd>' + esc(info.capital || '—') + '</dd></div>' +
        '<div><dt>인구</dt><dd>' + esc(info.pop || '—') + '</dd></div>' +
      '</dl>' +
      (rel.length
        ? '<div class="crel">' +
            '<div class="crel__head"><b>종교 분포</b><span>' + esc(info.statNote || '') + '</span></div>' +
            '<div class="crel__bar">' + bar + '</div>' +
            '<ul class="crel__list">' + legend + '</ul>' +
          '</div>'
        : '') +
      '</div>';
  }

  /* ---------- 나라 카드 (나라별 상세 화면 맨 위) ----------
     왼쪽 = 나라 확대 지도(누르면 나라 정보 모달) · 오른쪽 = 교회 성장 단계 패널 + 부동산 현황
     나라 기본 정보(주언어·수도·인구·종교 분포)는 지도 클릭 모달 안에 있습니다. */
  function cardCountry(c) {
    const info = (window.COUNTRY_INFO && window.COUNTRY_INFO[c.id]) || {};
    const kind = kindOf(c);
    const hasMap = !!(window.COUNTRY_MAPS && window.COUNTRY_MAPS[c.id]);
    const ci = Object.assign({ churches: 0, rooms: 0, centers: 0 }, c.info || {});
    const map = hasMap
      ? '<div class="ccard__map" data-map-zoom role="button" tabindex="0" aria-label="' + esc(c.name) +
          ' 지도 — 누르면 나라 정보와 함께 크게 봅니다">' + countryMapSVG(c) +
        '<span class="ccard__zoom"><svg><use href="#i-zoom"/></svg><span>지도 클릭 · 나라 정보 · 크게 보기</span></span></div>'
      : '<div class="ccard__side" aria-label="나라 정보">' + countryInfoBlock(c) + '</div>';
    /* 부동산 현황 3칸 — 성장 단계 패널의 `N단계 점검사항` 바로 밑(모바일도 점검사항 다음)에 두고,
       숫자를 누르면 그 자리에서 입력창으로 바뀌어 저장됩니다. 모달 안에는 넣지 않습니다. */
    const fac = '<div class="ccard__fac">' +
        '<div class="ccard__fac__hd"><b>부동산 현황</b><span>숫자를 누르면 바로 수정</span></div>' +
        '<div class="cstat cstat--fac">' +
          statBox('churches', '담당 교회', ci.churches, '곳') +
          statBox('rooms', '모임방', ci.rooms, '개') +
          statBox('centers', '센터', ci.centers, '곳') +
        '</div>' +
      '</div>';
    /* 제목 위계 — 큰 글씨는 나라 이름(+해외교회/해외지역), 성장 단계는 작은 라벨로 올립니다.
       라벨: 교회 성장 단계 · CHURCH GROWTH STAGE / 제목: 베트남 해외교회 / 보조: 베트남 하노이 · 동남아시아 */
    return map +
      '<div class="ccard__body">' +
        '<div class="ccard__head">' +
          '<span class="ccard__eyebrow ccard__eyebrow--label">교회 성장 단계' +
            '<span class="ccard__eyebrow-en">CHURCH GROWTH STAGE</span></span>' +
          '<div class="ccard__title"><h2>' +
            '<span class="ccard__cname">' + esc(info.name || c.name) + '</span> ' +
            '<span class="ccard__kindword">' + KIND_META[kind].title + '</span></h2></div>' +
          '<p class="ccard__place">' + esc(c.place || '') + ' · ' + esc(info.region || c.region) + '</p>' +
        '</div>' +
        growthPanel(c) +
        fac +
      '</div>';
  }

  function renderCountry() {
    const el = $('#countryCard');
    if (!el) return;
    const c = state.view === 'all' ? null : churchById(state.view);
    const html = c ? cardCountry(c) : '';
    el.innerHTML = html;
    el.hidden = !html;
  }

  /* ---------- 나라 확대 지도 + 나라 정보 (라이트박스) ---------- */
  function mapModalHTML(c) {
    const kind = kindOf(c);
    return '<div class="maplb maplb--info">' +
      '<div class="maplb__col">' +
        '<div class="maplb__map">' + countryMapSVG(c, { big: true, suffix: 'big' }) + '</div>' +
        '<div class="maplb__foot">' +
          '<span class="maplb__leg"><i class="maplb__leg-pin maplb__leg-pin--' + kind + '"></i>담당 교회 위치</span>' +
          '<span class="maplb__leg"><i class="maplb__leg-adm"></i>주·성·도 경계</span>' +
          '<span class="maplb__note">이미지가 아니라 벡터(SVG) 지도라 크게 봐도 선명합니다. 휴대폰은 두 손가락으로 더 확대할 수 있습니다.</span>' +
        '</div>' +
      '</div>' +
      '<div class="maplb__side">' + countryInfoBlock(c) + '</div>' +
      '</div>';
  }

  function openMapZoom() {
    if (state.view === 'all') return;
    const c = churchById(state.view);
    const el = $('#mapModal');
    if (!c || !el) return;
    if (!(window.COUNTRY_MAPS && window.COUNTRY_MAPS[c.id])) return;
    const info = (window.COUNTRY_INFO || {})[c.id] || {};
    const kind = kindOf(c);
    $('#mapModalTitle').textContent = (info.name || c.name) + ' 지도 · 나라 정보';
    $('#mapModalSub').textContent = (c.place || '') + (info.region ? ' · ' + info.region : '') +
      ' · ' + KIND_META[kind].label + ' · 지도와 나라 기본 정보를 함께 봅니다.';
    $('#mapModalBody').innerHTML = mapModalHTML(c);
    openModal('#mapModal');
  }

  /* 모달 안에서 숫자를 고친 뒤 — 페이지와 함께 모달 내용도 새 값으로 다시 그립니다 */
  function refreshMapModal() {
    const el = $('#mapModal');
    if (!el || el.hidden) return;
    const c = state.view === 'all' ? null : churchById(state.view);
    const body = $('#mapModalBody');
    if (c && body) body.innerHTML = mapModalHTML(c);
  }

  /* ---------- KPI ---------- */
  function kpiHTML(list) {
    const a = agg(list, state.week);
    const noData = !hasAny(list, state.week);
    const pw = prevWeek(state.week);
    const p = pw ? agg(list, pw) : null;
    const rate = rateOf(a);
    const prate = p ? rateOf(p) : null;

    const dAtt = noData || !p ? null : a.att - p.att;
    const dRate = noData || prate == null ? null : rate - prate;
    const dBal = noData || !p ? null : a.balance - p.balance;

    function kpi(icon, tone, k, v, unit, delta, up) {
      return '<div class="kpi">' +
        '<span class="kpi__ic kpi__ic--' + tone + '"><svg><use href="#' + icon + '"/></svg></span>' +
        '<div class="kpi__t">' +
        '<div class="kpi__k">' + k + '</div>' +
        '<div class="kpi__v"><span class="kpi__num">' + v + '</span><span class="kpi__unit">' + unit + '</span>' +
        '<span class="kpi__delta ' + (up > 0 ? 'up' : up < 0 ? 'down' : '') + '">' + delta + '</span></div>' +
        '</div></div>';
    }
    return '' +
      kpi('i-users', 'blue', '총 재적', fmt(a.att), '명', deltaText(dAtt, '명'), dAtt) +
      kpi('i-chart', 'green', '예배 출석률 <span class="kpi__meta">목표 85%</span>', rate.toFixed(1) + '%', '', deltaText(dRate, '%'), dRate) +
      kpi('i-wallet', 'amber', '재정 잔액', moneyShort(a.balance), '', deltaText(dBal, 'money'), dBal);
  }

  /* ---------- ① 총 재적 · 예배 출결 (왼쪽 총 재적 | 가운데 4주 비교표 | 오른쪽 출석률) ---------- */
  /* 4주 비교표에 넣을 주차 — 기본은 가장 최근 4주,
     선택 주차가 그보다 이전이면 선택 주차에서 끝나는 4주를 보여 줍니다. */
  function tableWeeks() {
    const all = S.weeks;
    if (!all.length) return [];
    const last = all.length - 1;
    const iSel = all.indexOf(state.week);
    let end = last;
    if (iSel >= 0 && iSel < last - 3) end = iSel;
    return all.slice(Math.max(0, end - 3), end + 1);
  }
  function weekCol(iso) {
    const p = iso.split('-');
    const m = Number(p[1]), d = Number(p[2]);
    return { d: m + '/' + d, w: (Math.floor((d - 1) / 7) + 1) + '주차' };
  }

  /* 4주 표 행 — 세로 순서: 예배 출석 · 대면 · 온라인 · 대체 · 결석 */
  const C1_ROWS = [
    { k: 'present', label: '예배 출석', main: true },
    { k: 'inPerson', label: '대면' },
    { k: 'online', label: '온라인' },
    { k: 'etc', label: '대체' },
    { k: 'absent', label: '결석', abs: true }
  ];

  function cardMember(list) {
    const a = agg(list, state.week);
    const pw = prevWeek(state.week);
    const p = pw ? agg(list, pw) : null;
    const rate = rateOf(a);
    const d = (hasAny(list, state.week) && p) ? a.att - p.att : null;
    const okRate = rate >= TARGET;
    const color = okRate ? '#8AEAF8' : rate >= 70 ? '#d97706' : '#d1495b';
    const wk = tableWeeks();

    const cols = '<colgroup><col class="c1t__c0">' +
      wk.map(function () { return '<col>'; }).join('') + '</colgroup>';

    const head = '<tr>' +
      '<th class="c1t__corner" scope="col"><span class="c1t__lbl"><i></i>예배 출결</span></th>' +
      wk.map(function (w) {
        const c = weekCol(w);
        return '<th scope="col" class="c1t__wh' + (w === state.week ? ' is-sel' : '') + '">' +
          '<b>' + c.d + '</b><span>(' + c.w + ')</span></th>';
      }).join('') +
      '</tr>';

    const body = C1_ROWS.map(function (r) {
      const cells = wk.map(function (w) {
        const sel = w === state.week;
        const aw = hasAny(list, w) ? agg(list, w) : null;
        const cls = 'c1t__v' + (sel ? ' is-sel' : '') + (r.abs ? ' c1t__v--abs' : '');
        const inner = aw
          ? ((sel ? num(r.k, aw[r.k]) : '<b>' + fmt(aw[r.k]) + '</b>') + '<em>명</em>')
          : '<span class="c1t__dash">-</span>';
        return '<td class="' + cls + '">' + inner + '</td>';
      }).join('');
      return '<tr class="' + (r.main ? 'c1t__row--main' : '') + '">' +
        '<th scope="row">' + r.label + '</th>' + cells + '</tr>';
    }).join('');

    return '' +
      '<article class="card c1">' +
      '<div class="card__head"><span class="card__no">01</span><span class="card__title">총 재적</span>' +
      (state.view === 'all' ? '<span class="card__sub">' + list.length + '곳 합계</span>' : '') + '</div>' +
      '<div class="c1__body">' +
        '<div class="c1__tot">' +
          '<span class="c1__k">총 재적</span>' +
          '<div class="c1__v">' +
            '<b class="num-xl">' + num('att', a.att) + '</b><em>명</em>' +
            '<span class="statbig__d ' + (d > 0 ? 'up' : d < 0 ? 'down' : '') + '">' + deltaText(d, '명') + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="c1__tbl">' +
          '<table class="c1t">' + cols +
            '<thead>' + head + '</thead>' +
            '<tbody>' + body + '</tbody>' +
          '</table>' +
        '</div>' +
        '<div class="c1__side">' +
          '<span class="c1__sidek">재적 대비 출석률</span>' +
          '<div class="gauge gauge--xl">' + Charts.ring(rate, { size: 148, stroke: 13, color: color, to: okRate ? '#0891B2' : '' }) +
          '<div class="gauge__c"><b>' + rate.toFixed(1) + '%</b><span>출석률</span></div></div>' +
          '<span class="c1__goal ' + (okRate ? 'is-ok' : '') + '">목표 ' + TARGET + '% ' + (okRate ? '달성' : '미달') + '</span>' +
        '</div>' +
      '</div>' +
      '</article>';
  }

  /* ---------- ② 재정 (좌: 월별 결산 / 우: 보유 자산) ---------- */
  function monthKeyOf(week) { return week ? String(week).slice(0, 7) : ''; }
  function monthWeeksUpTo(week) {
    const mk = monthKeyOf(week);
    return S.weeks.filter(function (w) { return w.slice(0, 7) === mk && w <= week; });
  }
  function monthLabel(week) {
    const p = String(week || '').split('-');
    return p.length >= 2 ? Number(p[1]) + '월 기준' : '—';
  }
  /* 한 해외교회의 월 누적값 — 입금·출금은 합계, 잔액 계열은 그 달 마지막 주차 값 */
  function monthFieldOf(cid, field, week) {
    const weeks = monthWeeksUpTo(week);
    if (field === 'income' || field === 'expense') {
      return weeks.reduce(function (s, w) {
        const r = recOf(cid, w);
        return s + (r ? Number(r[field] || 0) : 0);
      }, 0);
    }
    const last = weeks[weeks.length - 1];
    const r = last ? recOf(cid, last) : null;
    return r ? Number(r[field] || 0) : 0;
  }

  /* 월입금·월출금·전월 이월금이 바뀌면 월잔액·회계잔액을 그 달 마지막 주차 레코드에 함께 저장 */
  function recalcMonth(d, cid) {
    const weeks = monthWeeksUpTo(state.week);
    const last = weeks[weeks.length - 1];
    if (!last) return;
    let income = 0, expense = 0;
    weeks.forEach(function (w) {
      const r = d.records[cid] && d.records[cid][w];
      if (!r) return;
      income += Number(r.income || 0);
      expense += Number(r.expense || 0);
    });
    const rec = Object.assign(Store.blankRecord(), d.records[cid][last] || {});
    const lastNet = Number(rec.income || 0) - Number(rec.expense || 0);
    rec.balance = lastNet;
    rec.auditBalance = Number(rec.prevCarryOver || 0) + (income - expense);
    d.records[cid][last] = rec;
  }

  function signedMoney(v) {
    const n = Number(v) || 0;
    return n < 0 ? '-₩' + fmt(Math.abs(n)) : '₩' + fmt(n);
  }

  function cardFinance(list) {
    const mt = monthTotals(list, state.week);
    const monthNet = mt.income - mt.expense;
    const carry = mt.prevCarryOver;
    const audit = carry + monthNet;
    const assetTotal = mt.hqSupport + mt.cash + mt.krBank + mt.vaultCash;

    /* 수정 가능한 항목 — 월 기준 값(그 달 마지막 주차 레코드)에 저장 */
    function editRow(k, field, v, cls) {
      return '<div class="finrow ' + (cls || '') + '">' +
        '<span class="finrow__k">' + k + '</span>' +
        num(field, v, 'finrow__v', { money: true, month: true }) +
        '</div>';
    }
    function calcRow(k, v, cls, sub) {
      return '<div class="finrow ' + (cls || '') + '">' +
        '<span class="finrow__k">' + k + '</span>' +
        '<span class="finrow__v finrow__v--calc">' + signedMoney(v) + '</span>' +
        (sub ? '<span class="finrow__sub">' + sub + '</span>' : '') +
        '</div>';
    }

    return '' +
      '<article class="card c2">' +
      '<div class="card__head"><span class="card__no">02</span><span class="card__title">재정 · 보유 자산</span>' +
      '<span class="card__tools"><span class="finbadge">' + monthLabel(state.week) + '</span></span></div>' +
      '<div class="fin fin--split">' +
        '<section class="finp">' +
          '<div class="finp__h"><i></i>월별 결산</div>' +
          editRow('월입금', 'income', mt.income) +
          editRow('월출금', 'expense', mt.expense) +
          calcRow('월잔액', monthNet) +
          editRow('전월 이월금', 'prevCarryOver', carry) +
          calcRow('회계잔액', audit, 'finrow--sum') +
        '</section>' +
        '<section class="finp finp--asset">' +
          '<div class="finp__h"><i></i>보유 자산 내역</div>' +
          editRow('본부지원금', 'hqSupport', mt.hqSupport) +
          editRow('현금', 'cash', mt.cash) +
          editRow('한국통장 재정', 'krBank', mt.krBank) +
          editRow('현금(금고)', 'vaultCash', mt.vaultCash) +
          calcRow('총 금액', assetTotal, 'finrow--total') +
        '</section>' +
      '</div>' +
      '</article>';
  }

  /* ---------- ③ 사명자 현황 (직책 × 국적별 인원수 표) ----------
     일곱 직책의 한국인·현지인 숫자가 레코드에 저장되고, 화면의 모든 합계
     (직책별 합계·하단 합계 행·상단 총 N명·배지·지도의 사명자 수)는
     이 값에서 바로 계산합니다. 첫 줄은 해외 교회 '교회담임', 해외 지역 '지역강사'. */
  const ROLE_ROWS = [
    { k: 'lead', label: '교회담임', alt: '지역강사' },
    { k: 'chief', label: '총무' },
    { k: 'mid', label: '중진' },
    { k: 'admin', label: '행정서무' },
    { k: 'teacher', label: '강사' },
    { k: 'evangelist', label: '전도사' },
    { k: 'leader', label: '구역장' }
  ];

  /* 한 레코드(또는 합계 레코드)의 직책별·국적별 인원수 */
  function roleTotals(rec) {
    const out = { rows: [], kr: 0, local: 0, sum: 0 };
    ROLE_ROWS.forEach(function (r) {
      const kr = Number((rec && rec[r.k + 'Kr']) || 0);
      const lo = Number((rec && rec[r.k + 'Local']) || 0);
      out.rows.push({ k: r.k, kr: kr, local: lo, sum: kr + lo });
      out.kr += kr;
      out.local += lo;
    });
    out.sum = out.kr + out.local;
    return out;
  }
  function workersOf(rec) { return roleTotals(rec).sum; }

  function cardLeader(list) {
    const t = roleTotals(agg(list, state.week));
    const one = state.view === 'all' ? null : churchById(state.view);
    const firstLabel = state.view === 'all'
      ? '교회담임 / 지역강사'
      : (one && kindOf(one) === 'region' ? '지역강사' : '교회담임');
    const badge = state.view === 'all'
      ? fmt(list.length) + '곳 합계 · 한국인 ' + fmt(t.kr) + ' · 현지인 ' + fmt(t.local)
      : '한국인 ' + fmt(t.kr) + '명 · 현지인 ' + fmt(t.local) + '명';

    function cell(field, v) {
      return '<td' + (v ? '' : ' class="is-zero"') + '>' + num(field, v, 'ltab__e') + '</td>';
    }
    const rows = t.rows.map(function (r, i) {
      return '<tr>' +
        '<th scope="row">' + (i === 0 ? firstLabel : ROLE_ROWS[i].label) + '</th>' +
        cell(r.k + 'Kr', r.kr) + cell(r.k + 'Local', r.local) +
        '<td class="ltab__tot">' + fmt(r.sum) + '</td>' +
        '</tr>';
    }).join('');

    return '' +
      '<article class="card c3">' +
      '<div class="card__head"><span class="card__no">03</span><span class="card__title">사명자 현황</span>' +
      '<span class="card__tools"><span class="chip chip--blue">' + badge + '</span></span></div>' +
      '<div class="lead__top"><span class="lead__tot">총 <b>' + fmt(t.sum) + '</b>명</span></div>' +
      '<table class="ltab">' +
        '<colgroup><col class="ltab__c0"><col><col><col></colgroup>' +
        '<thead><tr><th scope="col">직책</th>' +
          '<th scope="col">한국인<span class="ltab__u">(명)</span></th>' +
          '<th scope="col">현지인<span class="ltab__u">(명)</span></th>' +
          '<th scope="col">합계<span class="ltab__u">(명)</span></th></tr></thead>' +
        '<tbody>' + rows +
          '<tr class="ltab__sum"><th scope="row">합계</th>' +
            '<td>' + fmt(t.kr) + '</td><td>' + fmt(t.local) + '</td><td>' + fmt(t.sum) + '</td></tr>' +
        '</tbody>' +
      '</table>' +
      '</article>';
  }

  /* ---------- ④ 전도 / 교육 ---------- */
  function cardMission(list) {
    const a = agg(list, state.week);
    const conf = [
      { k: 'openNew', ck: 'openCount', label: '가개강', c: '#d97706' },
      { k: 'centerReg', ck: 'centerCount', label: '센터등록', c: '#0891B2' },
      { k: 'grad', ck: 'gradCount', label: '종강', c: '#475569' }
    ];
    const max = Math.max.apply(null, conf.map(function (x) { return Number(a[x.k] || 0); }).concat([1]));
    const sumAll = conf.reduce(function (s, x) { return s + Number(a[x.k] || 0); }, 0);

    const rows = conf.map(function (x) {
      const v = Number(a[x.k] || 0);
      const c = Number(a[x.ck] || 0);
      return '<div class="mrow">' +
        '<div class="mrow__top"><span class="mrow__k">' + x.label + '</span>' +
        '<span class="mrow__c">누적 ' + num(x.ck, c) + '회</span>' +
        '<span class="mrow__v">' + num(x.k, v) + '<em>명</em></span></div>' +
        '<div class="mrow__bot"><span class="mrow__bar"><i style="width:' + ((v / max) * 100).toFixed(1) + '%;background:' + x.c + '"></i></span></div>' +
        '</div>';
    }).join('');

    return '' +
      '<article class="card c4">' +
      '<div class="card__head"><span class="card__no">04</span><span class="card__title">전도 및 교육</span>' +
      '<span class="card__sub">이번 주 기준</span></div>' +
      '<div class="mrows">' + rows + '</div>' +
      '<div class="finfoot" style="margin-top:auto"><span>교육 진행 <b>' + fmt(sumAll) + '명</b></span><i class="dotsep"></i><span>가개강 → 센터등록 → 종강</span></div>' +
      '</article>';
  }

  /* ---------- ⑤ 추이 ---------- */
  function cardTrend(list) {
    const weeks = S.weeks.filter(function (w) { return w <= state.week && hasAny(list, w); }).slice(-8);
    const points = weeks.map(function (w) {
      const t = agg(list, w);
      return { label: weekShort(w), value: rateOf(t) };
    });
    const color = '#0891B2';
    const fill = '#8AEAF8';
    const width = window.innerWidth < 760 ? 430 : 920;
    const title = state.view === 'all' ? '주별 전체 출석률 추이' : '주별 출석률 추이';

    return '' +
      '<article class="card c5">' +
      '<div class="card__head"><span class="card__no">05</span><span class="card__title">' + title + '</span>' +
      '<span class="trend__legend"><span><i style="background:' + fill + ';box-shadow:inset 0 0 0 1.2px ' + color + '"></i>출석률</span><span><span class="dash"></span>목표 ' + TARGET + '%</span></span>' +
      '</div>' +
      Charts.trend({ points: points, target: TARGET, color: color, fill: fill, width: width, height: 220 }) +
      '</article>';
  }

  /* ---------- ⑥ 교회 성장 단계 (좌: 현재 단계 + 1~6단계 선택 · 우: 그 단계의 공식 점검사항 체크) ----------
     나라별 화면: 나라 카드(지도 옆) 안에 성장 단계 패널로 들어갑니다. 페이지 아래 06 카드는 두지 않습니다.
     전체 통합 현황: 10곳의 단계별 분포 + 나라별 단계 칩(클릭하면 해당 나라로 이동)만 06 카드로 보여 줍니다.
     점검은 나라 × 1~6단계별로 따로 저장합니다(churches[].stageChecks). */
  const GROWTH_CRITERIA = window.GROWTH_CRITERIA || [];
  const GROWTH_ITEMS = window.GROWTH_STAGE_ITEMS || [];
  const STAGE_MAX = window.GROWTH_STAGES || 6;
  let critOpen = false;   // 1~6단계 공식 기준표 펼침 상태

  /* --- 공식 1~6단계 기준 (js/store.js GROWTH_CRITERIA) --- */
  function critOf(n) {
    for (let i = 0; i < GROWTH_CRITERIA.length; i++) {
      if (GROWTH_CRITERIA[i].n === n) return GROWTH_CRITERIA[i];
    }
    return null;
  }
  /* 원문 그대로 한 줄 — 지역 · 성도 300명 이상 · 재정 지원 · 사명자 체계(담임, 행정서무, …) */
  function critLine(cr) {
    if (!cr) return '';
    const out = [cr.kind, '성도 ' + cr.saints + '명 ' + cr.mode];
    if (cr.finance) out.push(cr.finance);
    if (cr.roles.length) out.push('사명자 체계(' + cr.roles.join(', ') + ')');
    cr.systems.forEach(function (s) { out.push(s); });
    return out.join(' · ');
  }
  function itemsOf(n) {
    for (let i = 0; i < GROWTH_ITEMS.length; i++) {
      if (GROWTH_ITEMS[i].n === n) return GROWTH_ITEMS[i].items;
    }
    return [];
  }
  function stageOf(c) {
    const n = Number(c && c.stage);
    return (n >= 1 && n <= STAGE_MAX) ? Math.round(n) : 1;
  }
  /* 나라 × 단계별 점검 상태 — 저장분을 항상 6단계 × 항목 전부 채운 형태로 돌려줍니다 */
  function stageChecksOf(c) {
    const src = (c && c.stageChecks) || {};
    const out = {};
    GROWTH_ITEMS.forEach(function (g) {
      const row = (src[g.n] && typeof src[g.n] === 'object') ? src[g.n] : {};
      const o = {};
      g.items.forEach(function (it) { o[it.k] = row[it.k] === true; });
      out[g.n] = o;
    });
    return out;
  }
  function doneOf(c, n) {
    const sc = stageChecksOf(c)[n] || {};
    return itemsOf(n).filter(function (it) { return sc[it.k]; }).length;
  }
  function stageAvg(list) {
    if (!list.length) return 0;
    const s = list.reduce(function (a, c) { return a + stageOf(c); }, 0);
    return s / list.length;
  }
  function stageSummary(cr) {
    if (!cr) return '';
    return [cr.kind, '성도 ' + cr.saints + '명 ' + cr.mode, cr.finance]
      .filter(Boolean).join(' · ');
  }

  /* --- 성장 단계 패널: 왼쪽 현재 단계 + 1~6단계 선택 · 오른쪽 그 단계의 점검사항 체크 --- */
  function growthPanel(c) {
    if (!c) return '';
    const cur = stageOf(c);
    const editable = canEditNow();
    const cr = critOf(cur);
    const sc = stageChecksOf(c)[cur] || {};
    const items = itemsOf(cur);
    const done = items.filter(function (it) { return sc[it.k]; }).length;
    const pct = items.length ? Math.round((done / items.length) * 100) : 0;

    const picks = GROWTH_CRITERIA.map(function (x) {
      const st = x.n < cur ? ' is-done' : (x.n === cur ? ' is-now' : ' is-todo');
      const ck = x.n < cur
        ? '<svg class="gpick__ck" aria-hidden="true"><use href="#i-check"/></svg>'
        : '';
      return '<button type="button" class="gpick' + st + '" data-stage-set="' + x.n + '"' +
        (editable ? '' : ' aria-disabled="true"') +
        ' aria-pressed="' + (x.n === cur ? 'true' : 'false') + '"' +
        ' title="' + esc(x.n + '단계 · ' + critLine(x)) +
        (editable ? ' — 누르면 이 단계로 저장' : ' — 열람 전용') + '">' +
        '<span class="gpick__n">' + x.n + '단계' + ck + '</span>' +
        '<span class="gpick__c">' + x.saints + '명 ' + x.mode + '</span>' +
        '</button>';
    }).join('');

    const rows = items.map(function (it) {
      const on = !!sc[it.k];
      return '<button type="button" class="gitem' + (on ? ' is-done' : '') + '" data-stage-check="' + it.k + '"' +
        (editable ? '' : ' aria-disabled="true"') +
        ' aria-pressed="' + (on ? 'true' : 'false') + '"' +
        ' title="' + esc(it.label) + (editable ? ' — 눌러서 완료/미완료' : ' — 열람 전용') + '">' +
        '<span class="gitem__bx" aria-hidden="true"><svg><use href="#i-check"/></svg></span>' +
        '<span class="gitem__k">' + esc(it.label) + '</span>' +
        '<span class="gitem__s">' + (on ? '완료' : '미완료') + '</span>' +
        '</button>';
    }).join('');

    return '<div class="gpanel">' +
      '<div class="gpanel__side">' +
        '<p class="gside__lb">현재 단계</p>' +
        '<div class="gside__big"><b>' + cur + '</b><span>단계</span></div>' +
        '<p class="gside__sum">' + esc(stageSummary(cr)) + '</p>' +
        '<div class="gside__prog">' +
          '<span class="gside__bar"><i style="width:' + pct + '%"></i></span>' +
          '<b>' + done + '<em>/' + items.length + '</em></b>' +
        '</div>' +
        '<div class="gpicks">' + picks + '</div>' +
      '</div>' +
      '<div class="gpanel__main">' +
        '<div class="gpanel__hd"><b>' + cur + '단계 점검사항</b>' +
          '<span>' + (editable
            ? '항목을 누르면 완료/미완료로 바로 저장됩니다.'
            : '이 해외교회는 열람 전용이라 체크할 수 없습니다.') + '</span></div>' +
        '<div class="gitems' + (editable ? ' is-live' : '') + '">' + rows + '</div>' +
        '<p class="gpanel__foot"><b>' + STAGE_MAX + '단계</b>는 본부 교회 수준 · 최종 단계입니다.' +
          (editable ? ' 단계를 누르면 그 단계가 현재 단계로 저장됩니다.' : '') + '</p>' +
      '</div>' +
      '</div>';
  }

  function cardGrowth(list) {
    // 나라별 화면에서는 나라 카드(지도 옆) 안으로 올라갔으므로 06 카드를 두지 않습니다.
    if (state.view !== 'all') return '';
    const badge = '<span class="chip">' + fmt(list.length) + '곳 · 평균 ' + stageAvg(list).toFixed(1) + '단계</span>';
    return '' +
      '<article class="card c6">' +
      '<div class="card__head"><span class="card__no">06</span>' +
      '<span class="card__title">교회 성장 단계</span>' +
      '<span class="card__tools">' + badge + '</span></div>' +
      growthAll(list) +
      '</article>';
  }

  /* --- 1~6단계 공식 기준표 (접었다 펴는 표) --- */
  function critTable(cur) {
    if (!GROWTH_CRITERIA.length) return '';
    const head = '<div class="g6tab__hd">' +
      '<span>단계</span><span>구분</span><span>성도</span><span>재정</span>' +
      '<span>사명자 체계</span><span>시스템 · 개척</span></div>';
    const rows = GROWTH_CRITERIA.map(function (cr) {
      const cls = (cur && cr.n === cur) ? ' is-now' : ((cur && cr.n === cur + 1) ? ' is-next' : '');
      const mark = (cur && cr.n === cur) ? '<em>현재</em>' : ((cur && cr.n === cur + 1) ? '<em>다음</em>' : '');
      return '<div class="g6tab__row' + cls + '">' +
        '<span class="g6tab__n">' + cr.n + mark + '</span>' +
        '<span class="g6tab__c g6tab__kind">' + esc(cr.kind) + '</span>' +
        '<span class="g6tab__c">' + cr.saints + '명 ' + cr.mode + '</span>' +
        '<span class="g6tab__c' + (cr.finance ? '' : ' is-none') + '"><i class="g6tab__lbl">재정</i>' + (cr.finance || '—') + '</span>' +
        '<span class="g6tab__c g6tab__roles"><i class="g6tab__lbl">사명자 체계</i>' +
          (cr.roles.length ? cr.roles.map(esc).join(' · ') : '—') + '</span>' +
        '<span class="g6tab__c g6tab__sys"><i class="g6tab__lbl">시스템 · 개척</i>' +
          (cr.systems.length ? cr.systems.map(esc).join(' · ') : '—') + '</span>' +
        '</div>';
    }).join('');
    return '<div class="g6tabw">' +
      '<button type="button" class="g6tab__tg" data-crit-toggle aria-expanded="' + (critOpen ? 'true' : 'false') + '" aria-controls="g6tab">' +
        '<b>1~6단계 공식 기준표</b>' +
        '<span>단계마다 필요한 조건을 나란히 비교합니다.</span>' +
        '<svg class="g6tab__chev" aria-hidden="true"><use href="#i-chev-down"/></svg>' +
      '</button>' +
      '<div class="g6tab" id="g6tab"' + (critOpen ? '' : ' hidden') + '>' + head + rows + '</div>' +
      '</div>';
  }

  /* --- 단계·점검 저장 --- */
  async function setStage(step) {
    const cid = state.view;
    if (cid === 'all') { toast('전체 보기에서는 바꿀 수 없습니다. 왼쪽에서 해외교회를 선택해 주세요.', 'warn'); return; }
    if (!Auth.canEdit(cid)) { toast(currentRole().name + '는 이 해외교회의 단계를 바꿀 수 없습니다.', 'warn'); return; }
    const c = churchById(cid);
    if (!c) return;
    if (stageOf(c) === step) return;
    await Store.commit(function (d) {
      const ch = d.churches.filter(function (x) { return x.id === cid; })[0];
      if (!ch) return;
      ch.stage = step;
      d.meta.updatedAt = new Date().toISOString();
    });
    S = Store.get();
    renderPage();
    toast(step + '단계로 저장했습니다. 오른쪽에 ' + step + '단계 점검사항이 나옵니다.');
  }

  /* 지금 단계의 점검 항목 하나를 완료/미완료로 저장 */
  async function toggleStageCheck(key) {
    const cid = state.view;
    if (cid === 'all') { toast('전체 보기에서는 바꿀 수 없습니다. 왼쪽에서 해외교회를 선택해 주세요.', 'warn'); return; }
    if (!Auth.canEdit(cid)) { toast(currentRole().name + '는 이 해외교회의 점검사항을 바꿀 수 없습니다.', 'warn'); return; }
    const c = churchById(cid);
    if (!c) return;
    const cur = stageOf(c);
    const item = itemsOf(cur).filter(function (x) { return x.k === key; })[0];
    if (!item) return;
    const now = stageChecksOf(c)[cur][key] === true;
    await Store.commit(function (d) {
      const ch = d.churches.filter(function (x) { return x.id === cid; })[0];
      if (!ch) return;
      ch.stageChecks = stageChecksOf(ch);
      ch.stageChecks[cur][key] = !now;
      d.meta.updatedAt = new Date().toISOString();
    });
    S = Store.get();
    renderPage();
    toast(cur + '단계 · ' + item.label + ' — ' + (!now ? '완료' : '미완료') + '로 저장했습니다.');
  }

  /* --- 전체 통합 현황: 단계별 분포 + 나라별 단계 칩 --- */
  function growthAll(list) {
    const counts = [];
    for (let i = 0; i < STAGE_MAX; i++) counts.push(0);
    list.forEach(function (c) { counts[stageOf(c) - 1]++; });
    const max = Math.max.apply(null, counts.concat([1]));

    const dist = counts.map(function (n, i) {
      const pct = max ? (n / max) * 100 : 0;
      return '<div class="gdist">' +
        '<span class="gdist__k">' + (i + 1) + '단계</span>' +
        '<b class="gdist__v' + (n ? '' : ' is-zero') + '">' + n + '<em>곳</em></b>' +
        '<span class="gdist__bar"><i style="width:' + pct.toFixed(1) + '%"></i></span>' +
        '</div>';
    }).join('');

    const sorted = list.slice().sort(function (a, b) {
      return stageOf(b) - stageOf(a) || (a.order || 0) - (b.order || 0);
    });
    const chips = sorted.map(function (c) {
      const k = kindOf(c);
      return '<button type="button" class="gchip" data-grow-go="' + esc(c.id) + '" title="' + esc(c.name) +
        ' 현황으로 이동">' +
        '<i class="gchip__dot gchip__dot--' + k + '"></i>' +
        '<span>' + esc(c.name) + '</span>' +
        '<b>' + stageOf(c) + '단계</b></button>';
    }).join('');

    return '<div class="g6__sech g6__sech--top"><b>단계별 분포</b><span>' + fmt(list.length) + '곳 중 몇 곳이 어느 단계에 있는지 보여 줍니다.</span></div>' +
      '<div class="g6dist">' + dist + '</div>' +
      '<div class="g6__sec">' +
        '<div class="g6__sech"><b>나라별 현재 단계</b><span>칩을 누르면 해당 현황으로 이동합니다.</span></div>' +
        '<div class="g6chips">' + chips + '</div>' +
      '</div>' +
      '<div class="g6__sec">' + critTable(null, true) + '</div>';
  }

  /* ============================================================
     세계지도
     ============================================================ */
  /* 본부 위치 참고 마커 — 해외 집계(교회·지역 10곳 합계)에는 포함되지 않습니다. */
  const HOME_MARK = { name: '대한민국(안드레)', lat: 35.1796, lng: 129.0756 };

  function mapMarkers() {
    return S.churches.map(function (c) {
      const r = recOf(c.id, state.week);
      const att = r ? Number(r.att || 0) : 0;
      const present = r ? Number(r.present || 0) : 0;
      const leaders = r ? workersOf(r) : 0;
      return {
        id: c.id, name: c.name, kind: kindOf(c),
        lat: c.lat, lng: c.lng,
        att: att, present: present, leaders: leaders,
        rate: att ? (present / att) * 100 : 0,
        hasData: !!r
      };
    });
  }

  function canHover() {
    return !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  }

  function renderMap() {
    const card = $('#mapCard');
    if (!card) return;
    hideMapTip();
    if (state.view !== 'all' || !window.WorldMap || !WorldMap.ready()) { card.hidden = true; return; }
    card.hidden = false;

    const marks = mapMarkers();
    const withPos = marks.filter(function (m) { return m.lat != null && m.lng != null; });
    const inner = $('#mapInner');
    const width = Math.max(300, Math.round(inner.clientWidth || card.clientWidth || 900));

    $('#wmView').innerHTML = WorldMap.html({ churches: withPos, width: width, activeId: state.focusId, home: HOME_MARK });
    // 지도 폭이 좁으면(focus 모드) 라벨 대신 하단 칩 목록을 함께 보여 준다
    card.classList.toggle('is-compact', width < 760);

    const counts = { church: 0, region: 0 };
    marks.forEach(function (m) { counts[m.kind]++; });
    const total = agg(S.churches, state.week);

    $('#mapSub').textContent = kindSummary(counts) + ' · ' + weekLabel(state.week) + ' 기준 · 재적 ' + fmt(total.att) + '명';

    let legend = '';
    ['church', 'region'].forEach(function (k) {
      if (!counts[k]) return;
      legend += '<span class="mleg mleg--' + k + '"><i></i>' + KIND_META[k].label + ' <b>' + counts[k] + '</b></span>';
    });
    $('#mapLegend').innerHTML = legend;

    $('#mapStatusLegend').innerHTML =
      '<span class="sleg sleg--k">라벨 점 = 출석률</span>' +
      '<span class="sleg"><i style="background:#0891B2"></i>85% 이상</span>' +
      '<span class="sleg"><i style="background:#d97706"></i>70~85%</span>' +
      '<span class="sleg"><i style="background:#d1495b"></i>70% 미만</span>' +
      '<span class="sleg"><i class="sleg__none"></i>미집계</span>' +
      '<span class="sleg sleg--home"><i class="sleg__home"></i>대한민국(안드레) · 집계 제외</span>';

    let hint = (canHover() && window.innerWidth > 760)
      ? '마커에 마우스를 올리면 요약이, 누르면 해당 현황으로 이동합니다.'
      : '마커를 탭하면 요약이 뜨고, 「상세 보기」로 해당 현황으로 이동합니다.';
    if (withPos.length < marks.length) hint += ' 위치 미지정 ' + (marks.length - withPos.length) + '곳은 지도에 표시되지 않습니다.';
    hint += ' 별표(★)는 대한민국(안드레) 위치 참고 표시로, 해외 10곳 집계에는 들어가지 않습니다.';
    $('#mapHint').textContent = hint;

    state.focusId = null;

    $('#mapChips').innerHTML = marks.map(function (m) {
      const meta = KIND_META[m.kind];
      return '<button type="button" class="wmchip" data-map-go="' + esc(m.id) + '">' +
        '<i class="wmchip__ic wmchip__ic--' + m.kind + '" style="background:' + meta.color + '"></i>' +
        '<span>' + esc(m.name) + '</span>' +
        '<b>' + (m.hasData ? fmt(m.att) : '–') + '</b></button>';
    }).join('');
  }

  function mapTipHTML(m) {
    const meta = KIND_META[m.kind];
    const st = WorldMap.statusOf(m.rate, m.hasData);
    return '<div class="wmtip__top">' +
      '<i class="wmtip__pin" style="background:' + meta.color + '"></i>' +
      '<b>' + esc(m.name) + '</b><em>' + meta.label + '</em>' +
      '<button type="button" class="wmtip__x" data-tip-close aria-label="닫기"><svg><use href="#i-close"/></svg></button>' +
      '</div>' +
      '<div class="wmtip__rows">' +
      '<span><em>재적</em><b>' + (m.hasData ? fmt(m.att) + '명' : '–') + '</b></span>' +
      '<span><em>출석률</em><b>' + (m.hasData ? m.rate.toFixed(1) + '%' : '–') + '</b></span>' +
      '<span><em>사명자</em><b>' + (m.hasData ? fmt(m.leaders) + '명' : '–') + '</b></span>' +
      '</div>' +
      '<div class="wmtip__foot">' +
      '<span class="wmtip__state" style="color:' + st.color + '"><i style="background:' + st.color + '"></i>' + st.label + '</span>' +
      '<button type="button" class="wmtip__go" data-map-go="' + esc(m.id) + '">상세 보기<svg><use href="#i-chev-right"/></svg></button>' +
      '</div>';
  }

  function showMapTip(id, anchorEl) {
    const tip = $('#wmTip'), inner = $('#mapInner');
    if (!tip || !inner) return;
    if (state.tipId === id && !tip.hidden) return;
    const m = mapMarkers().filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    tip.innerHTML = mapTipHTML(m);
    tip.hidden = false;
    tip.style.visibility = 'hidden';
    state.tipId = id;

    const svgHost = $('#wmView');
    const marker = svgHost ? svgHost.querySelector('.wm-m[data-map-id="' + id.replace(/"/g, '\\"') + '"]') : null;
    const dot = (marker && marker.querySelector('.wm-m__dot')) || anchorEl;
    const ir = inner.getBoundingClientRect(), dr = dot.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const cx = dr.left - ir.left + dr.width / 2;
    const cy = dr.top - ir.top + dr.height / 2;
    let x = cx + 14, y = cy - th / 2;
    if (x + tw > inner.clientWidth - 6) x = cx - tw - 14;
    x = Math.max(6, Math.min(x, inner.clientWidth - tw - 6));
    y = Math.max(6, Math.min(y, inner.clientHeight - th - 6));
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
    tip.style.visibility = '';
    tip.classList.add('is-on');
  }

  function hideMapTip() {
    const tip = $('#wmTip');
    state.tipId = null;
    if (!tip) return;
    tip.classList.remove('is-on');
    tip.hidden = true;
  }

  function goToView(id) {
    if (!id) return;
    hideMapTip();
    selectView(id);
    state.focusId = null;
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    $('#appView').classList.remove('navopen');
  }

  /* ============================================================
     로그인
     ============================================================ */
  function bindLogin() {
    const form = $('#loginForm');
    const err = $('#loginError');
    const btn = $('#loginSubmit');

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      err.hidden = true;
      const id = $('#loginId').value;
      const pw = $('#loginPw').value;
      if (!id.trim()) { showErr('이메일 또는 아이디를 입력해 주세요.'); return; }
      btn.disabled = true; btn.textContent = '확인 중…';
      try {
        await Auth.signIn({ id: id, password: pw });
        enterApp();
      } catch (ex) {
        showErr(ex.message || '로그인에 실패했습니다.');
      } finally {
        btn.disabled = false; btn.textContent = '로그인';
      }
    });

    function showErr(msg) {
      err.textContent = msg;
      err.hidden = false;
    }

    $$('[data-demo]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const role = b.getAttribute('data-demo');
        $$('[data-demo]').forEach(function (x) { x.disabled = true; });
        try {
          await Auth.signIn({ roleId: role });
          enterApp();
        } catch (ex) {
          showErr(ex.message || '로그인에 실패했습니다.');
          $$('[data-demo]').forEach(function (x) { x.disabled = false; });
        }
      });
    });

    $('#pwToggle').addEventListener('click', function () {
      const input = $('#loginPw');
      const on = input.type === 'password';
      input.type = on ? 'text' : 'password';
      this.setAttribute('aria-pressed', on ? 'true' : 'false');
      this.setAttribute('aria-label', on ? '비밀번호 숨기기' : '비밀번호 표시');
      this.querySelector('use').setAttribute('href', on ? '#i-eye-off' : '#i-eye');
    });

    $('#findPw').addEventListener('click', function () {
      toast('시안 버전에서는 비밀번호 찾기를 제공하지 않습니다. 본부 관리자에게 문의해 주세요.', 'warn');
    });
  }

  function showLogin() {
    document.body.classList.remove('editmode');
    $('#appView').hidden = true;
    $('#loginView').hidden = false;
    $('#loginPw').value = '';
    $('#loginError').hidden = true;
  }

  function enterApp() {
    state.session = Auth.current();
    $('#loginView').hidden = true;
    $('#appView').hidden = false;
    const role = state.session || {};
    $('#userName').textContent = role.name || '관리자';
    $('#userRole').textContent = role.roleLabel || '';
    $('#userAvatar').textContent = role.short || '관';
    if (!state.week || S.weeks.indexOf(state.week) === -1) {
      state.week = S.weeks[S.weeks.length - 1] || null;
    }
    state.view = 'all';
    state.editing = false;
    renderAll();
    if (window.innerWidth < 1024) $('#appView').classList.remove('navopen');
  }

  /* ============================================================
     이벤트
     ============================================================ */
  function bindChrome() {
    $('#logoutBtn').addEventListener('click', function () {
      Auth.signOut();
      state.session = null;
      state.editing = false;
      showLogin();
    });

    $('#menuBtn').addEventListener('click', function () {
      $('#appView').classList.toggle('navopen');
    });
    $('#scrim').addEventListener('click', function () {
      $('#appView').classList.remove('navopen');
    });

    $('#churchNav').addEventListener('click', function (e) {
      const item = e.target.closest('[data-view]');
      if (!item) return;
      selectView(item.getAttribute('data-view'));
      $('#appView').classList.remove('navopen');
    });

    $('#weekSelect').addEventListener('change', function (e) {
      state.week = e.target.value;
      renderAll();
    });
    $('#prevWeek').addEventListener('click', function () {
      const i = S.weeks.indexOf(state.week);
      if (i > 0) { state.week = S.weeks[i - 1]; renderAll(); }
    });
    $('#nextWeek').addEventListener('click', function () {
      const i = S.weeks.indexOf(state.week);
      if (i >= 0 && i < S.weeks.length - 1) { state.week = S.weeks[i + 1]; renderAll(); }
    });

    $('#editBtn').addEventListener('click', toggleEdit);
    $('#uploadBtn').addEventListener('click', openUpload);
    $('#addChurchBtn').addEventListener('click', openAdd);
    $('#resetBtn').addEventListener('click', resetDemo);

    $('#addForm').addEventListener('submit', submitAddChurch);

    const addPlace = $('#addPlace');
    if (addPlace) {
      addPlace.addEventListener('change', function () {
        const opt = addPlace.options[addPlace.selectedIndex];
        const rg = opt && opt.getAttribute('data-region');
        if (rg) $('#addRegion').value = rg;
        const hint = $('#addPlaceHint');
        if (hint) hint.textContent = addPlace.value === ''
          ? '위치를 고르지 않으면 선택한 지역의 대표 위치에 표시됩니다.'
          : '선택한 국가·도시 위치에 세계지도 마커가 표시됩니다.';
      });
    }

    /* 세계지도 인터랙션 (다시 그려져도 동작하도록 위임) */
    let pointerDownAt = 0;

    /* 핀이 밀집한 구간(모바일 확대 뷰 등)에서 투명 클릭 영역이 겹칠 때,
       누른 지점에서 가장 가까운 핀을 고른다. */
    function nearestMarkerId(cx, cy) {
      let best = null, bestD = Infinity;
      $$('#wmView .wm-m').forEach(function (g) {
        const dot = g.querySelector('.wm-m__dot');
        if (!dot) return;
        const r = dot.getBoundingClientRect();
        const d = Math.hypot(cx - (r.left + r.width / 2), cy - (r.top + r.height / 2));
        if (d < bestD) { bestD = d; best = g.getAttribute('data-map-id'); }
      });
      return best;
    }

    const mapInner = $('#mapInner');
    if (mapInner) {
      mapInner.addEventListener('click', function (e) {
        if (e.target.closest('[data-tip-close]')) { hideMapTip(); return; }
        const go = e.target.closest('[data-map-go]');
        if (go) { goToView(go.getAttribute('data-map-go')); return; }
        if (e.target.closest('.wm__tip')) return;
        const mk = e.target.closest('[data-map-id]');
        if (!mk) { hideMapTip(); return; }
        let id = mk.getAttribute('data-map-id');
        if (e.target.closest('.wm-m')) id = nearestMarkerId(e.clientX, e.clientY) || id;
        if (canHover()) goToView(id);
        else if (state.tipId === id) hideMapTip();
        else showMapTip(id, mk);
      });
      mapInner.addEventListener('pointerover', function (e) {
        if (!canHover()) return;
        // 라벨 칩은 클릭 대상이므로 호버 툴팁을 띄우지 않는다(첫 클릭을 툴팁이 가로채지 않도록)
        const g = e.target.closest('.wm-m');
        if (!g) return;
        const id = nearestMarkerId(e.clientX, e.clientY) || g.getAttribute('data-map-id');
        showMapTip(id, g);
      });
      mapInner.addEventListener('pointerleave', function () {
        if (canHover()) hideMapTip();
      });
      mapInner.addEventListener('pointerdown', function () { pointerDownAt = Date.now(); }, true);
      mapInner.addEventListener('focusin', function (e) {
        // 터치·마우스로 인한 포커스는 클릭 처리에 맡기고, 키보드 포커스만 툴팁을 연다
        if (Date.now() - pointerDownAt < 700) return;
        const mk = e.target.closest('[data-map-id]');
        if (mk) showMapTip(mk.getAttribute('data-map-id'), mk);
      });
      mapInner.addEventListener('focusout', function (e) {
        const to = e.relatedTarget;
        if (to && mapInner.contains(to)) return;
        hideMapTip();
      });
      mapInner.addEventListener('keydown', function (e) {
        const mk = e.target.closest('[data-map-id]');
        if (!mk) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goToView(mk.getAttribute('data-map-id')); }
        if (e.key === 'Escape') hideMapTip();
      });
    }
    const mapChips = $('#mapChips');
    if (mapChips) {
      mapChips.addEventListener('click', function (e) {
        const go = e.target.closest('[data-map-go]');
        if (go) goToView(go.getAttribute('data-map-go'));
      });
    }

    /* 06 교회 성장 단계 — 단계 변경 · 단계별 점검 체크 · 전체 보기에서 나라 이동 */
    $('#grid').addEventListener('click', function (e) {
      const st = e.target.closest('[data-stage-set]');
      if (st) { setStage(Number(st.getAttribute('data-stage-set'))); return; }
      const ck = e.target.closest('[data-stage-check]');
      if (ck) { toggleStageCheck(ck.getAttribute('data-stage-check')); return; }
      const go = e.target.closest('[data-grow-go]');
      if (go) { goToView(go.getAttribute('data-grow-go')); return; }
    });

    /* 나라 카드(지도 옆)의 성장 단계 패널 · 기준표 접기/펴기 */
    $('#countryCard').addEventListener('click', function (e) {
      const st = e.target.closest('[data-stage-set]');
      if (st) { setStage(Number(st.getAttribute('data-stage-set'))); return; }
      const ck = e.target.closest('[data-stage-check]');
      if (ck) { toggleStageCheck(ck.getAttribute('data-stage-check')); }
    });

    document.addEventListener('click', function (e) {
      const tg = e.target.closest('[data-crit-toggle]');
      if (tg) {
        critOpen = tg.getAttribute('aria-expanded') !== 'true';
        tg.setAttribute('aria-expanded', critOpen ? 'true' : 'false');
        const panel = document.getElementById('g6tab');
        if (panel) panel.hidden = !critOpen;
        return;
      }
      if (e.target.closest('[data-map-zoom]')) { openMapZoom(); return; }
      const box = e.target.closest('.cstat__box');
      if (box) {
        const sp = box.querySelector('.edit--info');
        if (sp) { startEditInfo(sp); return; }
      }
      const edit = e.target.closest('.edit');
      if (edit && state.editing) {
        if (edit.getAttribute('data-i')) startEditInfo(edit);
        else startEdit(edit);
      }
    });

    document.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-map-zoom]')) {
        e.preventDefault();
        openMapZoom();
        return;
      }
      if (e.key === 'Escape') {
        const open = $$('.modal').filter(function (m) { return !m.hidden; }).pop();
        if (open) closeModal(open);
      }
    });

    let rt = null;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () {
        if (!$('#appView').hidden) renderPage();
      }, 180);
    });
  }

  function selectView(id) {
    state.view = id;
    if (state.editing && !canEditNow()) {
      state.editing = false;
      if (id !== 'all') toast('이 해외교회는 수정 권한이 없어 열람 모드로 전환했습니다.', 'warn');
    }
    renderAll();
  }

  function toggleEdit() {
    if (!state.editing) {
      if (state.view === 'all') {
        toast('전체 보기는 합계라 수정할 수 없습니다. 왼쪽에서 해외교회를 먼저 선택해 주세요.', 'warn');
        return;
      }
      if (!Auth.canEdit(state.view)) {
        toast(currentRole().name + '는 ' + (churchById(state.view) || {}).name + ' 현황을 수정할 수 없습니다. (열람 전용)', 'warn');
        return;
      }
      state.editing = true;
      renderAll();
      toast('직접 수정 모드입니다. 카드의 숫자를 눌러 고치세요.');
    } else {
      state.editing = false;
      renderAll();
      toast('수정 모드를 종료했습니다.');
    }
  }

  /* ---------- 인라인 수정 ---------- */
  function startEdit(el) {
    if (el.querySelector('input')) return;
    if (!canEditNow()) {
      toast(state.view === 'all'
        ? '전체 보기에서는 수정할 수 없습니다. 해외교회를 선택해 주세요.'
        : currentRole().name + '는 이 해외교회를 수정할 수 없습니다.', 'warn');
      return;
    }
    const field = el.getAttribute('data-f');
    if (!field) return;
    const monthMode = el.getAttribute('data-m') === '1';
    const cid = state.view;
    const rec = recOf(cid, state.week) || Store.blankRecord();
    const raw = monthMode ? monthFieldOf(cid, field, state.week) : Number(rec[field] || 0);
    const input = document.createElement('input');
    input.className = 'num-input';
    input.type = 'text';
    input.inputMode = 'numeric';
    input.value = String(raw);
    input.style.width = Math.max(52, Math.min(170, String(raw).length * 9 + 22)) + 'px';

    el.textContent = '';
    el.appendChild(input);
    input.focus();
    input.select();

    let done = false;
    function finish(save) {
      if (done) return;
      done = true;
      if (save) {
        const v = Math.max(0, Math.round(Number(String(input.value).replace(/[^\d.-]/g, '')) || 0));
        if (v !== raw) { saveField(field, v, monthMode); return; }
      }
      renderPage();
    }
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
      else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
      else if (ev.key === 'Tab') { finish(true); }
    });
    input.addEventListener('blur', function () { finish(true); });
  }

  async function saveField(field, value, monthMode) {
    const cid = state.view;
    await Store.commit(function (d) {
      d.records[cid] = d.records[cid] || {};
      d.meta.updatedAt = new Date().toISOString();
      if (monthMode) {
        /* 월 누적값 수정: 입금·출금은 그 달 주차들에 차이를 나눠 담고, 잔액 계열은 그 달 마지막 주차에 저장 */
        const weeks = monthWeeksUpTo(state.week);
        const sumField = (field === 'income' || field === 'expense');
        const target = sumField ? state.week : (weeks[weeks.length - 1] || state.week);
        if (sumField) {
          let delta = value - weeks.reduce(function (s, w) {
            const r = d.records[cid][w];
            return s + (r ? Number(r[field] || 0) : 0);
          }, 0);
          /* 선택 주차부터 앞 주차로 차이를 나눠 담아 월 합계가 입력값과 정확히 맞게 한다 */
          weeks.slice().reverse().forEach(function (w) {
            if (!delta) return;
            const r = Object.assign(Store.blankRecord(), d.records[cid][w] || {});
            const now = Number(r[field] || 0);
            if (delta > 0) { r[field] = now + delta; delta = 0; }
            else {
              const take = Math.min(now, -delta);
              r[field] = now - take;
              delta += take;
            }
            d.records[cid][w] = r;
          });
          recalcMonth(d, cid);
          return;
        }
        const base = Object.assign(Store.blankRecord(), d.records[cid][target] || {});
        base[field] = value;
        d.records[cid][target] = base;
        recalcMonth(d, cid);
        return;
      }
      const base = Object.assign(Store.blankRecord(), d.records[cid][state.week] || {});
      base[field] = value;
      d.records[cid][state.week] = base;
    });
    S = Store.get();
    renderPage();
    toast('저장했습니다. 모든 담당자 화면에 반영됩니다.');
  }

  /* ---------- 나라 프로필 수치 인라인 수정 (담당 교회·모임방·센터) ---------- */
  function startEditInfo(el) {
    if (el.querySelector('input')) return;
    if (!canEditNow()) {
      toast(state.view === 'all'
        ? '전체 보기에서는 수정할 수 없습니다. 해외교회를 선택해 주세요.'
        : currentRole().name + '는 이 해외교회를 수정할 수 없습니다.', 'warn');
      return;
    }
    const key = el.getAttribute('data-i');
    const c = churchById(state.view);
    if (!key || !c) return;
    const raw = Math.max(0, Math.round(Number((c.info || {})[key]) || 0));

    const input = document.createElement('input');
    input.className = 'num-input';
    input.type = 'text';
    input.inputMode = 'numeric';
    input.value = String(raw);
    input.style.width = '58px';

    el.textContent = '';
    el.appendChild(input);
    input.focus();
    input.select();

    let done = false;
    function finish(save) {
      if (done) return;
      done = true;
      if (save) {
        const v = Math.max(0, Math.round(Number(String(input.value).replace(/[^\d.-]/g, '')) || 0));
        if (v !== raw) { saveInfo(key, v); return; }
      }
      renderPage();
    }
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
      else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
      else if (ev.key === 'Tab') { finish(true); }
    });
    input.addEventListener('blur', function () { finish(true); });
  }

  async function saveInfo(field, value) {
    const cid = state.view;
    await Store.commit(function (d) {
      const ch = d.churches.filter(function (x) { return x.id === cid; })[0];
      if (!ch) return;
      ch.info = Object.assign({ churches: 0, rooms: 0, centers: 0 }, ch.info || {});
      ch.info[field] = value;
      d.meta.updatedAt = new Date().toISOString();
    });
    S = Store.get();
    renderPage();
    refreshMapModal();
    toast('저장했습니다. 부동산 현황에 바로 반영됩니다.');
  }

  /* ---------- 추가 모달: 지도 위치 목록 ---------- */
  const PLACES = [
    { g: '아시아', n: '인도 코임바토르', lat: 11.0168, lng: 76.9558 },
    { g: '아시아', n: '인도 뉴델리', lat: 28.61, lng: 77.21 },
    { g: '아시아', n: '인도 첸나이', lat: 13.08, lng: 80.27 },
    { g: '아시아', n: '인도 몸바이', lat: 19.08, lng: 72.88 },
    { g: '아시아', n: '태국 방콕', lat: 13.76, lng: 100.5 },
    { g: '아시아', n: '태국 치앙마이', lat: 18.79, lng: 98.99 },
    { g: '아시아', n: '베트남 하노이', lat: 21.03, lng: 105.85 },
    { g: '아시아', n: '베트남 호치민', lat: 10.82, lng: 106.63 },
    { g: '아시아', n: '미얀마 양곤', lat: 16.87, lng: 96.2 },
    { g: '아시아', n: '미얀마 만달레이', lat: 21.98, lng: 96.08 },
    { g: '아시아', n: '일본 오사카', lat: 34.69, lng: 135.5 },
    { g: '아시아', n: '일본 도쿄', lat: 35.68, lng: 139.69 },
    { g: '아시아', n: '필리핀 마닐라', lat: 14.6, lng: 120.98 },
    { g: '아시아', n: '캄보디아 프놈펜', lat: 11.55, lng: 104.92 },
    { g: '아시아', n: '라오스 비엔티안', lat: 17.97, lng: 102.63 },
    { g: '아시아', n: '인도네시아 자카르타', lat: -6.2, lng: 106.85 },
    { g: '아시아', n: '말레이시아 쿠알라룸푸르', lat: 3.14, lng: 101.69 },
    { g: '아시아', n: '싱가포르', lat: 1.35, lng: 103.82 },
    { g: '아시아', n: '중국 베이징', lat: 39.9, lng: 116.4 },
    { g: '아시아', n: '대만 타이베이', lat: 25.03, lng: 121.57 },
    { g: '아시아', n: '홍콩', lat: 22.32, lng: 114.17 },
    { g: '아시아', n: '몽골 울란바토르', lat: 47.89, lng: 106.91 },
    { g: '아시아', n: '네팔 카트만두', lat: 27.72, lng: 85.32 },
    { g: '아시아', n: '방글라데시 다카', lat: 23.81, lng: 90.41 },
    { g: '아시아', n: '파키스탄 이슬라마바드', lat: 33.68, lng: 73.05 },
    { g: '아시아', n: '스리랑카 콜롬보', lat: 6.93, lng: 79.86 },
    { g: '아시아', n: '카자흐스탄 알마티', lat: 43.24, lng: 76.89 },
    { g: '아시아', n: '우즈베키스탄 타슈켄트', lat: 41.3, lng: 69.24 },
    { g: '아시아', n: '키르기스스탄 비슈케크', lat: 42.87, lng: 74.6 },
    { g: '유럽', n: '독일 베를린', lat: 52.52, lng: 13.4 },
    { g: '유럽', n: '독일 프랑크푸르트', lat: 50.11, lng: 8.68 },
    { g: '유럽', n: '독일 에르푸르트', lat: 50.98, lng: 11.03 },
    { g: '유럽', n: '영국 런던', lat: 51.51, lng: -0.13 },
    { g: '유럽', n: '프랑스 파리', lat: 48.86, lng: 2.35 },
    { g: '유럽', n: '이탈리아 로마', lat: 41.9, lng: 12.5 },
    { g: '유럽', n: '스페인 마드리드', lat: 40.42, lng: -3.7 },
    { g: '유럽', n: '네덜란드 암스테르담', lat: 52.37, lng: 4.9 },
    { g: '유럽', n: '폴란드 바르샤바', lat: 52.23, lng: 21.01 },
    { g: '유럽', n: '우크라이나 키이우', lat: 50.45, lng: 30.52 },
    { g: '유럽', n: '러시아 모스크바', lat: 55.75, lng: 37.62 },
    { g: '유럽', n: '러시아 노보시비르스크', lat: 55.03, lng: 82.92 },
    { g: '유럽', n: '러시아 블라디보스토크', lat: 43.12, lng: 131.89 },
    { g: '유럽', n: '그리스 아테네', lat: 37.98, lng: 23.73 },
    { g: '아프리카', n: '카메룬 야운데', lat: 3.87, lng: 11.52 },
    { g: '아프리카', n: '나이지리아 라고스', lat: 6.52, lng: 3.38 },
    { g: '아프리카', n: '가나 아크라', lat: 5.6, lng: -0.19 },
    { g: '아프리카', n: '케냐 나이로비', lat: -1.29, lng: 36.82 },
    { g: '아프리카', n: '탄자니아 다르에스살람', lat: -6.79, lng: 39.21 },
    { g: '아프리카', n: '우간다 캄팔라', lat: 0.35, lng: 32.58 },
    { g: '아프리카', n: '르완다 키갈리', lat: -1.95, lng: 30.06 },
    { g: '아프리카', n: '부룬디 부줌부라', lat: -3.38, lng: 29.36 },
    { g: '아프리카', n: '에티오피아 아디스아바바', lat: 9.03, lng: 38.74 },
    { g: '아프리카', n: '남아프리카공화국 요하네스버그', lat: -26.2, lng: 28.05 },
    { g: '아프리카', n: '코트디부아르 아비장', lat: 5.36, lng: -4.01 },
    { g: '아프리카', n: '세네갈 다카르', lat: 14.72, lng: -17.47 },
    { g: '아프리카', n: '마다가스카르 안타나나리보', lat: -18.88, lng: 47.51 },
    { g: '아프리카', n: '이집트 카이로', lat: 30.04, lng: 31.24 },
    { g: '중동', n: '이스라엘 텔아비브', lat: 32.09, lng: 34.78 },
    { g: '중동', n: '요르단 암만', lat: 31.95, lng: 35.93 },
    { g: '중동', n: '아랍에미리트 두바이', lat: 25.2, lng: 55.27 },
    { g: '중동', n: '사우디아라비아 리야드', lat: 24.71, lng: 46.68 },
    { g: '중동', n: '이란 테헤란', lat: 35.69, lng: 51.39 },
    { g: '중동', n: '이라크 바그다드', lat: 33.31, lng: 44.37 },
    { g: '중동', n: '카타르 도하', lat: 25.29, lng: 51.53 },
    { g: '중동', n: '레바논 베이루트', lat: 33.89, lng: 35.5 },
    { g: '중남미', n: '브라질 상파울루', lat: -23.55, lng: -46.63 },
    { g: '중남미', n: '멕시코 멕시코시티', lat: 19.43, lng: -99.13 },
    { g: '중남미', n: '아르헨티나 부에노스아이레스', lat: -34.6, lng: -58.38 },
    { g: '중남미', n: '페루 리마', lat: -12.05, lng: -77.04 },
    { g: '중남미', n: '콜롬비아 보고타', lat: 4.71, lng: -74.07 },
    { g: '중남미', n: '칠레 산티아고', lat: -33.45, lng: -70.67 },
    { g: '중남미', n: '과테말라 과테말라시티', lat: 14.63, lng: -90.51 },
    { g: '중남미', n: '도미니카공화국 산토도밍고', lat: 18.49, lng: -69.93 },
    { g: '북미', n: '미국 로스앤젤레스', lat: 34.05, lng: -118.24 },
    { g: '북미', n: '미국 뉴욕', lat: 40.71, lng: -74.01 },
    { g: '북미', n: '미국 시카고', lat: 41.88, lng: -87.63 },
    { g: '북미', n: '캐나다 토론토', lat: 43.65, lng: -79.38 },
    { g: '오세아니아', n: '호주 시드니', lat: -33.87, lng: 151.21 },
    { g: '오세아니아', n: '뉴질랜드 오클랜드', lat: -36.85, lng: 174.76 },
    { g: '오세아니아', n: '괌', lat: 13.44, lng: 144.79 },
    { g: '오세아니아', n: '사이판', lat: 15.18, lng: 145.75 }
  ];

  const REGION_ANCHOR = {
    '아시아': { lat: 22, lng: 96 },
    '유럽': { lat: 50, lng: 15 },
    '아프리카': { lat: 5, lng: 20 },
    '중남미': { lat: -12, lng: -60 },
    '중동': { lat: 27, lng: 45 },
    '북미': { lat: 40, lng: -100 },
    '오세아니아': { lat: -25, lng: 140 },
    '기타': { lat: 20, lng: 30 }
  };

  function inferPlace(name) {
    const s = String(name || '').replace(/\s+/g, '');
    let best = null;
    PLACES.forEach(function (p) {
      p.n.split(' ').forEach(function (tok) {
        if (tok.length >= 2 && s.indexOf(tok) !== -1) {
          if (!best || tok.length > best.len) best = { p: p, len: tok.length };
        }
      });
    });
    return best ? best.p : null;
  }

  function placeOptions() {
    const groups = {};
    PLACES.forEach(function (p, i) { (groups[p.g] = groups[p.g] || []).push({ p: p, i: i }); });
    let html = '<option value="">— 위치 선택 안 함 (지역 기준으로 표시) —</option>';
    Object.keys(groups).forEach(function (g) {
      html += '<optgroup label="' + esc(g) + '">';
      groups[g].forEach(function (o) {
        html += '<option value="' + o.i + '" data-region="' + esc(g) + '">' + esc(o.p.n) + '</option>';
      });
      html += '</optgroup>';
    });
    return html;
  }

  /* ---------- 해외교회 / 지역 추가 ---------- */
  function openAdd() {
    if (!Auth.canAddChurch()) {
      toast('해외교회·지역 추가는 총괄 관리자만 할 수 있습니다.', 'warn');
      return;
    }
    $('#addName').value = '';
    $('#addPlace').innerHTML = placeOptions();
    $('#addPlace').value = '';
    const first = $$('input[name="addKind"]')[0];
    if (first) first.checked = true;
    $('#addRegion').value = '아시아';
    openModal('#addModal');
    setTimeout(function () { $('#addName').focus(); }, 60);
  }

  async function submitAddChurch(e) {
    e.preventDefault();
    const name = $('#addName').value.trim();
    const kindRadio = $$('input[name="addKind"]').filter(function (r) { return r.checked; })[0];
    const kind = kindRadio ? kindRadio.value : 'church';
    if (!name) { toast('이름을 입력해 주세요.', 'warn'); return; }
    if (S.churches.some(function (c) { return c.name === name; })) {
      toast('같은 이름의 해외교회·지역이 이미 있습니다.', 'warn');
      return;
    }

    let region = $('#addRegion').value;
    let lat = null, lng = null, place = '';
    const idx = $('#addPlace').value;
    if (idx !== '' && PLACES[Number(idx)]) {
      const p = PLACES[Number(idx)];
      lat = p.lat; lng = p.lng; place = p.n; region = p.g;
    } else {
      const a = REGION_ANCHOR[region] || REGION_ANCHOR['기타'];
      lat = a.lat; lng = a.lng; place = region + ' 기준';
    }

    const palette = ['#0891B2', '#8AEAF8', '#475569', '#d97706', '#0E7490', '#5FDDF2', '#64748b', '#b45309'];
    const id = 'ch_' + PortalParse.uid(name + Date.now()).slice(0, 8);
    await Store.commit(function (d) {
      d.churches.push({
        id: id,
        name: name,
        region: region,
        kind: kind,
        color: palette[d.churches.length % palette.length],
        lat: lat,
        lng: lng,
        place: place,
        order: d.churches.length
      });
      d.meta.updatedAt = new Date().toISOString();
    });
    S = Store.get();
    state.view = 'all';
    state.focusId = id;
    closeModal($('#addModal'));
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast((kind === 'region' ? '새 해외 지역을' : '새 해외교회를') + ' 추가했습니다. 세계지도의 새 마커를 눌러 확인하세요.');
  }

  /* ---------- 초기화 ---------- */
  async function resetDemo() {
    if (!window.confirm('데모 데이터를 처음 상태로 되돌릴까요?\n(해외 교회 5 · 해외 지역 5 = 10곳 · 4개 주차 / 직접 수정·업로드한 내용은 사라집니다)')) return;
    S = await Store.reset(window.PORTAL_SEED);
    state.view = 'all';
    state.editing = false;
    state.week = S.weeks[S.weeks.length - 1];
    renderAll();
    toast('데모 데이터로 초기화했습니다.');
  }

  /* ============================================================
     엑셀 업로드
     ============================================================ */
  function openUpload() {
    upload.file = null; upload.analysis = null; upload.kind = ''; upload.name = ''; upload.sheet = '';
    $('#uploadBody').innerHTML = uploadStep1();
    bindStep1();
    openModal('#uploadModal');
  }

  function permWarn() {
    const role = currentRole();
    if (role.scope === 'all') return '';
    const names = (role.scope || []).map(function (id) { const c = churchById(id); return c ? c.name : id; }).join(', ');
    return '<div class="upwarn"><svg><use href="#i-lock"/></svg><span><b>' + esc(role.name) + '</b> 권한으로 로그인했습니다. ' +
      esc(names) + ' 행만 반영되고 다른 해외교회 행은 건너뜁니다.</span></div>';
  }

  function uploadStep1() {
    return '' +
      '<div class="drop" id="dropZone" role="button" tabindex="0">' +
      '<span class="drop__ic"><svg><use href="#i-upload"/></svg></span>' +
      '<b>파일을 끌어다 놓거나 클릭해서 선택하세요</b>' +
      '<span>일자·교회명이 있으면 항목을 자동으로 맞춰 정리합니다.</span>' +
      '<div class="drop__types"><span class="dtype">.xlsx</span><span class="dtype">.csv</span><span class="dtype">최대 5MB</span></div>' +
      '</div>' +
      '<input type="file" id="fileInput" accept=".csv,.xlsx,.xls,.xlsm" hidden>' +
      '<div class="upload__meta"><span>주간 보고 양식이 없으신가요?</span>' +
      '<button type="button" id="tplBtn"><svg><use href="#i-download"/></svg>샘플 양식(.csv) 다운로드</button></div>' +
      permWarn();
  }

  function bindStep1() {
    const drop = $('#dropZone');
    const input = $('#fileInput');
    if (!drop) return;

    drop.addEventListener('click', function () { input.click(); });
    drop.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-over'); });
    });
    drop.addEventListener('drop', function (e) {
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleFile(f);
    });
    input.addEventListener('change', function (e) {
      const f = e.target.files && e.target.files[0];
      if (f) handleFile(f);
    });
    $('#tplBtn').addEventListener('click', downloadTemplate);
  }

  async function handleFile(file) {
    const body = $('#uploadBody');
    if (file.size > 5 * 1024 * 1024) {
      toast('5MB 이하 파일만 올릴 수 있습니다.', 'err');
      return;
    }
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['csv', 'xlsx', 'xls', 'xlsm'].indexOf(ext) === -1) {
      toast('CSV 또는 엑셀(.xlsx) 파일만 올릴 수 있습니다. (현재: .' + ext + ')', 'err');
      return;
    }
    body.innerHTML = '<div class="upload__empty">파일을 읽는 중입니다…<br><b>' + esc(file.name) + '</b></div>';
    try {
      const res = await PortalParse.read(file);
      const analysis = PortalParse.analyze(res.rows, S.churches);
      upload.file = file;
      upload.name = file.name;
      upload.kind = res.kind;
      upload.sheet = res.sheet || '';
      upload.analysis = analysis;
      if (analysis.error && !analysis.records.length) {
        body.innerHTML = '<div class="filebar"><svg><use href="#i-file"/></svg><b>' + esc(file.name) + '</b>' +
          '<button type="button" data-act="reset">다른 파일</button></div>' +
          '<div class="upwarn"><svg><use href="#i-alert"/></svg><span>' + esc(analysis.error) + '</span></div>' +
          '<div class="modal__foot"><button class="btn btn--ghost" type="button" data-close>닫기</button></div>';
        bindStep2Actions();
        return;
      }
      renderUploadStep2();
    } catch (ex) {
      console.error(ex);
      body.innerHTML = '<div class="upwarn"><svg><use href="#i-alert"/></svg><span>' + esc(ex.message || '파일을 읽지 못했습니다.') + '</span></div>' +
        '<div class="modal__foot"><button class="btn btn--ghost" type="button" data-close>닫기</button>' +
        '<button class="btn btn--primary" type="button" data-act="reset">다른 파일 올리기</button></div>';
      bindStep2Actions();
    }
  }

  function rowStatus(rec) {
    if (rec.duplicate) return 'skip';
    if (!rec.churchId) return 'new';
    if (!Auth.canEdit(rec.churchId)) return 'skip';
    const existing = recOf(rec.churchId, rec.date);
    if (!existing) return 'new';
    let diff = false;
    Object.keys(rec.data).forEach(function (k) {
      if (Number(existing[k] || 0) !== Number(rec.data[k] || 0)) diff = true;
    });
    return diff ? 'upd' : 'same';
  }

  function renderUploadStep2() {
    const a = upload.analysis;
    const body = $('#uploadBody');
    const scroll = body.scrollTop;
    const mapped = Object.keys(a.mapping).length;
    const rows = a.records;
    const stats = { new: 0, upd: 0, same: 0, skip: 0 };
    rows.forEach(function (r) { stats[rowStatus(r)]++; });

    const dates = Array.from(new Set(rows.map(function (r) { return r.date; }))).sort();
    const churches = Array.from(new Set(rows.map(function (r) { return r.churchName; })));

    const fieldOpts = function (selected) {
      let o = '<option value="">— 무시 —</option>';
      o += '<option value="date"' + (selected === 'date' ? ' selected' : '') + '>일자</option>';
      o += '<option value="church"' + (selected === 'church' ? ' selected' : '') + '>교회명</option>';
      FIELD_DEFS.forEach(function (f) {
        o += '<option value="' + f.k + '"' + (selected === f.k ? ' selected' : '') + '>' + esc(f.label) + '</option>';
      });
      return o;
    };

    const mapRows = a.columns.filter(function (c) { return c.label !== '(빈 열)'; }).map(function (c) {
      const mappedField = Object.keys(a.mapping).filter(function (f) { return a.mapping[f] === c.index; })[0] || '';
      return '<div class="maprow">' +
        '<span class="maprow__src" title="' + esc(c.label) + '">' + esc(c.label) + '</span>' +
        '<span class="maprow__arrow">→</span>' +
        '<select data-col="' + c.index + '" class="' + (mappedField ? 'is-set' : '') + '">' + fieldOpts(mappedField) + '</select>' +
        '</div>';
    }).join('');

    const show = rows.slice(0, 6);
    const ptable = show.map(function (r) {
      const st = rowStatus(r);
      const badge = st === 'new' ? (r.churchId ? '<span class="st st--new">신규</span>' : '<span class="st st--new">새 해외교회</span>')
        : st === 'upd' ? '<span class="st st--upd">수정</span>'
          : st === 'same' ? '<span class="st st--same">동일</span>'
            : '<span class="st st--skip">건너뜀</span>';
      function cell(k, sm) {
        if (a.mapping[k] === undefined) return '<td class="muted' + (sm ? ' hidesm' : '') + '">–</td>';
        return '<td' + (sm ? ' class="hidesm"' : '') + '>' + fmt(r.data[k]) + '</td>';
      }
      return '<tr>' +
        '<td>' + weekShort(r.date) + '</td>' +
        '<td class="ch">' + esc(r.churchName) + '</td>' +
        cell('att') + cell('present') +
        cell('income', true) + cell('expense', true) + cell('balance', true) +
        '<td>' + badge + '</td>' +
        '</tr>';
    }).join('');

    const unknown = a.unknown;
    const canAuto = Auth.canAddChurch();
    const unknownBox = unknown.length
      ? '<div class="upwarn"><svg><use href="#i-alert"/></svg><span>목록에 없는 해외교회 <b>' + unknown.length + '개</b> — ' +
      esc(unknown.map(function (u) { return u.name + '(' + u.rows + '행)'; }).join(', ')) +
      (canAuto ? '. 아래를 체크하면 새 탭으로 추가해 반영합니다.' : '. 총괄 관리자만 새로 추가할 수 있어 해당 행은 건너뜁니다.') + '</span></div>' +
      (canAuto ? '<label class="checkrow"><input type="checkbox" id="autoAdd" checked><span>새 해외교회를 자동으로 추가하고 반영</span></label>' : '')
      : '';

    const skipNote = a.skipped.length
      ? '<div class="upwarn"><svg><use href="#i-alert"/></svg><span>' + a.skipped.length + '개 행을 읽지 못했습니다. (' +
      esc(a.skipped.slice(0, 3).map(function (s) { return s.line + '행 ' + s.reason; }).join(' · ')) +
      (a.skipped.length > 3 ? ' 외' : '') + ')</span></div>'
      : '';

    const applyCount = stats.new + stats.upd;

    body.innerHTML = '' +
      '<div class="filebar"><svg><use href="#i-file"/></svg>' +
      '<b title="' + esc(upload.name) + '">' + esc(upload.name) + '</b>' +
      '<span>' + (upload.kind === 'xlsx' ? 'XLSX' + (upload.sheet ? ' · ' + esc(upload.sheet) : '') : 'CSV') + ' · ' + rows.length + '행</span>' +
      '<button type="button" data-act="reset">다른 파일</button></div>' +

      '<div class="upstats">' +
      '<span class="ustat"><i style="background:#0891B2"></i>신규 <b>' + stats.new + '</b></span>' +
      '<span class="ustat"><i style="background:#d97706"></i>수정 <b>' + stats.upd + '</b></span>' +
      '<span class="ustat"><i style="background:#cbd5e1"></i>변동 없음 <b>' + stats.same + '</b></span>' +
      (stats.skip ? '<span class="ustat"><i style="background:#d1495b"></i>건너뜀 <b>' + stats.skip + '</b></span>' : '') +
      '<span class="ustat">주차 <b>' + dates.length + '</b>개</span>' +
      '<span class="ustat">해외교회 <b>' + churches.length + '</b>개</span>' +
      '</div>' +

      '<div class="sec">' +
      '<div class="sec__t">컬럼 자동 매핑 <span class="chip chip--green">' + mapped + '개 인식</span>' +
      '<span class="chip" style="margin-left:4px">잘못 잡혔으면 바꿔 주세요</span></div>' +
      '<div class="mapgrid">' + mapRows + '</div>' +
      '</div>' +

      '<div class="previewwrap sec">' +
      '<div class="sec__t">미리보기 <span class="chip">' + (rows.length > show.length ? '외 ' + (rows.length - show.length) + '행' : '전체 ' + rows.length + '행') + '</span>' +
      '<span style="margin-left:auto;font-weight:600;color:#98a2b3;font-size:10.5px">' + esc(dates.map(weekLabel).join(', ')) + '</span></div>' +
      '<table class="ptable"><thead><tr>' +
      '<th>일자</th><th>교회</th><th>재적</th><th>출석</th><th class="hidesm">입금</th><th class="hidesm">출금</th><th class="hidesm">잔액</th><th>상태</th>' +
      '</tr></thead><tbody>' + (ptable || '<tr><td colspan="8" class="muted" style="text-align:center;padding:18px">반영할 행이 없습니다.</td></tr>') + '</tbody></table>' +
      '</div>' +
      unknownBox + skipNote +
      permWarn() +

      '<div class="modal__foot">' +
      '<span style="margin-right:auto;font-size:11px;color:#98a2b3;align-self:center">' +
      (applyCount ? applyCount + '개 행을 반영합니다' : '반영할 신규·수정 행이 없습니다') + '</span>' +
      '<button class="btn btn--ghost" type="button" data-close>취소</button>' +
      '<button class="btn btn--primary" type="button" id="applyBtn"' + (applyCount ? '' : ' disabled') + '>' +
      '<svg><use href="#i-check"/></svg>반영하기</button>' +
      '</div>';

    bindStep2Actions();
    const mg = body.querySelector('.mapgrid');
    if (mg && mg.scrollHeight > mg.clientHeight + 4) mg.classList.add('is-scroll');
    body.scrollTop = scroll;
  }

  function bindStep2Actions() {
    const body = $('#uploadBody');
    const reset = body.querySelector('[data-act="reset"]');
    if (reset) {
      reset.addEventListener('click', function () {
        upload.file = null; upload.analysis = null;
        body.innerHTML = uploadStep1();
        bindStep1();
      });
    }
    $$('.maprow select', body).forEach(function (sel) {
      sel.addEventListener('change', function () {
        const a = upload.analysis;
        const col = a.columns.filter(function (c) { return c.index === Number(sel.getAttribute('data-col')); })[0];
        if (!col) return;
        PortalParse.remap(a, col.field, sel.value, S.churches);
        // 이전 필드가 다른 열에 잡혀 있었다면 정리
        if (col.field && col.field !== sel.value) {
          const still = Object.keys(a.mapping).some(function (f) { return a.mapping[f] === col.index; });
          if (!still) col.field = '';
        }
        col.field = sel.value;
        renderUploadStep2();
      });
    });
    const applyBtn = $('#applyBtn');
    if (applyBtn) applyBtn.addEventListener('click', applyUpload);
  }

  async function applyUpload() {
    const a = upload.analysis;
    if (!a) return;
    const auto = $('#autoAdd') ? $('#autoAdd').checked : false;
    let applied = 0, denied = 0, added = 0, unknownSkipped = 0;
    let latest = null;

    await Store.commit(function (d) {
      a.records.forEach(function (r) {
        if (r.duplicate) return;
        let cid = r.churchId;
        if (!cid) {
          if (!auto) { unknownSkipped++; return; }
          const found = d.churches.filter(function (c) { return c.name === r.newChurch.name; })[0];
          if (found) cid = found.id;
          else {
            const ip = inferPlace(r.newChurch.name);
            const rc = ip ? ip.g : '기타';
            const nc = {
              id: 'ch_' + PortalParse.uid(r.newChurch.name + Date.now()).slice(0, 8),
              name: r.newChurch.name,
              region: rc,
              kind: 'church',
              color: '#64748b',
              lat: ip ? ip.lat : (REGION_ANCHOR[rc] || {}).lat,
              lng: ip ? ip.lng : (REGION_ANCHOR[rc] || {}).lng,
              place: ip ? ip.n : '',
              order: d.churches.length
            };
            d.churches.push(nc);
            cid = nc.id;
            added++;
          }
        }
        if (!Auth.canEdit(cid)) { denied++; return; }
        d.records[cid] = d.records[cid] || {};
        d.records[cid][r.date] = Object.assign(Store.blankRecord(), d.records[cid][r.date] || {}, r.data);
        if (d.weeks.indexOf(r.date) === -1) d.weeks.push(r.date);
        applied++;
        if (!latest || r.date > latest) latest = r.date;
      });
      d.weeks.sort();
      d.meta.updatedAt = new Date().toISOString();
    });

    S = Store.get();
    if (latest) state.week = latest;
    upload.analysis = null; upload.file = null;
    closeModal($('#uploadModal'));
    renderAll();

    if (!applied) {
      toast('반영된 행이 없습니다. 권한 또는 교회명을 확인해 주세요.', 'warn');
    } else {
      let msg = applied + '개 행을 반영했습니다.' + (added ? ' 새 해외교회 ' + added + '곳 추가.' : '');
      if (denied) msg += ' 권한 없는 ' + denied + '행은 건너뛰었습니다.';
      toast(msg);
    }
  }

  function downloadTemplate() {
    const csv = PortalParse.templateCSV(state.week || '');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '해외교회_주간현황_양식.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('샘플 양식을 내려받았습니다. 일자·교회명은 그대로 두고 수치를 채워 주세요.');
  }

  /* ============================================================
     모달 / 토스트
     ============================================================ */
  function openModal(sel) {
    const m = $(sel);
    if (!m) return;
    m.hidden = false;
    document.body.style.overflow = 'hidden';
    const target = m.querySelector('[data-autofocus]') || m.querySelector('#dropZone') || m.querySelector('input:not([type=file]), select, textarea');
    if (target) setTimeout(function () { try { target.focus(); } catch (e) {} }, 40);
  }
  function closeModal(m) {
    if (!m) return;
    m.hidden = true;
    if (!$('.modal:not([hidden])')) document.body.style.overflow = '';
  }
  function toast(msg, type) {
    const root = $('#toastRoot');
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' toast--' + type : '');
    el.innerHTML = '<svg><use href="#i-' + (type === 'err' || type === 'warn' ? 'alert' : 'check') + '"/></svg><span>' + esc(msg) + '</span>';
    root.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .25s, transform .25s';
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      setTimeout(function () { el.remove(); }, 260);
    }, 3000);
  }

  /* ============================================================
     시작
     ============================================================ */
  (async function boot() {
    try {
      S = await Store.init(window.PORTAL_SEED);
    } catch (e) {
      console.error('데이터 초기화 실패', e);
      S = { churches: [], weeks: [], records: {}, meta: {} };
    }
    state.week = S.weeks[S.weeks.length - 1] || null;
    state.session = Auth.restore();
    bindLogin();
    bindChrome();
    document.addEventListener('click', function (e) {
      const closer = e.target.closest('[data-close]');
      if (closer) {
        const m = closer.closest('.modal');
        if (m) closeModal(m);
      }
    });
    if (state.session) enterApp();
    else showLogin();
  })();
})();
