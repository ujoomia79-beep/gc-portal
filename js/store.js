/* ============================================================
   Store — 데이터 접근 계층
   ------------------------------------------------------------
   화면 코드는 Store.get() / Store.commit() 만 사용합니다.
   1차 시안은 localStorage 어댑터로 동작하고, 실제 배포 시
   아래 SupabaseAdapter 주석 블록을 살려 Store.adapter 에 지정하면
   앱 코드를 고치지 않고 그대로 서버 저장으로 전환됩니다.
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 항목(필드) 정의 ---------- */
  const FIELD_DEFS = [
    { k: 'att',            label: '총 재적',        short: '재적',    group: 'member' },
    { k: 'wait',           label: '수료대기자',      short: '수료대기', group: 'member' },
    { k: 'present',        label: '출석',           short: '출석',    group: 'member' },
    { k: 'absent',         label: '결석',           short: '결석',    group: 'member' },
    { k: 'income',         label: '입금',           short: '입금',    group: 'finance', money: true },
    { k: 'expense',        label: '출금',           short: '출금',    group: 'finance', money: true },
    { k: 'balance',        label: '잔액',           short: '잔액',    group: 'finance', money: true },
    { k: 'auditBalance',   label: '회계잔액',        short: '회계잔액', group: 'finance', money: true },
    { k: 'prevCarryOver',  label: '전월 이월금',     short: '이월금',  group: 'finance', money: true },
    { k: 'hqSupport',      label: '본부지원금',      short: '본부지원', group: 'finance', money: true },
    { k: 'cash',           label: '현금',           short: '현금',    group: 'finance', money: true },
    { k: 'krBank',         label: '한국통장 재정',   short: '한국통장', group: 'finance', money: true },
    { k: 'vaultCash',      label: '현금(금고)',      short: '금고',    group: 'finance', money: true },
    { k: 'sent',           label: '파견 사명자',     short: '파견',    group: 'leader' },
    { k: 'teacher',        label: '강사',           short: '강사',    group: 'leader' },
    { k: 'evangelist',     label: '전도사',         short: '전도사',  group: 'leader' },
    { k: 'leader',         label: '구역장 이상',     short: '구역장',  group: 'leader' },
    /* 시드 v6 — 03 사명자 현황 표(직책 × 한국인/현지인).
       첫 줄은 해외 교회 '교회담임', 해외 지역 '지역강사'로 같은 항목을 씁니다. */
    { k: 'leadKr',         label: '교회담임·지역강사(한국인)', short: '담임K', group: 'role' },
    { k: 'leadLocal',      label: '교회담임·지역강사(현지인)', short: '담임L', group: 'role' },
    { k: 'chiefKr',        label: '총무(한국인)',     short: '총무K',   group: 'role' },
    { k: 'chiefLocal',     label: '총무(현지인)',     short: '총무L',   group: 'role' },
    { k: 'midKr',          label: '중진(한국인)',     short: '중진K',   group: 'role' },
    { k: 'midLocal',       label: '중진(현지인)',     short: '중진L',   group: 'role' },
    { k: 'adminKr',        label: '행정서무(한국인)',  short: '서무K',   group: 'role' },
    { k: 'adminLocal',     label: '행정서무(현지인)',  short: '서무L',   group: 'role' },
    { k: 'teacherKr',      label: '강사(한국인)',     short: '강사K',   group: 'role' },
    { k: 'teacherLocal',   label: '강사(현지인)',     short: '강사L',   group: 'role' },
    { k: 'evangelistKr',   label: '전도사(한국인)',    short: '전도K',   group: 'role' },
    { k: 'evangelistLocal', label: '전도사(현지인)',   short: '전도L',   group: 'role' },
    { k: 'leaderKr',       label: '구역장(한국인)',    short: '구역K',   group: 'role' },
    { k: 'leaderLocal',    label: '구역장(현지인)',    short: '구역L',   group: 'role' },
    { k: 'openNew',        label: '가개강',         short: '가개강',  group: 'mission' },
    { k: 'centerReg',      label: '센터등록',        short: '센터',    group: 'mission' },
    { k: 'grad',           label: '종강',           short: '종강',    group: 'mission' },
    { k: 'openCount',      label: '가개강 횟수',     short: '가개강 횟수', group: 'mission' },
    { k: 'centerCount',    label: '센터등록 횟수',   short: '센터 횟수', group: 'mission' },
    { k: 'gradCount',      label: '종강 횟수',       short: '종강 횟수', group: 'mission' },
    { k: 'inPerson',       label: '대면 예배',       short: '대면',    group: 'worship' },
    { k: 'online',         label: '온라인 예배',     short: '온라인',  group: 'worship' },
    { k: 'etc',            label: '대체 예배',       short: '대체',    group: 'worship' },
    { k: 'absentOnce',     label: '일회성 결석',     short: '일회성',  group: 'worship' },
    { k: 'absentLongCare', label: '장기결석(관리가능)', short: '장기가능', group: 'worship' },
    { k: 'absentLongNo',   label: '장기결석(관리불가)', short: '장기불가', group: 'worship' }
  ];
  window.FIELD_DEFS = FIELD_DEFS;
  window.NUM_FIELDS = FIELD_DEFS.map(function (f) { return f.k; });
  const NUM_FIELDS = window.NUM_FIELDS;

  /* ---------- 06 교회 성장 단계 ----------
     교회·지역마다 지금 몇 단계(1~6)인지와 7개 점검사항의 상태를 함께 보관합니다.
     단계는 주차와 무관한 현재 값이라 records가 아니라 churches[] 항목에 둡니다. */
  const GROWTH_CHECKS = [
    { k: 'church', label: '교회' },
    { k: 'dept24', label: '24부서' },
    { k: 'evang', label: '전도 시스템' },
    { k: 'finance', label: '재정 독립' },
    { k: 'leaders', label: '사명자 체계' },
    { k: 'nurture', label: '사명자 양육 시스템' },
    { k: 'pioneer', label: '지역 개척' }
  ];
  const GROWTH_STAGES = 6;
  const CHECK_STATES = ['none', 'doing', 'done'];
  window.GROWTH_CHECKS = GROWTH_CHECKS;
  window.GROWTH_STAGES = GROWTH_STAGES;
  window.GROWTH_CHECK_STATES = CHECK_STATES;
  window.GROWTH_CHECK_KEYS = GROWTH_CHECKS.map(function (c) { return c.k; });

  /* ---------- 06 교회 성장 단계 — 공식 1~6단계 기준 ----------
     재인님이 2026-12-14에 보내 주신 원문을 그대로 옮겼습니다. 화면의 기준 요약 박스·
     기준표·단계 칸 힌트가 모두 이 한 곳을 읽으므로, 문구를 고칠 때는 여기만 고치면 됩니다.
       kind    : 단계의 구분(1단계는 '지역 개척', 2·3단계는 '지역', 4~6단계는 '교회')
       group   : 지역/교회 구분 키(다음 단계 비교용)
       saints  : 성도 수 기준 · mode: '이하' | '이상'
       finance : '재정 지원' | '재정 독립' | ''(기준 없음)
       roles   : 사명자 체계 직책(원문 순서 그대로)
       systems : 사명자 양육 시스템 · 전도 시스템 · 지역 개척 · 지교회 등 */
  const GROWTH_CRITERIA = [
    { n: 1, kind: '지역 개척', group: '지역', saints: 50, mode: '이하', finance: '',
      roles: [], systems: [] },
    { n: 2, kind: '지역', group: '지역', saints: 50, mode: '이상', finance: '재정 지원',
      roles: ['지역 강사', '행정서무'], systems: [] },
    { n: 3, kind: '지역', group: '지역', saints: 300, mode: '이상', finance: '재정 지원',
      roles: ['담임', '행정서무', '강사', '전도사', '구역장'], systems: [] },
    { n: 4, kind: '교회', group: '교회', saints: 500, mode: '이상', finance: '재정 독립',
      roles: ['담임', '행정서무', '신전 담당자', '회계', '강사', '전도사', '구역장'],
      systems: ['사명자 양육 시스템'] },
    { n: 5, kind: '교회', group: '교회', saints: 700, mode: '이상', finance: '재정 독립',
      roles: ['담임', '총무', '내교신전 부서장', '행정서무', '회계', '강사', '전도사', '구역장'],
      systems: ['전도 및 사명자 양육 시스템', '지역 개척'] },
    { n: 6, kind: '교회', group: '교회', saints: 1000, mode: '이상', finance: '재정 독립',
      roles: ['담임', '총무', '24부서장', '행정서무', '강사', '전도사', '구역장'],
      systems: ['전도 및 사명자 양육 시스템', '지교회'] }
  ];
  window.GROWTH_CRITERIA = GROWTH_CRITERIA;

  /* 단계별 공식 점검 항목 — 오른쪽 체크리스트가 쓰는 목록(단계마다 개수가 다릅니다).
     k는 저장 열쇠(churches[].stageChecks[단계][k])이고 label이 화면 문구입니다. */
  function critItems(cr) {
    const out = [];
    out.push({ k: 'kind', label: cr.kind });
    out.push({ k: 'saints', label: '성도 ' + cr.saints + '명 ' + cr.mode });
    if (cr.finance) out.push({ k: 'finance', label: cr.finance });
    if (cr.roles.length) out.push({ k: 'roles', label: '사명자 체계(' + cr.roles.join(', ') + ')' });
    cr.systems.forEach(function (s, i) { out.push({ k: 'sys' + i, label: s }); });
    return out;
  }
  const GROWTH_STAGE_ITEMS = GROWTH_CRITERIA.map(function (cr) {
    return { n: cr.n, items: critItems(cr) };
  });
  window.GROWTH_STAGE_ITEMS = GROWTH_STAGE_ITEMS;

  const KEY = 'global-portal:v1:state';
  const clone = function (v) { return JSON.parse(JSON.stringify(v)); };

  function blankRecord() {
    const o = {};
    NUM_FIELDS.forEach(function (k) { o[k] = 0; });
    return o;
  }

  /* ---------- 저장 어댑터 ---------- */
  const LocalAdapter = {
    id: 'local',
    async read() {
      try {
        const raw = localStorage.getItem(KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        console.warn('[Store] localStorage 읽기 실패', e);
        return null;
      }
    },
    async write(state) {
      localStorage.setItem(KEY, JSON.stringify(state));
    },
    async clear() {
      localStorage.removeItem(KEY);
    }
  };

  /* ── 실제 배포(Supabase) 전환 지점 ────────────────────────────
     npm i @supabase/supabase-js 후 아래처럼 교체하면 화면 코드는 그대로입니다.

     const SupabaseAdapter = {
       id: 'supabase',
       client: supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY),
       async read() {
         const { data, error } = await this.client
           .from('portal_state').select('payload').eq('id', 'main').maybeSingle();
         if (error) throw error;
         return data ? data.payload : null;
       },
       async write(state) {
         const { error } = await this.client.from('portal_state')
           .upsert({ id: 'main', payload: state, updated_at: new Date().toISOString() });
         if (error) throw error;
       }
     };
     Store.adapter = SupabaseAdapter;

     -- 테이블 예시 --
     create table portal_state (
       id text primary key,
       payload jsonb not null,
       updated_at timestamptz default now()
     );
     alter table portal_state enable row level security;
     -- 로그인한 담당자만 접근, 수정 권한은 앱 + RLS 정책으로 함께 제한
  ──────────────────────────────────────────────────────────── */

  /* ---------- 정규화 ---------- */
  function isValid(s) {
    return !!(s && Array.isArray(s.churches) && s.churches.length && s.records && typeof s.records === 'object');
  }

  function numOrNull(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  /* ---------- 시드 버전 마이그레이션 ----------
     시드 v2(2026-12-12)에서 구분·이름을 바로잡았습니다.
     저장분(meta.version)이 더 오래되면 한 번만 시드 기준으로 맞춥니다.
     시드 v3(2026-12-12)에서 '해외개척(개척지)'을 없애고 해외 교회 5 · 해외 지역 5,
     모두 10곳으로 정리했습니다. 예전 저장분에 남아 있던 항목은 지웁니다.
     시드 v4(2026-12-12)에서 인도 담당 교회 소재지를 뉴델리 → 코임바토르로 바로잡았습니다.
     시드 v5(2026-12-13)에서 02 재정 카드가 전월 이월금·보유 자산 항목을 쓰므로
     예전 저장분(레코드에 그 항목이 없음)은 시드 예시값으로 한 번 채웁니다.
     시드 v6(2026-12-14)에서 03 사명자 현황이 직책 × 한국인/현지인 표로 바뀌어
     직책 14개 항목이 추가되었습니다. 예전 저장분에는 없는 그 항목만 시드값으로
     채우므로 사용자가 고친 01·02 데이터는 그대로 남습니다.
     시드 v7(2026-12-14)에서 06 교회 성장 단계(단계 1~6 · 점검사항 7개)가 추가되었습니다.
     저장분에 없는 항목만 시드값으로 채우고, 사용자가 이미 고친 단계·점검상태·
     01~03 기록은 그대로 둡니다.
     시드 v8(2026-12-14)에서 06 점검이 '단계별 공식 점검사항 체크'로 바뀌었습니다
     (churches[].stageChecks). 저장분에 없는 단계·항목만 시드값으로 채우고,
     v7의 7항목 점검(checks)은 지우지 않고 그대로 보관합니다.
     이미 저장된 브라우저도 한 번 다시 맞추도록 RELOCATED 에 옮길 좌표·표기를 모읍니다. */
  const LEGACY_NAMES = {
    '중부독일': '독일',
    '중부독일지교회': '독일',
    '독일중부': '독일',
    '오사카': '일본',
    '오사카지교회': '일본',
    '일본오사카': '일본'
  };

  /* v3에서 없어진 '해외개척(개척지)' — 저장분에 남아 있으면 지운다. */
  function isPioneerEntry(c) {
    if (!c) return false;
    const id = String(c.id || '').toLowerCase();
    const name = String(c.name || '').replace(/\s+/g, '');
    return id === 'pioneer' || id.indexOf('pioneer_') === 0 ||
      String(c.region || '').trim() === '개척' || name === '해외개척' || name === '개척지';
  }

  /* 성장 단계 1~6 — 저장분에 없거나 범위를 벗어나면 시드값, 그것도 없으면 1단계 */
  function normStage(v, sv) {
    let n = Number(v);
    if (!Number.isFinite(n) || n < 1 || n > GROWTH_STAGES) {
      n = Number(sv);
      if (!Number.isFinite(n) || n < 1 || n > GROWTH_STAGES) n = 1;
    }
    return Math.round(n);
  }

  /* 점검상태 7항목 — v7까지 쓰던 값. 지금 화면은 단계별 점검(stageChecks)을 쓰지만
     예전에 담당자가 표시해 둔 값은 지우지 않고 그대로 보관합니다. */
  function normChecks(v, sv) {
    const a = (v && typeof v === 'object') ? v : {};
    const b = (sv && typeof sv === 'object') ? sv : {};
    const out = {};
    GROWTH_CHECKS.forEach(function (c) {
      let s = a[c.k];
      if (CHECK_STATES.indexOf(s) === -1) s = b[c.k];
      if (CHECK_STATES.indexOf(s) === -1) s = 'none';
      out[c.k] = s;
    });
    return out;
  }

  /* 단계별 점검 — 교회 × 1~6단계 × 항목별 true/false. 저장분에 없는 값만 시드값으로 채웁니다. */
  function normStageChecks(v, sv) {
    const a = (v && typeof v === 'object') ? v : {};
    const b = (sv && typeof sv === 'object') ? sv : {};
    const out = {};
    GROWTH_STAGE_ITEMS.forEach(function (g) {
      const av = (a[g.n] && typeof a[g.n] === 'object') ? a[g.n] : null;
      const bv = (b[g.n] && typeof b[g.n] === 'object') ? b[g.n] : null;
      const row = {};
      g.items.forEach(function (it) {
        let on = av ? av[it.k] : undefined;
        if (typeof on !== 'boolean') on = bv ? bv[it.k] : undefined;
        if (typeof on !== 'boolean') on = false;
        row[it.k] = on;
      });
      out[g.n] = row;
    });
    return out;
  }

  /* 나라 프로필 수치(담당 교회·모임방·센터) — 숫자만 보관, 없으면 시드값으로 채운다 */
  /* 시드에서 위치가 바뀐 항목 — 마이그레이션 때 저장분의 옛 좌표·표기를 시드 값으로 덮는다 */
  const RELOCATED = {
    in: { lat: 11.0168, lng: 76.9558, place: '인도 코임바토르' }
  };

  /* 시드 v5에서 추가된 재정 항목 — 예전 저장분에는 없으므로 마이그레이션 때 시드값으로 채운다 */
  const ADDED_IN_V5 = ['prevCarryOver', 'hqSupport', 'cash', 'krBank', 'vaultCash'];

  /* 시드 v6에서 추가된 03 사명자 직책 항목 — 예전 저장분(v5)에는 없으므로 마이그레이션 때 채운다 */
  const ADDED_IN_V6 = ['leadKr', 'leadLocal', 'chiefKr', 'chiefLocal', 'midKr', 'midLocal',
    'adminKr', 'adminLocal', 'teacherKr', 'teacherLocal', 'evangelistKr', 'evangelistLocal',
    'leaderKr', 'leaderLocal'];
  const ADDED_FIELDS = ADDED_IN_V5.concat(ADDED_IN_V6);

  function normInfo(v) {
    if (!v || typeof v !== 'object') return null;
    const out = {};
    ['churches', 'rooms', 'centers'].forEach(function (k) {
      const n = numOrNull(v[k]);
      if (n !== null) out[k] = n;
    });
    return Object.keys(out).length ? out : null;
  }

  function normalize(raw, seed) {
    const fromSeed = !isValid(raw);
    const s = fromSeed ? clone(seed) : clone(raw);
    const seedVersion = Number((seed && seed.version) || 1);
    const storedVersion = Number((s.meta && s.meta.version) || 0);
    const migrate = !fromSeed && storedVersion < seedVersion;

    // 이전 버전 저장분에는 구분(kind)·좌표가 없으므로 시드에서 채워 넣는다
    const seedById = {}, seedByName = {};
    ((seed && seed.churches) || []).forEach(function (c) {
      if (c && c.id) seedById[String(c.id)] = c;
      if (c && c.name) seedByName[String(c.name).trim()] = c;
    });
    const taken = {};
    (s.churches || []).forEach(function (c) { if (c && c.name) taken[String(c.name).trim()] = true; });

    // 없어진 '개척지' 항목은 저장분에서도 지우고, 그 레코드도 함께 지운다.
    const dropped = {};
    s.churches = (s.churches || []).filter(function (c) {
      if (!c || !c.name) return false;
      if (isPioneerEntry(c)) { dropped[String(c.id || c.name)] = true; return false; }
      return true;
    }).map(function (c, i) {
      const id = String(c.id || ('ch' + (i + 1)));
      let name = String(c.name).trim();
      // 옛 이름(중부독일·오사카 등)은 정식 이름으로 바꾼다. 같은 이름이 이미 있으면 그대로 둔다.
      if (migrate) {
        const legacy = LEGACY_NAMES[name.replace(/\s+/g, '')];
        if (legacy && legacy !== name && !taken[legacy]) {
          delete taken[name];
          taken[legacy] = true;
          name = legacy;
        }
      }
      const sf = seedById[id] || seedByName[name] || null;
      const lat = numOrNull(c.lat);
      const lng = numOrNull(c.lng);
      const moved = migrate ? RELOCATED[id] : null;
      return {
        id: id,
        name: name,
        region: (migrate && sf && sf.region) ? sf.region : (c.region || (sf && sf.region) || '기타'),
        kind: (migrate && sf && sf.kind)
          ? (sf.kind === 'region' ? 'region' : 'church')
          : (c.kind === 'region' || c.kind === 'church'
            ? c.kind
            : (sf && sf.kind === 'region' ? 'region' : 'church')),
        color: c.color || (migrate && sf && sf.color) || '#64748b',
        lat: moved ? moved.lat : (lat !== null ? lat : (sf ? numOrNull(sf.lat) : null)),
        lng: moved ? moved.lng : (lng !== null ? lng : (sf ? numOrNull(sf.lng) : null)),
        place: moved ? moved.place
          : ((migrate && sf && sf.place) ? sf.place : (c.place || (sf && sf.place) || '')),
        order: typeof c.order === 'number' ? c.order : i,
        info: normInfo(c.info) || normInfo(sf && sf.info),
        stage: normStage(c.stage, sf && sf.stage),
        checks: normChecks(c.checks, sf && sf.checks),
        stageChecks: normStageChecks(c.stageChecks, sf && sf.stageChecks)
      };
    });
    s.churches.sort(function (a, b) { return a.order - b.order; });

    s.weeks = Array.from(new Set((s.weeks || []).filter(Boolean).map(String))).sort();
    s.records = s.records || {};
    Object.keys(s.records).forEach(function (cid) {
      const c = String(cid);
      if (dropped[c] || isPioneerEntry({ id: c, name: c })) delete s.records[cid];
    });

    Object.keys(s.records).forEach(function (cid) {
      const byWeek = s.records[cid];
      if (!byWeek || typeof byWeek !== 'object') { delete s.records[cid]; return; }
      Object.keys(byWeek).forEach(function (w) {
        const rec = byWeek[w];
        if (!rec || typeof rec !== 'object') { delete byWeek[w]; return; }
        const seedRec = migrate && seed && seed.records && seed.records[cid]
          ? seed.records[cid][w] : null;
        const fixed = blankRecord();
        NUM_FIELDS.forEach(function (k) {
          let n = Number(rec[k]);
          if (!Number.isFinite(n)) n = 0;
          if (migrate && seedRec && rec[k] === undefined && ADDED_FIELDS.indexOf(k) >= 0) {
            const sn = Number(seedRec[k]);
            if (Number.isFinite(sn)) n = sn;
          }
          fixed[k] = n;
        });
        // 정의되지 않은 추가 항목은 보존
        Object.keys(rec).forEach(function (k) { if (!(k in fixed)) fixed[k] = rec[k]; });
        byWeek[w] = fixed;
      });
    });

    s.meta = Object.assign({ portal: '해외교회 통합관리 포털', version: seedVersion }, s.meta || {});
    s.meta.version = Math.max(Number(s.meta.version) || 0, seedVersion);
    s.meta.updatedAt = s.meta.updatedAt || s.meta.createdAt || null;
    return s;
  }

  /* ---------- 공개 API ---------- */
  let state = null;
  const subs = new Set();

  const Store = {
    adapter: LocalAdapter,
    blankRecord: blankRecord,
    key: KEY,

    async init(seed, opts) {
      opts = opts || {};
      let raw = await this.adapter.read();
      if (opts.force || !isValid(raw)) {
        raw = clone(seed);
      }
      state = normalize(raw, seed);
      await this.adapter.write(state);
      return state;
    },

    get() { return state; },

    async commit(mutator) {
      const draft = clone(state);
      const result = mutator(draft);
      state = normalize(draft, state);
      await this.adapter.write(state);
      subs.forEach(function (fn) { try { fn(state); } catch (e) { console.error(e); } });
      return result;
    },

    async reset(seed) {
      state = normalize(clone(seed), seed);
      await this.adapter.write(state);
      subs.forEach(function (fn) { fn(state); });
      return state;
    },

    subscribe(fn) { subs.add(fn); return function () { subs.delete(fn); }; }
  };

  window.Store = Store;
})();
