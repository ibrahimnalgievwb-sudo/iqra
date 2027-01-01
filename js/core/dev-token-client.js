"use strict";

(function (root) {
  var FIREBASE_SDK_VER = '11.4.0';
  var ADMIN_EMAIL = 'ibrahimnalgiev.wb@gmail.com';
  var MAX_DEVICES = 10;
  var MAX_FAILED_ATTEMPTS = 5;
  var COOLDOWN_MS = 60 * 1000;

  var OperationType = {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write'
  };

  var _sdkPromise = null;
  var _ctx = null;
  var _failedCount = 0;
  var _cooldownUntil = 0;
  var _connectionChecked = false;
  var _lastDeviceList = [];
  var _authorizedDomains = null;
  var _busy = false;

  function _esc(s) {
    if (typeof esc === 'function') return esc(s);
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  var _escAttr = _esc;

  function _sha256Hex(str) {
    if (typeof crypto === 'undefined' || !crypto || !crypto.subtle) {
      return Promise.reject(new Error('Web Crypto API недоступен в этом браузере'));
    }
    var enc = new TextEncoder();
    return crypto.subtle.digest('SHA-256', enc.encode(String(str || ''))).then(function (buf) {
      var arr = Array.from(new Uint8Array(buf));
      return arr.map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    });
  }

  function _handleFirestoreError(error, operationType, path) {
    var user = _ctx && _ctx.auth ? _ctx.auth.currentUser : null;
    var errInfo = {
      error: error instanceof Error ? error.message : String(error),
      authInfo: {
        userId: user ? user.uid : null,
        email: user ? user.email : null,
        emailVerified: user ? user.emailVerified : null,
        isAnonymous: user ? user.isAnonymous : null,
        tenantId: user ? user.tenantId : null,
        providerInfo: user && Array.isArray(user.providerData)
          ? user.providerData.map(function (p) { return { providerId: p.providerId, email: p.email }; })
          : []
      },
      operationType: operationType,
      path: path || null
    };
    console.error('Firestore Error:', JSON.stringify(errInfo));
    var wrapped = new Error(JSON.stringify(errInfo));
    wrapped.code = error && error.code ? error.code : 'firestore-error';
    throw wrapped;
  }

  function _isVerifiedAdmin(user) {
    return !!(user && user.emailVerified === true && String(user.email || '').toLowerCase() === ADMIN_EMAIL);
  }

  function _initialsFromUser(user) {
    if (!user) return 'Г';
    var name = String(user.displayName || user.email || '').trim();
    if (!name) return 'И';
    var parts = name.split(/[\s@._-]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }

  function getAuthSummary() {
    var user = (_ctx && _ctx.auth) ? _ctx.auth.currentUser : null;
    return {
      sdkReady: !!_ctx,
      signedIn: !!(user && user.emailVerified),
      uid: user ? user.uid : '',
      email: user && user.email ? String(user.email) : '',
      displayName: user && user.displayName ? String(user.displayName) : '',
      emailVerified: !!(user && user.emailVerified),
      initials: _initialsFromUser(user),
      isAdmin: _isVerifiedAdmin(user),
      hostUnauthorized: _isCurrentHostKnownUnauthorized(),
      currentHost: _currentHost()
    };
  }

  function _syncCachedAuthSummary() {
    if (typeof window !== 'undefined') {
      window.__iqraAuthSummary = getAuthSummary();
    }
  }

  function _ensureSdk() {
    if (_ctx) return Promise.resolve(_ctx);
    if (_sdkPromise) return _sdkPromise;

    var base = 'https://www.gstatic.com/firebasejs/' + FIREBASE_SDK_VER + '/';
    _sdkPromise = Promise.all([
      fetch('./firebase-applet-config.json', { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('Не удалось загрузить конфигурацию облачной проверки');
        return r.json();
      }),
      import(/* @vite-ignore */ base + 'firebase-app.js'),
      import(/* @vite-ignore */ base + 'firebase-auth.js'),
      import(/* @vite-ignore */ base + 'firebase-firestore.js')
    ]).then(function (res) {
      var cfg = res[0];
      var fbApp = res[1];
      var fbAuth = res[2];
      var fbFs = res[3];
      var app = fbApp.getApps().length ? fbApp.getApp() : fbApp.initializeApp(cfg);
      var db = fbFs.getFirestore(app, cfg.firestoreDatabaseId);
      var auth = fbAuth.getAuth(app);
      var provider = new fbAuth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      _ctx = { cfg: cfg, app: app, db: db, auth: auth, provider: provider, fbAuth: fbAuth, fbFs: fbFs };

      try {
        fbAuth.onAuthStateChanged(auth, function () { _syncCachedAuthSummary(); });
      } catch (e) {}
      _refreshAuthorizedDomains(cfg);

      if (!_connectionChecked && typeof window !== 'undefined') {
        _connectionChecked = true;
        fbFs.getDocFromServer(fbFs.doc(db, 'test', 'connection')).catch(function (err) {
          if (err && err.message && err.message.indexOf('the client is offline') !== -1) {
            console.error('Please check your Firebase configuration.');
          }
        });
      }
      _syncCachedAuthSummary();
      return _ctx;
    }).catch(function (err) {
      _sdkPromise = null;
      throw err;
    });
    return _sdkPromise;
  }

  function _waitForInitialAuth(ctx) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = setTimeout(function () {
        if (!settled) { settled = true; _syncCachedAuthSummary(); resolve(ctx.auth.currentUser || null); }
      }, 3500);
      var unsub = ctx.fbAuth.onAuthStateChanged(ctx.auth, function (u) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          try { unsub(); } catch (e) {}
          _syncCachedAuthSummary();
          resolve(u || null);
        }
      });
    });
  }

  function _applyUiSync() {
    _syncCachedAuthSummary();
    var active = typeof IqraDevAccess !== 'undefined' && IqraDevAccess.isDeveloperMode();
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.classList.toggle('is-debug', active);
      var fab = document.getElementById('debug-fab');
      if (fab) fab.classList.toggle('visible', active);
    }
    if (typeof renderSettingsArchitecture === 'function') renderSettingsArchitecture();
    if (typeof window !== 'undefined' && window.__iqraApplyProState) {
      try { window.__iqraApplyProState(active); } catch (e) {}
    }
  }

  function _cleanLabel(raw, fallback) {
    var s = String(raw || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
    return s || fallback;
  }

  function _defaultDeviceLabel() {
    var plat = typeof IqraDevAccess !== 'undefined' ? IqraDevAccess.getPlatformLabel() : 'Desktop';
    return plat + ' · Iqra PWA';
  }

  function _currentHost() {
    try {
      return typeof location !== 'undefined' && location.hostname ? String(location.hostname).toLowerCase() : '';
    } catch (e) {
      return '';
    }
  }

  function _refreshAuthorizedDomains(cfg) {
    if (!cfg || !cfg.apiKey || typeof fetch !== 'function') return Promise.resolve(null);
    return fetch('https://identitytoolkit.googleapis.com/v1/projects?key=' + encodeURIComponent(cfg.apiKey), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data && Array.isArray(data.authorizedDomains)) {
          _authorizedDomains = data.authorizedDomains.map(function (d) { return String(d || '').toLowerCase(); });
        }
        return _authorizedDomains;
      })
      .catch(function () { return _authorizedDomains; });
  }

  function _isCurrentHostKnownUnauthorized() {
    var host = _currentHost();
    if (!host || !_authorizedDomains || !_authorizedDomains.length) return false;
    return _authorizedDomains.indexOf(host) === -1;
  }

  function _makeUnauthorizedDomainError() {
    var e = new Error('Домен ' + (_currentHost() || 'текущий сайт') + ' не добавлен в Firebase Auth');
    e.code = 'auth/unauthorized-domain';
    return e;
  }

  function _finishGooglePopup(res) {
    if (!res || !res.user || !res.user.emailVerified) {
      throw new Error('Требуется подтверждённый аккаунт Google');
    }
    _syncCachedAuthSummary();
    return res.user;
  }

  function signInWithGoogle() {
    // Preserve synchronous signInWithPopup click gesture for iOS Safari when SDK is ready.
    if (_ctx) {
      if (_isCurrentHostKnownUnauthorized()) {
        return _refreshAuthorizedDomains(_ctx.cfg).then(function () {
          if (_isCurrentHostKnownUnauthorized()) throw _makeUnauthorizedDomainError();
          return _ctx.fbAuth.signInWithPopup(_ctx.auth, _ctx.provider);
        }).then(_finishGooglePopup);
      }
      return _ctx.fbAuth.signInWithPopup(_ctx.auth, _ctx.provider).then(_finishGooglePopup);
    }
    return _ensureSdk().then(function (ctx) {
      if (_isCurrentHostKnownUnauthorized()) throw _makeUnauthorizedDomainError();
      return ctx.fbAuth.signInWithPopup(ctx.auth, ctx.provider);
    }).then(_finishGooglePopup);
  }

  async function signOutGoogle() {
    var ctx = await _ensureSdk();
    await ctx.fbAuth.signOut(ctx.auth);
    if (typeof IqraDevAccess !== 'undefined') IqraDevAccess.clearVerifiedSession();
    _lastDeviceList = [];
    _applyUiSync();
    return true;
  }

  function _deviceDoc(fs, deviceId, uid, platform, label, secretHash, active, createdAt) {
    return { deviceId: deviceId, ownerUid: uid, platform: platform, label: label, deviceSecretHash: secretHash, active: active, createdAt: createdAt, lastSeenAt: fs.serverTimestamp() };
  }

  function _saveSession(pro, isAdmin, tokenHash, deviceId, count, max, platform, label) {
    IqraDevAccess.setVerifiedSession({ active: true, proAccess: !!pro, isAdmin: !!isAdmin, tokenHash: tokenHash, deviceId: deviceId, deviceCount: count, maxDevices: max || MAX_DEVICES, platform: platform, label: label });
  }

  async function verifyStoredSession() {
    if (typeof IqraDevAccess === 'undefined') return { ok: false, reason: 'missing_module' };
    var ref = IqraDevAccess.getSessionRef();
    if (!ref || !ref.tokenHash) return { ok: false, reason: 'none' };

    try {
      var ctx = await _ensureSdk();
      var user = await _waitForInitialAuth(ctx);
      if (!user || !user.emailVerified) { IqraDevAccess.clearVerifiedSession(); _applyUiSync(); return { ok: false, reason: 'signed_out' }; }

      var deviceId = IqraDevAccess.getInstallId(), secret = IqraDevAccess.getOrCreateDeviceSecret();
      if (!deviceId || !secret) { IqraDevAccess.clearVerifiedSession(); _applyUiSync(); return { ok: false, reason: 'no_device_id' }; }
      var secretHash = await _sha256Hex(secret), tokenPath = 'dev_tokens/' + ref.tokenHash, fs = ctx.fbFs;

      var tokenSnap;
      try { tokenSnap = await fs.getDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash)); } catch (e) { _handleFirestoreError(e, OperationType.GET, tokenPath); }
      if (!tokenSnap || !tokenSnap.exists() || tokenSnap.data().active !== true) { IqraDevAccess.clearVerifiedSession(); _applyUiSync(); return { ok: false, reason: 'revoked' }; }

      var deviceSnap;
      try { deviceSnap = await fs.getDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash, 'devices', deviceId)); } catch (e) { _handleFirestoreError(e, OperationType.GET, tokenPath + '/devices/' + deviceId); }
      if (!deviceSnap || !deviceSnap.exists()) { IqraDevAccess.clearVerifiedSession(); _applyUiSync(); return { ok: false, reason: 'device_removed' }; }

      var dData = deviceSnap.data(), tData = tokenSnap.data(), plat = IqraDevAccess.getPlatformLabel();
      if (dData.active !== true || dData.ownerUid !== user.uid || dData.deviceSecretHash !== secretHash) {
        IqraDevAccess.clearVerifiedSession(); _applyUiSync(); return { ok: false, reason: 'device_mismatch' };
      }

      fs.updateDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash, 'devices', deviceId),
        _deviceDoc(fs, deviceId, dData.ownerUid, plat, dData.label, dData.deviceSecretHash, dData.active, dData.createdAt)).catch(function () {});

      _saveSession(true, _isVerifiedAdmin(user), ref.tokenHash, deviceId, tData.deviceCount, tData.maxDevices, plat, dData.label || ref.label || _defaultDeviceLabel());
      _applyUiSync();
      return { ok: true, count: tData.deviceCount, max: tData.maxDevices };
    } catch (err) {
      return { ok: false, reason: 'network_or_error' };
    }
  }

  async function activateWithToken(rawToken, rawLabel) {
    if (Date.now() < _cooldownUntil) {
      var waitSec = Math.ceil((_cooldownUntil - Date.now()) / 1000);
      return { ok: false, reason: 'cooldown', waitSec: waitSec };
    }
    var check = IqraDevAccess.validateAccessCodeSyntax(rawToken);
    if (!check.valid) {
      _registerFailure();
      return { ok: false, reason: check.reason === 'empty' ? 'empty' : 'format' };
    }

    var ctx = _ctx || await _ensureSdk();
    var user = ctx.auth.currentUser;
    if (!user || !user.emailVerified) {
      user = await signInWithGoogle();
    }

    var compact = IqraDevAccess.normalizeAccessCode(rawToken);
    var tokenHash = await _sha256Hex(compact);
    compact = '';

    var deviceId = IqraDevAccess.getInstallId();
    var secret = IqraDevAccess.getOrCreateDeviceSecret();
    if (!deviceId || !secret) return { ok: false, reason: 'crypto_unavailable' };
    var secretHash = await _sha256Hex(secret);
    var platform = IqraDevAccess.getPlatformLabel();
    var label = _cleanLabel(rawLabel, _defaultDeviceLabel());
    var fs = ctx.fbFs;
    var tokenRef = fs.doc(ctx.db, 'dev_tokens', tokenHash);
    var deviceRef = fs.doc(ctx.db, 'dev_tokens', tokenHash, 'devices', deviceId);
    var adminMode = _isVerifiedAdmin(user);

    var outcome;
    try {
      outcome = await fs.runTransaction(ctx.db, async function (tx) {
        var tokenSnap = await tx.get(tokenRef);
        var deviceSnap = await tx.get(deviceRef);

        if (!tokenSnap.exists()) {
          if (!adminMode) return { ok: false, reason: 'invalid_token' };
          tx.set(tokenRef, {
            tokenHash: tokenHash,
            active: true,
            maxDevices: MAX_DEVICES,
            deviceCount: 1,
            ownerUid: user.uid,
            lastDeviceId: deviceId,
            label: 'Основной токен разработчика',
            scope: 'dev_pro',
            createdAt: fs.serverTimestamp(),
            updatedAt: fs.serverTimestamp()
          });
          tx.set(deviceRef, _deviceDoc(fs, deviceId, user.uid, platform, label, secretHash, true, fs.serverTimestamp()));
          return { ok: true, count: 1, max: MAX_DEVICES, bootstrapped: true };
        }

        var tData = tokenSnap.data();
        if (tData.active !== true) return { ok: false, reason: 'revoked' };

        if (deviceSnap.exists()) {
          var existingDev = deviceSnap.data();
          if (existingDev.ownerUid === user.uid && existingDev.active === true) {
            tx.update(deviceRef, _deviceDoc(fs, deviceId, existingDev.ownerUid, platform, label, existingDev.deviceSecretHash, existingDev.active, existingDev.createdAt));
            return { ok: true, count: tData.deviceCount, max: tData.maxDevices, rebound: true };
          }
          return { ok: false, reason: 'device_blocked' };
        }

        if (tData.deviceCount >= tData.maxDevices || tData.deviceCount >= MAX_DEVICES) {
          return { ok: false, reason: 'limit_reached', count: tData.deviceCount, max: tData.maxDevices };
        }

        var nextCount = tData.deviceCount + 1;
        tx.update(tokenRef, { deviceCount: nextCount, lastDeviceId: deviceId, updatedAt: fs.serverTimestamp() });
        tx.set(deviceRef, _deviceDoc(fs, deviceId, user.uid, platform, label, secretHash, true, fs.serverTimestamp()));
        return { ok: true, count: nextCount, max: tData.maxDevices };
      });
    } catch (err) {
      _handleFirestoreError(err, OperationType.WRITE, 'dev_tokens/' + tokenHash);
    }

    if (!outcome || !outcome.ok) {
      if (outcome && outcome.reason === 'invalid_token') _registerFailure();
      return outcome || { ok: false, reason: 'unknown' };
    }

    _failedCount = 0;
    _cooldownUntil = 0;
    IqraDevAccess.saveSessionRef(tokenHash, label);
    _saveSession(true, adminMode, tokenHash, deviceId, outcome.count, outcome.max, platform, label);
    _applyUiSync();
    return outcome;
  }

  function _registerFailure() {
    _failedCount++;
    if (_failedCount >= MAX_FAILED_ATTEMPTS) {
      _failedCount = 0;
      _cooldownUntil = Date.now() + COOLDOWN_MS;
    }
  }

  async function listBoundDevices() {
    var ref = IqraDevAccess.getSessionRef();
    if (!ref || !ref.tokenHash) return [];
    var ctx = await _ensureSdk();
    var user = ctx.auth.currentUser;
    if (!_isVerifiedAdmin(user)) return [];
    var fs = ctx.fbFs;
    var path = 'dev_tokens/' + ref.tokenHash + '/devices';
    try {
      var q = fs.query(fs.collection(ctx.db, 'dev_tokens', ref.tokenHash, 'devices'), fs.limit(MAX_DEVICES));
      var snap = await fs.getDocs(q);
      _lastDeviceList = snap.docs.map(function (d) {
        var x = d.data();
        return {
          deviceId: x.deviceId || d.id,
          platform: x.platform || 'Desktop',
          label: x.label || 'Устройство',
          active: x.active === true,
          lastSeenMs: x.lastSeenAt && typeof x.lastSeenAt.toMillis === 'function' ? x.lastSeenAt.toMillis() : 0
        };
      });
      _lastDeviceList.sort(function (a, b) { return b.lastSeenMs - a.lastSeenMs; });
      return _lastDeviceList;
    } catch (err) {
      _handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async function releaseDeviceSlot(targetDeviceId) {
    var ref = IqraDevAccess.getSessionRef();
    if (!ref || !ref.tokenHash) {
      IqraDevAccess.clearVerifiedSession();
      _applyUiSync();
      return { ok: true };
    }
    var ctx = await _ensureSdk();
    var user = ctx.auth.currentUser;
    if (!user || !user.emailVerified) {
      user = await signInWithGoogle();
    }
    var myDeviceId = IqraDevAccess.getInstallId();
    var devId = targetDeviceId ? String(targetDeviceId) : myDeviceId;
    var fs = ctx.fbFs;
    var tokenRef = fs.doc(ctx.db, 'dev_tokens', ref.tokenHash);
    var deviceRef = fs.doc(ctx.db, 'dev_tokens', ref.tokenHash, 'devices', devId);

    try {
      var res = await fs.runTransaction(ctx.db, async function (tx) {
        var tSnap = await tx.get(tokenRef);
        var dSnap = await tx.get(deviceRef);
        if (!tSnap.exists()) return { ok: true, count: 0 };
        if (!dSnap.exists()) return { ok: true, count: tSnap.data().deviceCount };
        var nextCount = Math.max(0, Number(tSnap.data().deviceCount || 1) - 1);
        tx.update(tokenRef, {
          deviceCount: nextCount,
          lastDeviceId: devId,
          updatedAt: fs.serverTimestamp()
        });
        tx.delete(deviceRef);
        return { ok: true, count: nextCount, max: tSnap.data().maxDevices || MAX_DEVICES };
      });
      if (devId === myDeviceId) {
        IqraDevAccess.clearVerifiedSession();
      } else {
        var cur = IqraDevAccess.getAccessStatus();
        if (cur.active) _saveSession(cur.proAccess, cur.isAdmin, ref.tokenHash, cur.deviceId, res.count, res.max, cur.platform, cur.label);
      }
      _applyUiSync();
      return res;
    } catch (err) {
      _handleFirestoreError(err, OperationType.DELETE, 'dev_tokens/' + ref.tokenHash + '/devices/' + devId);
    }
  }

  async function setTokenActive(nextActive) {
    var ref = IqraDevAccess.getSessionRef();
    if (!ref || !ref.tokenHash) return { ok: false };
    var ctx = await _ensureSdk();
    var user = ctx.auth.currentUser;
    if (!_isVerifiedAdmin(user)) return { ok: false, reason: 'forbidden' };
    var fs = ctx.fbFs;
    var tokenRef = fs.doc(ctx.db, 'dev_tokens', ref.tokenHash);
    try {
      await fs.updateDoc(tokenRef, {
        active: !!nextActive,
        updatedAt: fs.serverTimestamp()
      });
      if (!nextActive) {
        IqraDevAccess.clearVerifiedSession();
      }
      _applyUiSync();
      return { ok: true, active: !!nextActive };
    } catch (err) {
      _handleFirestoreError(err, OperationType.UPDATE, 'dev_tokens/' + ref.tokenHash);
    }
  }

  function _formatDate(ms) {
    if (!ms) return '—';
    try {
      return new Date(ms).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return '—';
    }
  }

  function _reasonMessage(res) {
    if (!res) return 'Не удалось проверить токен.';
    var map = {
      empty: 'Введите 24-значный токен доступа.',
      format: 'Нужно 24 символа без I, O, l, 0, 1.',
      invalid_token: 'Токен не найден или недействителен.',
      revoked: 'Токен приостановлен владельцем.',
      limit_reached: 'Лимит устройств (' + (res.count || 10) + ' / ' + (res.max || 10) + '). Освободите слот.',
      device_blocked: 'Устройство заблокировано или привязано к другому аккаунту.',
      cooldown: 'Повторите через ' + (res.waitSec || 60) + ' сек.'
    };
    return map[res.reason] || 'Ошибка проверки. Проверьте сеть.';
  }

  function _btn(act, lbl, cls, dis, ico) {
    return '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '" data-click=\'' + act + '\'' + (dis ? ' disabled' : '') + '>' +
      (ico ? '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-' + ico + '"/></svg><span>' + lbl + '</span>' : lbl) + '</button>';
  }

  function _renderAuthIdentityCard(user) {
    if (user && user.emailVerified) {
      return '<div class="auth-profile-card is-signed-in"><div class="auth-avatar" aria-hidden="true">' + _esc(_initialsFromUser(user)) + '</div>' +
        '<div class="auth-profile-meta"><div class="auth-profile-name">' + _esc(user.displayName ? String(user.displayName) : 'Аккаунт Google') +
        ' <span class="auth-verified-tag">Подтверждён</span></div><div class="auth-profile-email">' + _esc(user.email || '') + '</div></div>' +
        _btn('[["signOutDevAccessGoogle"]]', 'Выйти', 'secondary btn-inline') + '</div>';
    }
    return '<div class="auth-hero-card"><div class="auth-hero-top"><div class="auth-avatar is-guest" aria-hidden="true"><svg class="ico ico-sm"><use href="#i-user"/></svg></div>' +
      '<div class="auth-profile-meta"><div class="auth-profile-name">Вход через Google</div><div class="auth-profile-sub">Защищает облачный прогресс и до 10 устройств</div></div></div>' +
      _btn('[["signInDevAccessGoogle"]]', 'Войти через Google', 'auth-google-cta', _busy, 'user') + '</div>';
  }

  function _bindTokenInputUx() {
    if (typeof document === 'undefined') return;
    var inp = document.getElementById('dt-token-input'), hint = document.getElementById('dt-token-meter');
    if (!inp || !hint) return;
    var sync = function () {
      var clean = (typeof IqraDevAccess !== 'undefined' && IqraDevAccess.normalizeAccessCode) ? IqraDevAccess.normalizeAccessCode(inp.value) : String(inp.value || '').replace(/[^a-zA-Z0-9]/g, '');
      var len = clean.length;
      if (!len) { hint.textContent = '24 символа · без пробелов или с дефисами'; hint.className = 'dt-input-hint'; return; }
      var ok = typeof IqraDevAccess !== 'undefined' ? IqraDevAccess.validateAccessCodeSyntax(inp.value).valid : len === 24;
      hint.textContent = ok ? 'Формат верный (24 / 24)' : ('Введено ' + len + ' из 24 символов');
      hint.className = ok ? 'dt-input-hint is-ok' : 'dt-input-hint';
    };
    inp.addEventListener('input', sync);
    sync();
  }

  function _renderModalHtml(statusText, statusKind, user, devices) {
    var st = IqraDevAccess.getAccessStatus(), isAdmin = _isVerifiedAdmin(user), signedIn = !!(user && user.emailVerified);
    var banner = statusText ? '<div class="dt-status dt-status--' + _escAttr(statusKind || 'info') + '" role="status">' + _esc(statusText) + '</div>' : '';
    var bodyHtml = '';

    if (st.active) {
      var used = Math.max(0, Number(st.deviceCount || 0)), max = Math.max(1, Number(st.maxDevices || MAX_DEVICES));
      var devRows = (isAdmin && Array.isArray(devices) && devices.length)
        ? '<div class="dt-devices-list">' + devices.map(function (d) {
            var isMe = d.deviceId === st.deviceId;
            return '<div class="dt-device-row' + (isMe ? ' is-current' : '') + '"><div class="dt-device-meta"><div class="dt-device-title">' + _esc(d.label) +
              (isMe ? ' <span class="dt-me-tag">Это устройство</span>' : '') + '</div><div class="dt-device-sub">' + _esc(d.platform) + ' · ' + _esc(_formatDate(d.lastSeenMs)) + '</div></div>' +
              _btn('[["revokeDevDeviceSlot","' + _escAttr(d.deviceId) + '"]]', 'Отозвать', 'secondary btn-inline') + '</div>';
          }).join('') + '</div>'
        : '';
      bodyHtml = _renderAuthIdentityCard(user) +
        '<div class="dt-active-card"><div class="dt-active-top"><div><div class="dt-active-kicker">Защищённый доступ активен</div><div class="dt-active-title">Разработчик + Подписка Икра+</div></div>' +
        '<div class="dt-slot-count">' + _esc(String(used)) + ' / ' + _esc(String(max)) + '</div></div>' +
        '<progress class="dt-slot-track" value="' + _escAttr(String(used)) + '" max="' + _escAttr(String(max)) + '"></progress>' +
        '<div class="dt-active-sub">' + _esc(st.platform) + ' · ' + _esc(st.label || _defaultDeviceLabel()) + '</div></div>' + banner +
        '<div class="dt-actions">' + _btn('[["closeModal"],["openIqraPlusModal"]]', 'Открыть кабинет «Икра+»') +
        _btn('[["deactivateDevDevice"]]', 'Отвязать устройство', 'secondary') +
        (isAdmin ? _btn('[["toggleDevTokenActive",false]]', 'Приостановить токен', 'secondary') : '') + '</div>' +
        (isAdmin ? '<div class="dt-admin-sec"><div class="dt-sec-title">Устройства (' + _esc(String(used)) + '/' + _esc(String(max)) + ')</div>' + (devRows || '<div class="dt-empty-dev">Список обновится после привязки.</div>') + '</div>' : '');
    } else {
      bodyHtml = '<div class="dt-steps" aria-label="Этапы входа"><div class="dt-step' + (signedIn ? ' is-done' : ' is-active') + '"><span class="dt-step-num">' + (signedIn ? '✓' : '1') + '</span><span>Google-аккаунт</span></div><div class="dt-step-line" aria-hidden="true"></div><div class="dt-step' + (signedIn ? ' is-active' : '') + '"><span class="dt-step-num">2</span><span>Токен доступа</span></div></div>' +
        _renderAuthIdentityCard(user) +
        '<div class="dt-token-box"><div class="dt-field"><label for="dt-token-input">Токен доступа (24 символа)</label><div class="dt-input-wrap">' +
        '<input id="dt-token-input" type="password" autocomplete="off" spellcheck="false" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX">' +
        '<button type="button" class="btn secondary btn-inline dt-eye-btn" data-click=\'[["toggleDevTokenVisibility"]]\' aria-label="Показать или скрыть токен"><svg class="ico ico-sm" aria-hidden="true"><use href="#i-eye"/></svg></button>' +
        '</div><div id="dt-token-meter" class="dt-input-hint">24 символа · без пробелов или с дефисами</div></div>' +
        '<div class="dt-field"><label for="dt-device-label">Название устройства</label><input id="dt-device-label" type="text" maxlength="80" placeholder="' + _escAttr(_defaultDeviceLabel()) + '"></div>' + banner +
        _btn('[["submitDevTokenForm"]]', 'Проверить и подключить', 'dt-submit-btn', _busy, 'key') + '</div>' +
        '<div class="dt-security-note">Токен не хранится в коде: проверяется SHA-256 подпись в защищённой базе, лимит — 10 устройств.</div>';
    }

    return '<div class="modal-head"><div><div class="modal-kicker">Авторизация · до 10 устройств</div><h2 class="modal-title">Аккаунт и доступ Икра+</h2></div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
      '<div class="modal-body-pad dt-modal-body">' + bodyHtml + '</div>';
  }

  async function openModal(statusText, statusKind) {
    if (typeof showModal !== 'function') return;
    var user = null, devices = [];
    try {
      var ctx = await _ensureSdk();
      if (_authorizedDomains === null) await _refreshAuthorizedDomains(ctx.cfg);
      user = ctx.auth.currentUser || await _waitForInitialAuth(ctx);
      if (IqraDevAccess.isDeveloperMode() && _isVerifiedAdmin(user)) devices = await listBoundDevices();
      if (!statusText && !IqraDevAccess.isDeveloperMode() && _isCurrentHostKnownUnauthorized()) {
        statusText = _friendlyAuthError({ code: 'auth/unauthorized-domain' }); statusKind = 'error';
      }
    } catch (e) { statusText = statusText || 'Нет связи с облачной проверкой.'; statusKind = 'error'; }
    showModal(_renderModalHtml(statusText, statusKind, user, devices), { className: 'dev-access-modal' });
    _bindTokenInputUx();
  }

  function _friendlyAuthError(err) {
    var code = err && err.code ? String(err.code) : '';
    var map = {
      'auth/popup-blocked': 'Разрешите всплывающие окна для входа Google.',
      'auth/popup-closed-by-user': 'Окно входа Google закрыто.',
      'auth/network-request-failed': 'Нет подключения к интернету.',
      'auth/unauthorized-domain': 'Домен ' + (_currentHost() || 'сайта') + ' не добавлен в Firebase Auth (Authorized domains).'
    };
    return map[code] || 'Не удалось выполнить вход через Google.';
  }

  async function _runModalOp(fn, okMsg, okKind, errFallback) {
    if (_busy) return;
    _busy = true;
    try {
      var res = await fn();
      _busy = false;
      var msg = typeof okMsg === 'function' ? okMsg(res) : okMsg;
      await openModal(msg.text || msg, msg.kind || okKind || 'ok');
    } catch (err) {
      _busy = false;
      await openModal(errFallback || _friendlyAuthError(err), 'error');
    }
  }

  function handleSignIn() { return _runModalOp(signInWithGoogle, 'Аккаунт Google подключён. Введите токен или откройте «Икра+».', 'ok'); }
  function handleSignOut() { return _runModalOp(signOutGoogle, 'Вы вышли из аккаунта Google.', 'info', 'Не удалось выйти.'); }

  async function handleSubmit() {
    if (_busy) return;
    var inp = document.getElementById('dt-token-input'), lbl = document.getElementById('dt-device-label');
    var raw = inp ? inp.value : '', label = lbl ? lbl.value : '';
    if (inp) inp.value = '';
    try {
      if (Date.now() < _cooldownUntil) return await openModal(_reasonMessage({ reason: 'cooldown', waitSec: Math.ceil((_cooldownUntil - Date.now()) / 1000) }), 'error');
      var pre = IqraDevAccess.validateAccessCodeSyntax(raw);
      if (!pre.valid) { _registerFailure(); return await openModal(_reasonMessage({ reason: pre.reason === 'empty' ? 'empty' : 'format' }), 'error'); }
      _busy = true;
      if (_ctx && (!_ctx.auth.currentUser || !_ctx.auth.currentUser.emailVerified)) await signInWithGoogle();
      var res = await activateWithToken(raw, label);
      _busy = false;
      await openModal(res && res.ok ? (res.bootstrapped ? 'Токен инициализирован (1 / 10).' : ('Доступ активирован (' + res.count + ' / ' + res.max + ').')) : _reasonMessage(res), res && res.ok ? 'ok' : 'error');
    } catch (err) {
      _busy = false;
      await openModal(_friendlyAuthError(err), 'error');
    }
  }

  function handleDeactivateSelf() {
    return _runModalOp(function () { return releaseDeviceSlot(null); }, 'Устройство отвязано, слот освобождён.', 'ok', 'Не удалось освободить слот.');
  }
  function handleRevokeDevice(deviceId) {
    return _runModalOp(function () { return releaseDeviceSlot(deviceId); }, 'Устройство отозвано.', 'ok', 'Не удалось отозвать устройство.');
  }
  function handleToggleTokenActive(nextActive) {
    return _runModalOp(function () { return setTokenActive(nextActive); }, function (r) {
      return (r && r.ok) ? { text: nextActive ? 'Токен снова активен.' : 'Токен приостановлен.', kind: 'ok' } : { text: 'Доступно только владельцу.', kind: 'error' };
    }, 'ok', 'Не удалось обновить статус токена.');
  }

  var api = {
    MAX_DEVICES: MAX_DEVICES,
    OperationType: OperationType,
    getSdkContext: _ensureSdk,
    getAuthSummary: getAuthSummary,
    handleFirestoreError: _handleFirestoreError,
    signInWithGoogle: signInWithGoogle,
    signOutGoogle: signOutGoogle,
    verifyStoredSession: verifyStoredSession,
    activateWithToken: activateWithToken,
    listBoundDevices: listBoundDevices,
    releaseDeviceSlot: releaseDeviceSlot,
    setTokenActive: setTokenActive,
    openModal: openModal,
    handleSignIn: handleSignIn,
    handleSignOut: handleSignOut,
    handleSubmit: handleSubmit,
    handleDeactivateSelf: handleDeactivateSelf,
    handleRevokeDevice: handleRevokeDevice,
    handleToggleTokenActive: handleToggleTokenActive
  };

  if (root) root.IqraDevTokenClient = api;
})(typeof window !== 'undefined' ? window : globalThis);
