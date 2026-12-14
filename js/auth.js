/* ============================================================
   Auth — 로그인 / 역할 권한 (1차 시안: 데모 인증)
   ------------------------------------------------------------
   실제 배포 시 signIn() 내부만 Supabase Auth 로 교체합니다.
     const { data, error } = await supabase.auth.signInWithPassword({ email, password });
     this.session = { ...ROLES[data.user.user_metadata.role], email: data.user.email };
   역할(role)은 user_metadata 또는 별도 profiles 테이블에서 읽어옵니다.
   ============================================================ */
(function () {
  'use strict';

  const ROLES = {
    admin: {
      id: 'admin',
      name: '총괄 관리자',
      short: '관',
      email: 'admin@globalchurch.org',
      scope: 'all',
      roleLabel: '전체 조회 · 수정',
      note: '모든 해외교회·지역의 현황을 조회하고 수정할 수 있습니다.'
    },
    de: {
      id: 'de',
      name: '독일 담당자',
      short: '독',
      email: 'de@globalchurch.org',
      scope: ['de'],
      roleLabel: '독일만 수정',
      note: '독일 현황만 수정할 수 있고, 다른 해외교회·지역은 열람만 가능합니다.'
    }
  };

  const SKEY = 'global-portal:v1:session';

  const Auth = {
    ROLES: ROLES,
    session: null,

    restore() {
      try {
        const id = sessionStorage.getItem(SKEY);
        if (id && ROLES[id]) {
          this.session = Object.assign({}, ROLES[id], { at: Date.now(), demo: true });
          return this.session;
        }
      } catch (e) { /* sessionStorage 차단 환경 무시 */ }
      return null;
    },

    async signIn(opts) {
      const roleId = opts.roleId;
      if (roleId && ROLES[roleId]) {
        return this._open(ROLES[roleId], true);
      }
      const email = String(opts.id || '').trim().toLowerCase();
      const role = Object.values(ROLES).find(function (r) { return r.email === email; });
      // 계정을 가리지 않고 체험할 수 있도록, 등록된 데모 계정이 없으면
      // 입력한 메일을 그대로 쓰는 '총괄 관리자' 세션으로 열어 줍니다.
      if (!role) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          throw new Error('이메일 형식으로 입력해 주세요.');
        }
        if (!email.endsWith('@globalchurch.org')) {
          throw new Error('등록되지 않은 계정입니다. 데모 계정 또는 아래 체험 버튼을 이용해 주세요.');
        }
      }
      if (String(opts.password || '').length < 4) {
        throw new Error('비밀번호를 4자 이상 입력해 주세요.');
      }
      if (String(opts.password) !== 'demo1234') {
        throw new Error('비밀번호가 일치하지 않습니다. 시안 데모 비밀번호는 demo1234 입니다.');
      }
      const base = role || Object.assign({}, ROLES.admin, { email: email });
      return this._open(base, true);
    },

    _open(role, demo) {
      this.session = Object.assign({}, role, { at: Date.now(), demo: !!demo });
      try { sessionStorage.setItem(SKEY, role.id); } catch (e) {}
      return this.session;
    },

    signOut() {
      this.session = null;
      try { sessionStorage.removeItem(SKEY); } catch (e) {}
    },

    current() { return this.session; },

    canEdit(churchId) {
      const s = this.session;
      if (!s || !churchId) return false;
      if (s.scope === 'all') return true;
      return Array.isArray(s.scope) && s.scope.indexOf(churchId) !== -1;
    },

    canAddChurch() {
      const s = this.session;
      return !!(s && s.scope === 'all');
    },

    editableNames() {
      const s = this.session;
      if (!s) return [];
      if (s.scope === 'all') return null; // 전체
      return s.scope.slice();
    }
  };

  window.Auth = Auth;
})();
