/* ============================================================
   PortalParse — CSV / XLSX 읽기 · 컬럼 자동 매핑 · 행 변환
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 컬럼 별칭 ---------- */
  const ALIASES = {
    date: ['일자', '날짜', '주차', '기준일', '기준주', '주일', 'date', 'week'],
    church: ['교회명', '해외교회', '지교회', '교회', '국가', '나라', '지역', 'church', 'country'],
    att: ['재적', '총재적', '재적수', '재적인원', '총재적수', '등록인원', '성도수', '총원'],
    wait: ['수료대기자', '수료대기', '수료대기인원', '수료대상자'],
    present: ['출석', '출석인원', '출석수', '총출석', '예배출석'],
    absent: ['결석', '결석인원', '결석수', '총결석'],
    income: ['입금', '입금액', '수입', '수입액', '헌금', '총입금'],
    expense: ['출금', '출금액', '지출', '지출액', '총출금'],
    balance: ['잔액', '잔고', '현재잔액', '잔액금액'],
    auditBalance: ['회계잔금', '회계잔액', '회계잔고'],
    prevCarryOver: ['전월이월금', '전월이월', '이월금', '전월잔액', '이월잔액'],
    hqSupport: ['본부지원금', '본부지원', '본부지원액'],
    cash: ['현금', '현금보유', '현금잔액'],
    krBank: ['한국통장재정', '한국통장', '한국은행재정', '통장재정'],
    vaultCash: ['현금금고', '금고현금', '금고'],
    sent: ['파견사명자', '파견', '파견자', '파송', '파송사명자'],
    teacher: ['강사', '강사수', '강사인원'],
    evangelist: ['전도사', '전도사수', '전도사인원'],
    leader: ['구역장이상', '구역장', '구역장이상인원', '리더'],
    openNew: ['가개강', '가개강자', '가개강인원'],
    centerReg: ['센터등록', '센터', '센터등록자', '센터등록인원'],
    grad: ['종강', '종강자', '종강인원'],
    openCount: ['가개강횟수', '가개강회수', '가개강수'],
    centerCount: ['센터등록횟수', '센터횟수', '센터등록회수', '센터수'],
    gradCount: ['종강횟수', '종강회수', '종강수'],
    inPerson: ['대면예배', '대면', '대면출석', '현장예배'],
    online: ['온라인예배', '온라인', '온라인출석', '비대면'],
    etc: ['기타예배', '기타', '기타출석', '대체예배', '대체', '대체출석'],
    absentOnce: ['일회성결석', '일회성', '단기결석'],
    absentLongCare: ['장기결석관리가능', '장기결석가능', '장기가능', '장기결석(관리가능)'],
    absentLongNo: ['장기결석관리불가', '장기결석불가', '장기불가', '장기결석(관리불가)'],
    /* 03 사명자 현황 — 직책 × 국적별. 긴 별칭이 먼저 매칭되어 '강사'·'전도사'보다 우선합니다. */
    leadKr: ['교회담임한국인', '지역강사한국인', '담임한국인', '교회담임(한국인)', '한국인교회담임'],
    leadLocal: ['교회담임현지인', '지역강사현지인', '담임현지인', '교회담임(현지인)', '현지인교회담임'],
    chiefKr: ['총무한국인', '총무(한국인)', '한국인총무'],
    chiefLocal: ['총무현지인', '총무(현지인)', '현지인총무'],
    midKr: ['중진한국인', '중진(한국인)', '한국인중진'],
    midLocal: ['중진현지인', '중진(현지인)', '현지인중진'],
    adminKr: ['행정서무한국인', '행정서무(한국인)', '서무한국인'],
    adminLocal: ['행정서무현지인', '행정서무(현지인)', '서무현지인'],
    teacherKr: ['강사한국인', '강사(한국인)', '한국인강사'],
    teacherLocal: ['강사현지인', '강사(현지인)', '현지인강사'],
    evangelistKr: ['전도사한국인', '전도사(한국인)', '한국인전도사'],
    evangelistLocal: ['전도사현지인', '전도사(현지인)', '현지인전도사'],
    leaderKr: ['구역장한국인', '구역장(한국인)', '한국인구역장'],
    leaderLocal: ['구역장현지인', '구역장(현지인)', '현지인구역장']
  };

  /* 정식 이름 → 엑셀·CSV에 들어올 수 있는 옛 이름·별칭.
     이전 양식의 '중부독일'·'오사카'도 각각 '독일'·'일본' 교회로 매핑합니다. */
  const CHURCH_ALIASES = {
    '독일': ['중부독일', '중부독일지교회', '독일지교회', '독일중부', '에르푸르트'],
    '일본': ['오사카', '오사카지교회', '일본오사카', '일본지교회'],
    '베트남': ['호치민', '하노이', '베트남지교회'],
    '인도': ['인도지교회', '코임바토르', '코임바토르지교회', '첸나이'],
    '부룬디': ['부룬디지교회'],
    '러시아': ['러시아지교회', '모스크바'],
    '카메룬': ['카메룬지교회'],
    '미얀마': ['미얀마지교회', '양곤'],
    '태국': ['태국지교회', '방콕'],
    '르완다': ['르완다지교회', '키갈리']
  };

  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\s_\-.,:·/()\[\]{}'"~`]/g, '')
      .toLowerCase();
  }

  const aliasLookup = (function () {
    const m = {};
    Object.keys(ALIASES).forEach(function (field) {
      ALIASES[field].forEach(function (a) {
        const n = norm(a);
        if (!m[n]) m[n] = field;
      });
    });
    return m;
  })();

  const aliasList = (function () {
    const arr = [];
    Object.keys(ALIASES).forEach(function (field) {
      ALIASES[field].forEach(function (a) { arr.push({ n: norm(a), field: field, len: norm(a).length }); });
    });
    arr.sort(function (a, b) { return b.len - a.len; });
    return arr;
  })();

  const churchAliasLookup = (function () {
    const m = {};
    Object.keys(CHURCH_ALIASES).forEach(function (canon) {
      m[norm(canon)] = canon;
      CHURCH_ALIASES[canon].forEach(function (a) { m[norm(a)] = canon; });
    });
    return m;
  })();

  function matchField(label) {
    const n = norm(label);
    if (!n) return '';
    if (aliasLookup[n]) return aliasLookup[n];
    for (let i = 0; i < aliasList.length; i++) {
      if (aliasList[i].len >= 2 && n.indexOf(aliasList[i].n) !== -1) return aliasList[i].field;
    }
    return '';
  }

  /* ---------- 날짜 ---------- */
  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(y, m, d) {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    return String(y) + '-' + pad(m) + '-' + pad(d);
  }

  function toISO(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date && !isNaN(v.getTime())) {
      return iso(v.getFullYear(), v.getMonth() + 1, v.getDate());
    }
    if (typeof v === 'number' && isFinite(v)) {
      // 엑셀 시리얼 넘버(1900 체계)
      const ms = Math.round((v - 25569) * 86400000);
      const d = new Date(ms);
      return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    const s = String(v).trim();
    let m = s.match(/(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/);
    if (m) return iso(+m[1], +m[2], +m[3]);
    m = s.match(/(\d{1,2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]?\s*(\d{2,4})?/);
    if (m) {
      let y = m[3] ? +m[3] : new Date().getFullYear();
      if (y < 100) y += 2000;
      // 9.28 처럼 월.일 로 읽히는 경우
      if (+m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) return iso(y, +m[1], +m[2]);
    }
    m = s.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
    if (m) return iso(new Date().getFullYear(), +m[1], +m[2]);
    const d = new Date(s);
    if (!isNaN(d.getTime())) return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return null;
  }

  function toNumber(v) {
    if (v == null || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    const s = String(v).replace(/[₩$,\s원]/g, '').replace(/[^\d.\-]/g, '');
    if (s === '' || s === '-') return 0;
    const n = Number(s);
    return isFinite(n) ? n : 0;
  }

  /* ---------- CSV ---------- */
  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; }
          else inQuotes = false;
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell); cell = '';
      } else if (ch === '\n') {
        row.push(cell); rows.push(row); row = []; cell = '';
      } else if (ch === '\r') {
        /* skip */
      } else {
        cell += ch;
      }
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }

  function decodeBuffer(buf) {
    let text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    text = text.replace(/^\uFEFF/, '');
    const bad = (text.match(/\uFFFD/g) || []).length;
    if (bad > 2 || (!/[가-힣]/.test(text) && /[가-힣]/.test(new TextDecoder('euc-kr').decode(buf)))) {
      try { text = new TextDecoder('euc-kr').decode(buf); } catch (e) { /* noop */ }
    }
    return text.replace(/^\uFEFF/, '');
  }

  /* ---------- 파일 읽기 ---------- */
  async function read(file) {
    const name = (file.name || '').toLowerCase();
    const isExcel = /\.(xlsx|xlsm|xls)$/.test(name);
    const buf = await file.arrayBuffer();

    if (isExcel) {
      if (!window.XLSX) {
        throw new Error('엑셀 파서를 불러오지 못했습니다. 파일을 CSV로 저장해서 올려 주세요.');
      }
      const wb = XLSX.read(buf, { type: 'array', cellDates: true });
      const sheetName = wb.SheetNames[0];
      const ws = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: false });
      return { rows: rows, sheet: sheetName, kind: 'xlsx' };
    }

    const text = decodeBuffer(buf);
    return { rows: parseCSV(text), sheet: null, kind: 'csv' };
  }

  /* ---------- 헤더 탐색 ---------- */
  function findHeader(rows) {
    let best = -1;
    let bestScore = 0;
    const limit = Math.min(rows.length, 8);
    for (let i = 0; i < limit; i++) {
      const cells = rows[i] || [];
      let score = 0;
      let hasDate = false;
      let hasChurch = false;
      cells.forEach(function (c) {
        const f = matchField(c);
        if (f) score++;
        if (f === 'date') hasDate = true;
        if (f === 'church') hasChurch = true;
      });
      if (hasDate) score += 2;
      if (hasChurch) score += 2;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    return bestScore >= 4 ? best : -1;
  }

  /* ---------- 해외교회 매칭 ---------- */
  function stripSuffix(s) {
    return s.replace(/(지교회|교회|개척지|지부|지점)$/g, '');
  }

  function findChurch(name, churches) {
    const n = norm(name);
    if (!n) return null;
    let hit = churches.find(function (c) { return norm(c.name) === n; });
    if (hit) return hit;
    hit = churches.find(function (c) { return stripSuffix(norm(c.name)) === stripSuffix(n); });
    if (hit) return hit;
    const canon = churchAliasLookup[n];
    if (canon) {
      hit = churches.find(function (c) { return norm(c.name) === norm(canon); });
      if (hit) return hit;
    }
    return null;
  }

  /* ---------- 분석 ---------- */
  function buildRows(a, churches) {
    const m = a.mapping;
    a.records = [];
    a.unknown = [];
    a.skipped = [];
    const seen = {};
    const unknownSet = {};
    if (m.date === undefined || m.church === undefined) return a;

    for (let r = a.headerIndex + 1; r < a.rows.length; r++) {
      const row = a.rows[r] || [];
      const isEmpty = !row.some(function (c) { return String(c == null ? '' : c).trim() !== ''; });
      if (isEmpty) continue;

      const date = toISO(row[m.date]);
      const name = String(row[m.church] == null ? '' : row[m.church]).trim();
      if (!date) { a.skipped.push({ line: r + 1, reason: '일자 인식 실패', value: String(row[m.date] == null ? '' : row[m.date]) }); continue; }
      if (!name) { a.skipped.push({ line: r + 1, reason: '교회명 없음', value: '' }); continue; }

      const data = {};
      Object.keys(m).forEach(function (field) {
        if (field === 'date' || field === 'church') return;
        data[field] = toNumber(row[m[field]]);
      });
      if (!Object.keys(data).length) { a.skipped.push({ line: r + 1, reason: '수치 항목 없음', value: name }); continue; }

      const church = findChurch(name, churches);
      const key = (church ? church.id : '?' + norm(name)) + '|' + date;
      const rec = {
        date: date,
        churchName: name,
        churchId: church ? church.id : null,
        data: data,
        line: r + 1,
        duplicate: !!seen[key]
      };
      seen[key] = true;

      if (!church) {
        unknownSet[name] = (unknownSet[name] || 0) + 1;
        rec.newChurch = { id: 'ch_' + uid(norm(name)).slice(0, 8), name: name, region: '기타', color: '#64748b' };
      }
      a.records.push(rec);
    }
    a.unknown = Object.keys(unknownSet).map(function (n) { return { name: n, rows: unknownSet[n] }; });
    return a;
  }

  function analyze(rows, churches) {
    const headerIndex = findHeader(rows);
    if (headerIndex < 0) {
      return { error: '표의 머리글(일자·교회명)을 찾지 못했습니다. 첫 줄에 항목 이름이 있는지 확인해 주세요.' };
    }
    const headers = (rows[headerIndex] || []).map(function (v) { return String(v == null ? '' : v).trim(); });
    const columns = headers.map(function (label, i) {
      return { index: i, label: label || '(빈 열)', field: matchField(label) };
    });
    const mapping = {};
    columns.forEach(function (c) {
      if (c.field && mapping[c.field] === undefined) mapping[c.field] = c.index;
    });

    const a = {
      rows: rows,
      headerIndex: headerIndex,
      headers: headers,
      columns: columns,
      mapping: mapping,
      records: [],
      unknown: [],
      skipped: []
    };
    if (mapping.date === undefined || mapping.church === undefined) {
      a.error = '일자 열과 교회명 열을 찾지 못했습니다. 아래 매핑에서 직접 지정해 주세요.';
    }
    buildRows(a, churches);
    return a;
  }

  function remap(a, field, index, churches) {
    if (index === '' ) {
      delete a.mapping[field];
    } else {
      // 같은 열이 다른 항목에 중복 지정되면 기존 지정을 해제
      Object.keys(a.mapping).forEach(function (f) {
        if (f !== field && a.mapping[f] === Number(index)) delete a.mapping[f];
      });
      a.mapping[field] = Number(index);
    }
    a.error = (a.mapping.date === undefined || a.mapping.church === undefined)
      ? '일자 열과 교회명 열을 지정해 주세요.'
      : '';
    buildRows(a, churches);
    return a;
  }

  /* ---------- 샘플 양식 ---------- */
  const TEMPLATE_FIELDS = ['일자', '교회명', '재적', '수료대기자', '출석', '결석', '입금', '출금', '잔액', '회계잔금',
    '교회담임·지역강사(한국인)', '교회담임·지역강사(현지인)', '총무(한국인)', '총무(현지인)', '중진(한국인)', '중진(현지인)',
    '행정서무(한국인)', '행정서무(현지인)', '강사(한국인)', '강사(현지인)', '전도사(한국인)', '전도사(현지인)',
    '구역장(한국인)', '구역장(현지인)',
    '파견사명자', '강사', '전도사', '구역장 이상', '가개강', '센터등록', '종강', '가개강횟수', '센터횟수', '종강횟수',
    '대면예배', '온라인예배', '기타예배', '일회성결석', '장기결석(관리가능)', '장기결석(관리불가)'];

  function templateCSV(week) {
    const d = week || new Date().toISOString().slice(0, 10);
    const [y, m, dd] = d.split('-');
    const dateLabel = y + '. ' + Number(m) + '. ' + Number(dd);
    const sample = [
      [dateLabel, '독일', 138, 18, 122, 5, 15200000, 11400000, 3800000, 3600000,
        1, 0, 1, 0, 0, 1, 0, 1, 0, 3, 0, 5, 0, 4,
        2, 3, 5, 6, 22, 14, 8, 4, 2, 2, 88, 18, 4, 2, 2, 1],
      [dateLabel, '태국', 235, 31, 210, 8, 21500000, 16100000, 5400000, 5130000,
        1, 0, 1, 1, 1, 1, 0, 1, 0, 5, 0, 8, 0, 8,
        3, 5, 8, 11, 34, 22, 14, 5, 2, 2, 155, 29, 7, 4, 3, 1]
    ];
    const lines = [TEMPLATE_FIELDS.join(',')].concat(
      sample.map(function (r) { return r.map(function (v) { return String(v).indexOf(',') !== -1 ? '"' + v + '"' : v; }).join(','); })
    );
    return '\uFEFF' + lines.join('\r\n');
  }

  /* ---------- 유틸 ---------- */
  function uid(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return Math.abs(h).toString(36);
  }

  window.PortalParse = {
    read: read,
    analyze: analyze,
    remap: remap,
    buildRows: buildRows,
    findChurch: findChurch,
    templateCSV: templateCSV,
    TEMPLATE_FIELDS: TEMPLATE_FIELDS,
    toISO: toISO,
    toNumber: toNumber,
    matchField: matchField,
    uid: uid
  };
})();
