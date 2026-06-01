(function(){
'use strict';

const API = '/.netlify/functions/api';
const Auth = window.Auth = {
  _token: null,
  _user: null,

  init() {
    this._token = localStorage.getItem('auth_token');
    if (this._token) this._refreshUser();
    this._injectStyles();
    this._updateNav();
  },

  isLoggedIn() { return !!this._token && !!this._user; },
  getUser() { return this._user; },
  getToken() { return this._token; },

  // ── API calls ──────────────────────────────────────────
  async _api(path, method, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (this._token) headers['Authorization'] = 'Bearer ' + this._token;
    const opts = { method, headers };
    if (body) opts.body = JSON.stringify(body);
    const resp = await fetch(API + path, opts);
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || '请求失败');
    return data;
  },

  async login(email, password) {
    const data = await this._api('/auth/login', 'POST', { email, password });
    this._token = data.token;
    this._user = data.user;
    localStorage.setItem('auth_token', data.token);
    this._updateNav();
    return data.user;
  },

  async register(email, password, nickname) {
    const data = await this._api('/auth/register', 'POST', { email, password, nickname });
    this._token = data.token;
    this._user = data.user;
    localStorage.setItem('auth_token', data.token);
    this._updateNav();
    return data.user;
  },

  async _refreshUser() {
    try {
      const data = await this._api('/auth/me', 'GET');
      this._user = data.user;
      this._updateNav();
    } catch(e) {
      this.logout();
    }
  },

  logout() {
    this._token = null;
    this._user = null;
    localStorage.removeItem('auth_token');
    this._updateNav();
  },

  // ── Favorites ──────────────────────────────────────────
  async getFavorites() {
    return (await this._api('/favorites', 'GET')).favorites || [];
  },

  async addFavorite(cityName, country, citySlug, cityIcon) {
    return (await this._api('/favorites', 'POST', {
      city_name: cityName, country, city_slug: citySlug, city_icon: cityIcon || '🏙️'
    })).favorite;
  },

  async removeFavorite(favId) {
    return await this._api('/favorites/' + favId, 'DELETE');
  },

  async isFavorited(citySlug) {
    try {
      const favs = await this.getFavorites();
      return favs.find(f => f.city_slug === citySlug) || null;
    } catch(e) { return null; }
  },

  // ── Messages ───────────────────────────────────────────
  async getMessages() {
    return (await (await fetch(API + '/messages')).json()).messages || [];
  },

  async postMessage(nickname, content, email, location) {
    return (await this._api('/messages', 'POST', { nickname, content, email, location })).message;
  },

  // ── Subscribe ──────────────────────────────────────────
  async subscribe(email) {
    return await this._api('/subscribe', 'POST', { email });
  },

  // ── UI ─────────────────────────────────────────────────
  _injectStyles() {
    if (document.getElementById('auth-styles')) return;
    const s = document.createElement('style');
    s.id = 'auth-styles';
    s.textContent = `
.auth-overlay{position:fixed;inset:0;background:rgba(0,0,0,.5);backdrop-filter:blur(4px);z-index:9999;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .25s}
.auth-overlay.active{opacity:1;pointer-events:auto}
.auth-modal{background:var(--clr-white,#fff);border-radius:16px;padding:36px 32px;width:400px;max-width:90vw;box-shadow:0 20px 60px rgba(0,0,0,.15);position:relative}
[data-theme="dark"] .auth-modal{background:#1e293b;color:#e2e8f0}
.auth-modal h3{font-size:1.4rem;font-weight:800;margin-bottom:4px;text-align:center}
.auth-sub{text-align:center;color:var(--clr-text-lighter,#94a3b8);font-size:.88rem;margin-bottom:24px}
.auth-field{margin-bottom:16px}
.auth-field label{display:block;font-weight:600;font-size:.85rem;margin-bottom:4px;color:var(--clr-text,#334155)}
.auth-field input{width:100%;padding:10px 14px;border:1.5px solid var(--clr-border,#e2e8f0);border-radius:10px;font-size:.95rem;background:var(--clr-bg,#fff);color:var(--clr-text,#334155);box-sizing:border-box;transition:border .2s}
.auth-field input:focus{outline:none;border-color:#165DFF;box-shadow:0 0 0 3px rgba(22,93,255,.12)}
[data-theme="dark"] .auth-field input{background:#0f172a;border-color:#334155;color:#e2e8f0}
.auth-btn{width:100%;padding:12px;background:#165DFF;color:#fff;border:none;border-radius:10px;font-size:1rem;font-weight:700;cursor:pointer;transition:opacity .2s}
.auth-btn:hover{opacity:.9}
.auth-btn:disabled{opacity:.5;cursor:default}
.auth-switch{text-align:center;margin-top:16px;font-size:.88rem;color:var(--clr-text-lighter,#94a3b8)}
.auth-switch a{color:#165DFF;cursor:pointer;font-weight:600}
.auth-switch a:hover{text-decoration:underline}
.auth-close{position:absolute;top:12px;right:16px;background:none;border:none;font-size:1.5rem;cursor:pointer;color:var(--clr-text-lighter,#94a3b8);line-height:1}
.auth-close:hover{color:var(--clr-text,#334155)}
.auth-error{background:#fef2f2;color:#dc2626;padding:8px 12px;border-radius:8px;font-size:.85rem;margin-bottom:12px;display:none}
.auth-error.show{display:block}
.nav-user{display:flex;align-items:center;gap:8px;cursor:pointer;position:relative}
.nav-user-avatar{width:32px;height:32px;border-radius:50%;background:rgba(22,93,255,.1);display:flex;align-items:center;justify-content:center;font-size:1.1rem}
.nav-user-name{font-weight:600;font-size:.88rem;color:var(--clr-text,#334155)}
.nav-user-dropdown{position:absolute;top:100%;right:0;margin-top:8px;background:var(--clr-white,#fff);border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.12);padding:8px;min-width:160px;z-index:100;display:none}
.nav-user-dropdown.show{display:block}
[data-theme="dark"] .nav-user-dropdown{background:#1e293b;box-shadow:0 8px 30px rgba(0,0,0,.4)}
.nav-user-dropdown a{display:block;padding:10px 14px;border-radius:8px;font-size:.88rem;color:var(--clr-text,#334155);text-decoration:none;cursor:pointer;transition:background .15s}
.nav-user-dropdown a:hover{background:rgba(22,93,255,.06)}
.nav-login-btn{background:#165DFF;color:#fff!important;border:none;padding:8px 18px;border-radius:8px;font-weight:600;font-size:.88rem;cursor:pointer;transition:opacity .2s}
.nav-login-btn:hover{opacity:.9}
.fav-btn{display:inline-flex;align-items:center;gap:6px;padding:8px 16px;border:1.5px solid var(--clr-border,#e2e8f0);border-radius:10px;background:var(--clr-white,#fff);cursor:pointer;font-size:.9rem;font-weight:600;color:var(--clr-text,#334155);transition:all .2s}
.fav-btn:hover{border-color:#165DFF;color:#165DFF}
.fav-btn.favorited{background:#fef2f2;border-color:#ef4444;color:#ef4444}
.fav-btn .fav-icon{font-size:1.1rem}
.toast{position:fixed;bottom:24px;right:24px;background:#0f172a;color:#fff;padding:12px 20px;border-radius:10px;font-size:.9rem;z-index:99999;opacity:0;transform:translateY(10px);transition:all .3s;pointer-events:none}
.toast.show{opacity:1;transform:translateY(0)}
.toast.error{background:#dc2626}
.toast.success{background:#16a34a}
`;
    document.head.appendChild(s);
  },

  _injectModal() {
    if (document.getElementById('authOverlay')) return;
    const html = document.createElement('div');
    html.innerHTML = `
<div class="auth-overlay" id="authOverlay">
  <div class="auth-modal">
    <button class="auth-close" onclick="Auth.closeModal()">✕</button>
    <h3 id="authTitle">🔑 登录</h3>
    <p class="auth-sub" id="authSub">登录后可以收藏城市、同步数据</p>
    <div class="auth-error" id="authError"></div>
    <div class="auth-field" id="nicknameField" style="display:none">
      <label>昵称</label><input type="text" id="authNickname" placeholder="你的旅行昵称" maxlength="20">
    </div>
    <div class="auth-field"><label>邮箱</label><input type="email" id="authEmail" placeholder="your@email.com"></div>
    <div class="auth-field"><label>密码</label><input type="password" id="authPassword" placeholder="至少 6 位"></div>
    <button class="auth-btn" id="authSubmit" onclick="Auth._submit()">登录</button>
    <p class="auth-switch" id="authSwitch">
      还没有账号？<a onclick="Auth.showRegister()">立即注册</a>
    </p>
  </div>
</div>
<div class="toast" id="toast"></div>`;
    document.body.appendChild(html);
  },

  _updateNav() {
    const actions = document.querySelector('.nav-actions');
    if (!actions) return;

    // Remove existing auth elements
    const existing = actions.querySelector('.nav-user, .nav-login-btn');
    if (existing) existing.remove();

    if (this.isLoggedIn()) {
      const u = this._user;
      const el = document.createElement('div');
      el.className = 'nav-user';
      el.innerHTML = `
        <span class="nav-user-avatar">${u.avatar || '🧑'}</span>
        <span class="nav-user-name">${u.nickname}</span>
        <div class="nav-user-dropdown" id="userDropdown">
          <a onclick="Auth.showProfile()">👤 个人中心</a>
          <a href="my-favorites.html">❤️ 我的收藏</a>
          <a onclick="Auth.logout()">🚪 退出登录</a>
        </div>`;
      el.onclick = (e) => {
        e.stopPropagation();
        const dd = document.getElementById('userDropdown');
        if (dd) dd.classList.toggle('show');
      };
      actions.insertBefore(el, actions.firstChild);

      document.addEventListener('click', () => {
        const dd = document.getElementById('userDropdown');
        if (dd) dd.classList.remove('show');
      });
    } else {
      const btn = document.createElement('button');
      btn.className = 'nav-login-btn';
      btn.textContent = '🔑 登录';
      btn.onclick = () => this.showLogin();
      actions.insertBefore(btn, actions.firstChild);
    }
  },

  // ── Modal ──────────────────────────────────────────────
  _mode: 'login',

  showLogin() { this._mode = 'login'; this._renderModal(); },
  showRegister() { this._mode = 'register'; this._renderModal(); },
  closeModal() { document.getElementById('authOverlay')?.classList.remove('active'); },

  _renderModal() {
    this._injectModal();
    const overlay = document.getElementById('authOverlay');
    const title = document.getElementById('authTitle');
    const sub = document.getElementById('authSub');
    const nickField = document.getElementById('nicknameField');
    const submit = document.getElementById('authSubmit');
    const switchEl = document.getElementById('authSwitch');
    const error = document.getElementById('authError');

    error.classList.remove('show');
    overlay.classList.add('active');

    if (this._mode === 'login') {
      title.textContent = '🔑 登录';
      sub.textContent = '登录后可以收藏城市、同步数据';
      nickField.style.display = 'none';
      submit.textContent = '登录';
      switchEl.innerHTML = '还没有账号？<a onclick="Auth.showRegister()">立即注册</a>';
    } else {
      title.textContent = '✨ 注册';
      sub.textContent = '创建账号，开启你的旅行收藏之旅';
      nickField.style.display = 'block';
      submit.textContent = '注册';
      switchEl.innerHTML = '已有账号？<a onclick="Auth.showLogin()">去登录</a>';
    }

    overlay.onclick = (e) => { if (e.target === overlay) this.closeModal(); };
  },

  async _submit() {
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;
    const nickname = document.getElementById('authNickname').value.trim();
    const error = document.getElementById('authError');
    const btn = document.getElementById('authSubmit');
    error.classList.remove('show');

    if (!email || !password) { this._showError('请填写邮箱和密码'); return; }
    if (this._mode === 'register' && !nickname) { this._showError('请填写昵称'); return; }
    if (password.length < 6) { this._showError('密码至少 6 位'); return; }

    btn.disabled = true;
    btn.textContent = '处理中...';
    try {
      if (this._mode === 'login') {
        await this.login(email, password);
      } else {
        await this.register(email, password, nickname);
      }
      this.closeModal();
      this._showToast('✅ 登录成功！', 'success');
      if (window.onAuthChanged) window.onAuthChanged();
    } catch(e) {
      this._showError(e.message);
    }
    btn.disabled = false;
    btn.textContent = this._mode === 'login' ? '登录' : '注册';
  },

  _showError(msg) {
    const error = document.getElementById('authError');
    error.textContent = msg;
    error.classList.add('show');
  },

  _showToast(msg, type) {
    let toast = document.getElementById('toast');
    if (!toast) { this._injectModal(); toast = document.getElementById('toast'); }
    toast.textContent = msg;
    toast.className = 'toast ' + type + ' show';
    setTimeout(() => toast.classList.remove('show'), 3000);
  }
};

// Auto-init
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => Auth.init());
} else {
  Auth.init();
}

})();
