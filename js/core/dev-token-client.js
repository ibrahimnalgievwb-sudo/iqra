"use strict";

(function (root) {
  var FIREBASE_SDK_VER = '11.4.0';
  var ADMIN_EMAIL = 'ibrahimnalgiev.wb@gmail.com';
  var MAX_DEVICES = 10;
  var MAX_FAILED_ATTEMPTS = 5;
  var COOLDOWN_MS = 60 * 1000;
  var VISIT_THROTTLE_MS = 30 * 60 * 1000;
  var UNASSIGNED_DEVICE_ID = 'unassigned_000000';

  var OperationType = { CREATE: 'create', UPDATE: 'update', DELETE: 'delete', LIST: 'list', GET: 'get', WRITE: 'write' };

  var _sdkPromise = null;
  var _ctx = null;
  var _failedCount = 0;
  var _cooldownUntil = 0;
  var _connectionChecked = false;
  var _lastDeviceList = [];
  var _authorizedDomains = null;
  var _busy = false;
  var _autoVerifyInFlight = false;
  var _lastVisitLoggedAt = 0;
  var _listenersBound = false;

  function _esc(s) {
    if (typeof esc === 'function') return esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  var _escAttr = _esc;

  function _sha256Hex(str) {
    if (typeof crypto === 'undefined' || !crypto || !crypto.subtle) {
      return Promise.reject(new Error('Web Crypto API недоступен'));
    }
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(str || ''))).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    });
  }

  function _toMs(ts) { return ts && ts.toMillis ? ts.toMillis() : 0; }
  function _mapVisit(d) {
    var x = d.data();
    return { visitId: x.visitId || d.id, deviceId: x.deviceId || '', platform: x.platform || 'Desktop', label: x.label || 'Устройство', event: x.event || 'visit', createdMs: _toMs(x.createdAt) };
  }
  function _clearIfCurrent(hash) {
    var ref = IqraDevAccess.getSessionRef();
    if (ref && ref.tokenHash === hash) IqraDevAccess.clearVerifiedSession(false);
  }
  function _randVisitId() {
    if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') return 'v_' + crypto.randomUUID().replace(/-/g, '').slice(0, 24);
    return 'v_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 12);
  }

  function _handleFirestoreError(err, op, path) {
    var user = _ctx && _ctx.auth ? _ctx.auth.currentUser : null;
    var info = { error: err instanceof Error ? err.message : String(err), code: (err && err.code) || 'firestore-error', authState: { signedIn: !!user, emailVerified: !!(user && user.emailVerified), isAnonymous: !!(user && user.isAnonymous) }, operationType: op, path: path || null };
    console.error('Firestore Error:', info.code, info.operationType, info.path);
    var w = new Error(JSON.stringify(info)); w.code = info.code; throw w;
  }

  function _isVerifiedAdmin(user) {
    return !!(user && user.emailVerified === true && String(user.email || '').toLowerCase() === ADMIN_EMAIL);
  }

  function _initialsFromUser(user) {
    if (!user) return 'Г';
    var name = String(user.displayName || user.email || '').trim();
    if (!name) return 'И';
    var parts = name.split(/[\s@._-]+/).filter(Boolean);
    return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : name.slice(0, 2).toUpperCase();
  }

  function _currentHost() {
    try { return typeof location !== 'undefined' && location.hostname ? String(location.hostname).toLowerCase() : ''; } catch (e) { return ''; }
  }

  function _isCurrentHostKnownUnauthorized() {
    var host = _currentHost();
    return !!(host && _authorizedDomains && _authorizedDomains.length && _authorizedDomains.indexOf(host) === -1);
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
    if (typeof window !== 'undefined') window.__iqraAuthSummary = getAuthSummary();
  }

  function _applyUiSync() {
    _syncCachedAuthSummary();
    var devActive = typeof IqraDevAccess !== 'undefined' && IqraDevAccess.isDeveloperMode();
    var proActive = typeof IqraDevAccess !== 'undefined' && IqraDevAccess.hasProAccess();
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.classList.toggle('is-debug', devActive);
      var fab = document.getElementById('debug-fab');
      if (fab) fab.classList.toggle('visible', devActive);
    }
    if (typeof renderSettingsArchitecture === 'function') renderSettingsArchitecture();
    if (typeof window !== 'undefined' && window.__iqraApplyProState) {
      try { window.__iqraApplyProState(proActive); } catch (e) {}
    }
  }

  function _bindGlobalResumeListeners() {
    if (_listenersBound || typeof window === 'undefined') return;
    _listenersBound = true;
    var retry = function () {
      if (typeof IqraDevAccess === 'undefined' || !IqraDevAccess.hasStoredSessionRef() || IqraDevAccess.hasProAccess()) return;
      if (!_autoVerifyInFlight) verifyStoredSession();
    };
    window.addEventListener('online', retry);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') retry();
      });
    }
  }

  function _ensureSdk() {
    if (_ctx) return Promise.resolve(_ctx);
    if (_sdkPromise) return _sdkPromise;
    var base = 'https://www.gstatic.com/firebasejs/' + FIREBASE_SDK_VER + '/';
    _sdkPromise = Promise.all([
      fetch('./firebase-applet-config.json', { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('Не удалось загрузить конфигурацию');
        return r.json();
      }),
      import(/* @vite-ignore */ base + 'firebase-app.js'),
      import(/* @vite-ignore */ base + 'firebase-auth.js'),
      import(/* @vite-ignore */ base + 'firebase-firestore.js')
    ]).then(function (res) {
      var cfg = res[0], fbApp = res[1], fbAuth = res[2], fbFs = res[3];
      var app = fbApp.getApps().length ? fbApp.getApp() : fbApp.initializeApp(cfg);
      var db = fbFs.getFirestore(app, cfg.firestoreDatabaseId);
      var auth = fbAuth.getAuth(app);
      if (fbAuth.setPersistence && fbAuth.browserLocalPersistence) {
        fbAuth.setPersistence(auth, fbAuth.browserLocalPersistence).catch(function () {});
      }
      var provider = new fbAuth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      _ctx = { cfg: cfg, app: app, db: db, auth: auth, provider: provider, fbAuth: fbAuth, fbFs: fbFs };
      _bindGlobalResumeListeners();

      try {
        fbAuth.onAuthStateChanged(auth, function (u) {
          _syncCachedAuthSummary();
          _applyUiSync();
          if (u && u.emailVerified && typeof IqraDevAccess !== 'undefined' && IqraDevAccess.hasStoredSessionRef() && !IqraDevAccess.hasProAccess() && !_autoVerifyInFlight) {
            verifyStoredSession();
          }
        });
      } catch (e) {}
      _refreshAuthorizedDomains(cfg);

      if (!_connectionChecked && typeof window !== 'undefined') {
        _connectionChecked = true;
        fbFs.getDocFromServer(fbFs.doc(db, 'test', 'connection')).catch(function (err) {
          if (err && err.message && err.message.indexOf('the client is offline') !== -1) console.error('Please check your Firebase configuration.');
        });
      }
      _syncCachedAuthSummary();
      return _ctx;
    }).catch(function (err) { _sdkPromise = null; throw err; });
    return _sdkPromise;
  }

  function _waitForInitialAuth(ctx, ms) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = setTimeout(function () { if (!settled) { settled = true; _syncCachedAuthSummary(); resolve(ctx.auth.currentUser || null); } }, ms || 2500);
      var unsub = ctx.fbAuth.onAuthStateChanged(ctx.auth, function (u) {
        if (!settled) { settled = true; clearTimeout(timer); try { unsub(); } catch (e) {} _syncCachedAuthSummary(); resolve(u || null); }
      });
    });
  }

  function _cleanLabel(raw, fallback) { return String(raw || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80) || fallback; }
  function _defaultDeviceLabel() { return (typeof IqraDevAccess !== 'undefined' ? IqraDevAccess.getPlatformLabel() : 'Desktop') + ' · Iqra PWA'; }

  function _refreshAuthorizedDomains(cfg) {
    if (!cfg || !cfg.apiKey || typeof fetch !== 'function') return Promise.resolve(null);
    return fetch('https://identitytoolkit.googleapis.com/v1/projects?key=' + encodeURIComponent(cfg.apiKey), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && Array.isArray(d.authorizedDomains)) _authorizedDomains = d.authorizedDomains.map(function (x) { return String(x || '').toLowerCase(); }); return _authorizedDomains; })
      .catch(function () { return _authorizedDomains; });
  }

  function _makeUnauthorizedDomainError() {
    var e = new Error('Домен ' + (_currentHost() || 'текущий сайт') + ' не добавлен в Firebase Auth');
    e.code = 'auth/unauthorized-domain';
    return e;
  }

  function _finishGooglePopup(res) {
    if (!res || !res.user || !res.user.emailVerified) throw new Error('Требуется подтверждённый аккаунт Google');
    _syncCachedAuthSummary();
    return res.user;
  }

  function signInWithGoogle() {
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
    // Keep sessionRef on device so signing back in restores access without re-typing the token!
    if (typeof IqraDevAccess !== 'undefined') IqraDevAccess.suspendVerifiedSession();
    _lastDeviceList = [];
    _applyUiSync();
    return true;
  }

  function _deviceDoc(fs, deviceId, uid, platform, label, secretHash, active, createdAt) {
    return { deviceId: deviceId, ownerUid: uid, platform: platform, label: label, deviceSecretHash: secretHash, active: active, createdAt: createdAt, lastSeenAt: fs.serverTimestamp() };
  }

  function _recordVisit(ctx, tokenHash, deviceId, uid, platform, label, event) {
    try {
      var fs = ctx.fbFs;
      var visitId = _randVisitId();
      var ev = (event === 'activation' || event === 'rebind') ? event : 'visit';
      return fs.setDoc(fs.doc(ctx.db, 'dev_tokens', tokenHash, 'visits', visitId), {
        visitId: visitId, deviceId: deviceId, ownerUid: uid, platform: platform,
        label: _cleanLabel(label, platform + ' · Iqra'), event: ev, createdAt: fs.serverTimestamp()
      }).catch(function () {});
    } catch (e) { return Promise.resolve(); }
  }

  function _saveSession(scope, isAdmin, tokenHash, devId, count, max, plat, lbl) {
    var sc = scope === 'pro' ? 'pro' : 'dev_pro';
    IqraDevAccess.setVerifiedSession({ active: true, proAccess: true, devAccess: (sc !== 'pro' || !!isAdmin), scope: sc, isAdmin: !!isAdmin, tokenHash: tokenHash, deviceId: devId, deviceCount: count, maxDevices: max || MAX_DEVICES, platform: plat, label: lbl });
  }
  function _suspend() { IqraDevAccess.suspendVerifiedSession(); _applyUiSync(); }
  function _clearSync() { IqraDevAccess.clearVerifiedSession(false); _applyUiSync(); }
  async function verifyStoredSession() {
    if (typeof IqraDevAccess === 'undefined' || _autoVerifyInFlight) return { ok: false, reason: 'busy_or_missing' };
    _autoVerifyInFlight = true;
    try {
      if (IqraDevAccess.hydrateFromMirror) await IqraDevAccess.hydrateFromMirror();
      var ref = IqraDevAccess.getSessionRef();
      if (!ref || !ref.tokenHash) return { ok: false, reason: 'none' };
      var ctx = await _ensureSdk(), u = await _waitForInitialAuth(ctx);
      if (!u || !u.emailVerified) { _suspend(); return { ok: false, reason: 'signed_out' }; }
      var devId = IqraDevAccess.getInstallId(), sec = IqraDevAccess.getOrCreateDeviceSecret();
      if (!devId || !sec) { _suspend(); return { ok: false, reason: 'no_device_id' }; }
      var sHash = await _sha256Hex(sec), tp = 'dev_tokens/' + ref.tokenHash, fs = ctx.fbFs, tSnap, dSnap;
      try { tSnap = await fs.getDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash)); } catch (e) { _handleFirestoreError(e, OperationType.GET, tp); }
      if (!tSnap || !tSnap.exists() || tSnap.data().active !== true) { _clearSync(); return { ok: false, reason: 'revoked' }; }
      try { dSnap = await fs.getDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash, 'devices', devId)); } catch (e) { _handleFirestoreError(e, OperationType.GET, tp + '/devices/' + devId); }
      if (!dSnap || !dSnap.exists()) { _clearSync(); return { ok: false, reason: 'device_removed' }; }
      var d = dSnap.data(), t = tSnap.data(), plat = IqraDevAccess.getPlatformLabel();
      if (d.active !== true || d.ownerUid !== u.uid || d.deviceSecretHash !== sHash) { _clearSync(); return { ok: false, reason: 'device_mismatch' }; }
      var lbl = d.label || ref.label || _defaultDeviceLabel();
      fs.updateDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash, 'devices', devId), _deviceDoc(fs, devId, d.ownerUid, plat, lbl, d.deviceSecretHash, d.active, d.createdAt)).catch(function () {});
      if (Date.now() - _lastVisitLoggedAt > VISIT_THROTTLE_MS) { _lastVisitLoggedAt = Date.now(); _recordVisit(ctx, ref.tokenHash, devId, u.uid, plat, lbl, 'visit'); }
      IqraDevAccess.saveSessionRef(ref.tokenHash, lbl, { scope: t.scope || 'dev_pro', uid: u.uid });
      _saveSession(t.scope || 'dev_pro', _isVerifiedAdmin(u), ref.tokenHash, devId, t.deviceCount, t.maxDevices, plat, lbl);
      _applyUiSync();
      return { ok: true, count: t.deviceCount, max: t.maxDevices, scope: t.scope || 'dev_pro' };
    } catch (err) { return { ok: false, reason: 'network_or_error' }; } finally { _autoVerifyInFlight = false; }
  }
  async function _bindDeviceTransaction(ctx, u, tokenHash, rawLabel, allowAdminBootstrap) {
    var devId = IqraDevAccess.getInstallId(), sec = IqraDevAccess.getOrCreateDeviceSecret();
    if (!devId || !sec) return { ok: false, reason: 'crypto_unavailable' };
    var sHash = await _sha256Hex(sec), plat = IqraDevAccess.getPlatformLabel(), lbl = _cleanLabel(rawLabel, _defaultDeviceLabel());
    var fs = ctx.fbFs, tRef = fs.doc(ctx.db, 'dev_tokens', tokenHash), dRef = fs.doc(ctx.db, 'dev_tokens', tokenHash, 'devices', devId), admin = _isVerifiedAdmin(u), out;
    try {
      out = await fs.runTransaction(ctx.db, async function (tx) {
        var tSnap = await tx.get(tRef), dSnap = await tx.get(dRef);
        if (!tSnap.exists()) {
          if (!admin || !allowAdminBootstrap) return { ok: false, reason: 'invalid_token' };
          tx.set(tRef, { tokenHash: tokenHash, active: true, maxDevices: MAX_DEVICES, deviceCount: 1, ownerUid: u.uid, lastDeviceId: devId, label: 'Основной токен разработчика', scope: 'dev_pro', createdAt: fs.serverTimestamp(), updatedAt: fs.serverTimestamp() });
          tx.set(dRef, _deviceDoc(fs, devId, u.uid, plat, lbl, sHash, true, fs.serverTimestamp()));
          return { ok: true, count: 1, max: MAX_DEVICES, scope: 'dev_pro', bootstrapped: true };
        }
        var t = tSnap.data(), sc = t.scope === 'pro' ? 'pro' : 'dev_pro';
        if (t.active !== true) return { ok: false, reason: 'revoked' };
        if (dSnap.exists()) {
          var ex = dSnap.data();
          if (ex.ownerUid === u.uid && ex.active === true) { tx.update(dRef, _deviceDoc(fs, devId, ex.ownerUid, plat, lbl, ex.deviceSecretHash, ex.active, ex.createdAt)); return { ok: true, count: t.deviceCount, max: t.maxDevices, scope: sc, rebound: true }; }
          return { ok: false, reason: 'device_blocked' };
        }
        if (t.deviceCount >= t.maxDevices || t.deviceCount >= MAX_DEVICES) return { ok: false, reason: 'limit_reached', count: t.deviceCount, max: t.maxDevices };
        var next = t.deviceCount + 1;
        tx.update(tRef, { deviceCount: next, lastDeviceId: devId, updatedAt: fs.serverTimestamp() });
        tx.set(dRef, _deviceDoc(fs, devId, u.uid, plat, lbl, sHash, true, fs.serverTimestamp()));
        return { ok: true, count: next, max: t.maxDevices, scope: sc };
      });
    } catch (err) { _handleFirestoreError(err, OperationType.WRITE, 'dev_tokens/' + tokenHash); }
    if (!out || !out.ok) return out || { ok: false, reason: 'unknown' };
    _lastVisitLoggedAt = Date.now();
    _recordVisit(ctx, tokenHash, devId, u.uid, plat, lbl, out.rebound ? 'rebind' : 'activation');
    IqraDevAccess.saveSessionRef(tokenHash, lbl, { scope: out.scope, uid: u.uid });
    _saveSession(out.scope, admin, tokenHash, devId, out.count, out.max, plat, lbl);
    _applyUiSync();
    return out;
  }

  async function activateWithToken(rawToken, rawLabel) {
    if (Date.now() < _cooldownUntil) return { ok: false, reason: 'cooldown', waitSec: Math.ceil((_cooldownUntil - Date.now()) / 1000) };
    var check = IqraDevAccess.validateAccessCodeSyntax(rawToken);
    if (!check.valid) { _registerFailure(); return { ok: false, reason: check.reason === 'empty' ? 'empty' : 'format' }; }
    var ctx = _ctx || await _ensureSdk();
    var user = ctx.auth.currentUser;
    if (!user || !user.emailVerified) user = await signInWithGoogle();
    var compact = IqraDevAccess.normalizeAccessCode(rawToken);
    var tokenHash = await _sha256Hex(compact);
    compact = '';
    var outcome = await _bindDeviceTransaction(ctx, user, tokenHash, rawLabel, true);
    if (!outcome || !outcome.ok) {
      if (outcome && outcome.reason === 'invalid_token') _registerFailure();
      return outcome;
    }
    _failedCount = 0; _cooldownUntil = 0;
    return outcome;
  }

  function _registerFailure() {
    _failedCount++;
    if (_failedCount >= MAX_FAILED_ATTEMPTS) { _failedCount = 0; _cooldownUntil = Date.now() + COOLDOWN_MS; }
  }

  async function _requireAdminCtx() {
    var ctx = await _ensureSdk();
    var user = ctx.auth.currentUser || await _waitForInitialAuth(ctx);
    if (!_isVerifiedAdmin(user)) throw new Error('admin_required');
    return { ctx: ctx, user: user, fs: ctx.fbFs };
  }

  function _subCol(a, h, s) { return a.fs.collection(a.ctx.db, 'dev_tokens', h, s); }
  function _subDoc(a, h, s, id) { return a.fs.doc(a.ctx.db, 'dev_tokens', h, s, id); }
  async function listTokenDevices(h) {
    var refHash = h || (IqraDevAccess.getSessionRef() || {}).tokenHash;
    if (!refHash) return [];
    var a = await _requireAdminCtx().catch(function () { return null; });
    if (!a) return [];
    try {
      var snap = await a.fs.getDocs(a.fs.query(_subCol(a, refHash, 'devices'), a.fs.limit(MAX_DEVICES)));
      var list = snap.docs.map(function (d) {
        var x = d.data();
        return { deviceId: x.deviceId || d.id, platform: x.platform || 'Desktop', label: x.label || 'Устройство', active: x.active === true, createdMs: _toMs(x.createdAt), lastSeenMs: _toMs(x.lastSeenAt) };
      }).sort(function (x, y) { return y.lastSeenMs - x.lastSeenMs; });
      if (!h) _lastDeviceList = list;
      return list;
    } catch (err) { _handleFirestoreError(err, OperationType.LIST, 'dev_tokens/' + refHash + '/devices'); }
  }
  function listBoundDevices() { return listTokenDevices(null); }
  async function listTokenVisits(h) {
    if (!h) return [];
    var a = await _requireAdminCtx(), col = _subCol(a, h, 'visits');
    try { return (await a.fs.getDocs(a.fs.query(col, a.fs.orderBy('createdAt', 'desc'), a.fs.limit(30)))).docs.map(_mapVisit); }
    catch (err) {
      try { return (await a.fs.getDocs(a.fs.query(col, a.fs.limit(30)))).docs.map(_mapVisit).sort(function (x, y) { return y.createdMs - x.createdMs; }); }
      catch (e2) { _handleFirestoreError(e2, OperationType.LIST, 'dev_tokens/' + h + '/visits'); }
    }
  }
  async function deleteTokenVisit(h, vid) {
    var a = await _requireAdminCtx();
    try { await a.fs.deleteDoc(_subDoc(a, h, 'visits', vid)); return { ok: true }; }
    catch (err) { _handleFirestoreError(err, OperationType.DELETE, 'dev_tokens/' + h + '/visits/' + vid); }
  }
  async function clearTokenVisits(h) {
    var a = await _requireAdminCtx(), visits = await listTokenVisits(h);
    if (!visits.length) return { ok: true, deleted: 0 };
    var batch = a.fs.writeBatch(a.ctx.db);
    visits.forEach(function (v) { batch.delete(_subDoc(a, h, 'visits', v.visitId)); });
    try { await batch.commit(); return { ok: true, deleted: visits.length }; }
    catch (err) { _handleFirestoreError(err, OperationType.DELETE, 'dev_tokens/' + h + '/visits'); }
  }
  async function releaseDeviceSlot(targetDeviceId, specificTokenHash) {
    var refHash = specificTokenHash || (IqraDevAccess.getSessionRef() || {}).tokenHash;
    if (!refHash) { IqraDevAccess.clearVerifiedSession(false); _applyUiSync(); return { ok: true }; }
    var ctx = await _ensureSdk();
    if (!ctx.auth.currentUser) await signInWithGoogle();
    var myId = IqraDevAccess.getInstallId(), devId = targetDeviceId ? String(targetDeviceId) : myId, fs = ctx.fbFs;
    var tokenRef = fs.doc(ctx.db, 'dev_tokens', refHash), deviceRef = fs.doc(ctx.db, 'dev_tokens', refHash, 'devices', devId);
    try {
      var res = await fs.runTransaction(ctx.db, async function (tx) {
        var tSnap = await tx.get(tokenRef), dSnap = await tx.get(deviceRef);
        if (!tSnap.exists()) return { ok: true, count: 0 };
        if (!dSnap.exists()) return { ok: true, count: tSnap.data().deviceCount };
        var nextCount = Math.max(0, Number(tSnap.data().deviceCount || 1) - 1);
        tx.update(tokenRef, { deviceCount: nextCount, lastDeviceId: devId, updatedAt: fs.serverTimestamp() });
        tx.delete(deviceRef);
        return { ok: true, count: nextCount, max: tSnap.data().maxDevices || MAX_DEVICES };
      });
      var curRef = IqraDevAccess.getSessionRef();
      if (devId === myId && curRef && curRef.tokenHash === refHash) IqraDevAccess.clearVerifiedSession(false);
      else if (curRef && curRef.tokenHash === refHash) {
        var cur = IqraDevAccess.getAccessStatus();
        if (cur.active) _saveSession(cur.scope, cur.isAdmin, refHash, cur.deviceId, res.count, res.max, cur.platform, cur.label);
      }
      _applyUiSync();
      return res;
    } catch (err) { _handleFirestoreError(err, OperationType.DELETE, 'dev_tokens/' + refHash + '/devices/' + devId); }
  }
  async function setTokenActive(nextActive, specificTokenHash) {
    var refHash = specificTokenHash || (IqraDevAccess.getSessionRef() || {}).tokenHash;
    if (!refHash) return { ok: false };
    var a = await _requireAdminCtx();
    try {
      await a.fs.updateDoc(_tRef(a, refHash), { active: !!nextActive, updatedAt: a.fs.serverTimestamp() });
      if (!nextActive) _clearIfCurrent(refHash);
      _applyUiSync();
      return { ok: true, active: !!nextActive };
    } catch (err) { _handleFirestoreError(err, OperationType.UPDATE, 'dev_tokens/' + refHash); }
  }

  function _tRef(a, h) { return a.fs.doc(a.ctx.db, 'dev_tokens', h); }
  function _aRef(a, h) { return a.fs.doc(a.ctx.db, 'dev_admin_tokens', h); }

  async function listVaultTokens() {
    var a = await _requireAdminCtx();
    try {
      var res = await Promise.all([
        a.fs.getDocs(a.fs.query(a.fs.collection(a.ctx.db, 'dev_admin_tokens'), a.fs.limit(100))),
        a.fs.getDocs(a.fs.query(a.fs.collection(a.ctx.db, 'dev_tokens'), a.fs.limit(100)))
      ]);
      var metaMap = {};
      res[1].docs.forEach(function (d) { metaMap[d.id] = d.data(); });
      return res[0].docs.map(function (d) {
        var x = d.data(), m = metaMap[d.id] || {};
        return {
          tokenHash: x.tokenHash || d.id, codeFormatted: x.codeFormatted || '',
          label: x.label || m.label || 'Токен доступа', scope: x.scope === 'dev_pro' ? 'dev_pro' : 'pro',
          active: m.active !== undefined ? m.active === true : x.active === true,
          notes: x.notes || '', deviceCount: Number(m.deviceCount || 0), maxDevices: Number(m.maxDevices || MAX_DEVICES),
          createdMs: _toMs(x.createdAt), updatedMs: _toMs(m.updatedAt || x.updatedAt)
        };
      }).sort(function (x, y) { return x.createdMs - y.createdMs; });
    } catch (err) { _handleFirestoreError(err, OperationType.LIST, 'dev_admin_tokens'); }
  }

  async function mintVaultTokens(opts) {
    var a = await _requireAdminCtx(), count = Math.max(1, Math.min(20, parseInt(opts && opts.count || 1, 10) || 1));
    var scope = (opts && opts.scope === 'dev_pro') ? 'dev_pro' : 'pro';
    var baseLabel = _cleanLabel(opts && opts.labelPrefix, scope === 'dev_pro' ? 'Dev + Икра+' : 'Икра+ Безлимит');
    var notes = String(opts && opts.notes || '').trim().slice(0, 240);
    var startNum = Math.max(1, parseInt(opts && opts.startIndex || 1, 10) || 1);
    var batch = a.fs.writeBatch(a.ctx.db), created = [];
    for (var i = 0; i < count; i++) {
      var gen = IqraDevAccess.generateAccessCode(), h = await _sha256Hex(gen.compact);
      var lbl = count > 1 ? (baseLabel + ' #' + (startNum + i)).slice(0, 80) : baseLabel, ts = a.fs.serverTimestamp();
      batch.set(_tRef(a, h), { tokenHash: h, active: true, maxDevices: MAX_DEVICES, deviceCount: 0, ownerUid: a.user.uid, lastDeviceId: UNASSIGNED_DEVICE_ID, label: lbl, scope: scope, createdAt: ts, updatedAt: ts });
      batch.set(_aRef(a, h), { tokenHash: h, codeFormatted: gen.formatted, label: lbl, scope: scope, active: true, notes: notes, ownerUid: a.user.uid, createdAt: ts, updatedAt: ts });
      created.push({ tokenHash: h, label: lbl, scope: scope });
    }
    try { await batch.commit(); return { ok: true, count: created.length, items: created }; }
    catch (err) { _handleFirestoreError(err, OperationType.WRITE, 'dev_admin_tokens'); }
  }

  async function toggleVaultToken(h, nextActive) {
    var a = await _requireAdminCtx(), batch = a.fs.writeBatch(a.ctx.db), ts = a.fs.serverTimestamp();
    batch.update(_tRef(a, h), { active: !!nextActive, updatedAt: ts });
    batch.update(_aRef(a, h), { active: !!nextActive, updatedAt: ts });
    try {
      await batch.commit();
      if (!nextActive) _clearIfCurrent(h);
      _applyUiSync();
      return { ok: true, active: !!nextActive };
    } catch (err) { _handleFirestoreError(err, OperationType.UPDATE, 'dev_admin_tokens/' + h); }
  }

  async function deleteVaultToken(h) {
    var a = await _requireAdminCtx(), batch = a.fs.writeBatch(a.ctx.db), tRef = _tRef(a, h);
    try {
      if ((await a.fs.getDoc(tRef)).exists()) batch.update(tRef, { active: false, updatedAt: a.fs.serverTimestamp() });
      batch.delete(_aRef(a, h));
      await batch.commit();
      _clearIfCurrent(h);
      _applyUiSync();
      return { ok: true };
    } catch (err) { _handleFirestoreError(err, OperationType.DELETE, 'dev_admin_tokens/' + h); }
  }

  async function rebindCurrentDeviceToAdminToken(h) {
    var a = await _requireAdminCtx();
    return _bindDeviceTransaction(a.ctx, a.user, h, _defaultDeviceLabel(), false);
  }

  function _formatDate(ms) {
    if (!ms) return '—';
    try { return new Date(ms).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return '—'; }
  }

  function _reasonMessage(res) {
    var map = {
      empty: 'Введите 24-значный токен доступа.',
      format: 'Нужно 24 символа без I, O, l, 0, 1.',
      invalid_token: 'Токен не найден или недействителен.',
      revoked: 'Токен приостановлен владельцем.',
      limit_reached: 'Лимит устройств (' + ((res && res.count) || 10) + ' / ' + ((res && res.max) || 10) + '). Освободите слот.',
      device_blocked: 'Устройство заблокировано или привязано к другому аккаунту.',
      cooldown: 'Повторите через ' + ((res && res.waitSec) || 60) + ' сек.'
    };
    return map[(res && res.reason) || ''] || 'Ошибка проверки. Проверьте сеть.';
  }

  function _toast(m) { if (typeof showMarkToast === 'function') showMarkToast(m); }
  function _btn(act, lbl, cls, dis, ico) {
    return '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '" data-click=\'' + act + '\'' + (dis ? ' disabled' : '') + '>' +
      (ico ? '<svg class="ico ico-sm" aria-hidden="true"><use href="#i-' + ico + '"/></svg><span>' + lbl + '</span>' : lbl) + '</button>';
  }
  function _renderAuthIdentityCard(u) {
    if (u && u.emailVerified) {
      return '<div class="auth-profile-card is-signed-in"><div class="auth-avatar" aria-hidden="true">' + _esc(_initialsFromUser(u)) + '</div>' +
        '<div class="auth-profile-meta"><div class="auth-profile-name">' + _esc(u.displayName ? String(u.displayName) : 'Аккаунт Google') +
        ' <span class="auth-verified-tag">Подтверждён</span></div><div class="auth-profile-email">' + _esc(u.email || '') + '</div></div>' +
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
      var clean = IqraDevAccess.normalizeAccessCode(inp.value), len = clean.length;
      if (!len) { hint.textContent = '24 символа · вводится один раз на устройстве'; hint.className = 'dt-input-hint'; return; }
      var ok = IqraDevAccess.validateAccessCodeSyntax(inp.value).valid;
      hint.textContent = ok ? 'Формат верный (24 / 24)' : ('Введено ' + len + ' из 24 символов');
      hint.className = ok ? 'dt-input-hint is-ok' : 'dt-input-hint';
    };
    inp.addEventListener('input', sync); sync();
  }

  function _renderModalHtml(statusText, statusKind, user, devices) {
    var st = IqraDevAccess.getAccessStatus(), isAdmin = _isVerifiedAdmin(user), signedIn = !!(user && user.emailVerified);
    var banner = statusText ? '<div class="dt-status dt-status--' + _escAttr(statusKind || 'info') + '" role="status">' + _esc(statusText) + '</div>' : '';
    var bodyHtml = '';

    if (st.active) {
      var used = Math.max(0, Number(st.deviceCount || 0)), max = Math.max(1, Number(st.maxDevices || MAX_DEVICES));
      var titleText = st.devAccess ? 'Разработчик + Подписка Икра+' : 'Икра+ · Безлимитный доступ';
      var devRows = (isAdmin && Array.isArray(devices) && devices.length)
        ? '<div class="dt-devices-list">' + devices.map(function (d) {
            var isMe = d.deviceId === st.deviceId;
            return '<div class="dt-device-row' + (isMe ? ' is-current' : '') + '"><div class="dt-device-meta"><div class="dt-device-title">' + _esc(d.label) +
              (isMe ? ' <span class="dt-me-tag">Это устройство</span>' : '') + '</div><div class="dt-device-sub">' + _esc(d.platform) + ' · ' + _esc(_formatDate(d.lastSeenMs)) + '</div></div>' +
              _btn('[["revokeDevDeviceSlot","' + _escAttr(d.deviceId) + '"]]', 'Отозвать', 'secondary btn-inline') + '</div>';
          }).join('') + '</div>' : '';
      var slotCls = used >= max ? ' is-full' : (used >= max - 1 ? ' is-warn' : '');
      bodyHtml = _renderAuthIdentityCard(user) +
        '<div class="dt-active-card"><div class="dt-active-top"><div><div class="dt-active-kicker">Устройство запомнено · Повторный ввод не нужен</div><div class="dt-active-title">' + _esc(titleText) + '</div></div>' +
        '<div class="dt-slot-count">' + used + ' / ' + max + '</div></div>' +
        '<progress class="dt-slot-track' + slotCls + '" value="' + used + '" max="' + max + '"></progress>' +
        '<div class="dt-active-sub">' + _esc(st.platform) + ' · ' + _esc(st.label || _defaultDeviceLabel()) + '</div></div>' + banner +
        '<div class="dt-actions">' +
          (isAdmin ? _btn('[["closeModal"],["openDevCabinet"]]', 'Кабинет разработчика', '', false, 'shield') : '') +
          _btn('[["closeModal"],["openIqraPlusModal"]]', 'Кабинет «Икра+»', isAdmin ? 'secondary' : '') +
          _btn('[["deactivateDevDevice"]]', 'Отвязать устройство', 'secondary') +
        '</div>' +
        (isAdmin ? '<div class="dt-admin-sec"><div class="dt-sec-title">Устройства (' + used + '/' + max + ')</div>' + (devRows || '<div class="dt-empty-dev">Список обновится после привязки.</div>') + '</div>' : '');
    } else {
      bodyHtml = '<div class="dt-steps" aria-label="Этапы входа"><div class="dt-step' + (signedIn ? ' is-done' : ' is-active') + '"><span class="dt-step-num">' + (signedIn ? '✓' : '1') + '</span><span>Google-аккаунт</span></div><div class="dt-step-line" aria-hidden="true"></div><div class="dt-step' + (signedIn ? ' is-active' : '') + '"><span class="dt-step-num">2</span><span>Токен доступа</span></div></div>' +
        _renderAuthIdentityCard(user) +
        (isAdmin ? '<div class="dt-admin-quick">' + _btn('[["closeModal"],["openDevCabinet"]]', 'Кабинет разработчика', 'dt-submit-btn', false, 'shield') + '</div>' : '') +
        '<div class="dt-token-box"><div class="dt-field"><div class="dt-label-row"><label for="dt-token-input">Токен доступа (24 символа)</label>' +
        '<button type="button" class="dt-paste-link" data-click=\'[["pasteDevTokenInput"]]\' aria-label="Вставить токен из буфера">Вставить</button></div>' +
        '<div class="dt-input-wrap">' +
        '<input id="dt-token-input" type="password" autocomplete="off" spellcheck="false" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX">' +
        '<button type="button" class="btn secondary btn-inline dt-eye-btn" data-click=\'[["toggleDevTokenVisibility"]]\' aria-label="Показать или скрыть токен"><svg class="ico ico-sm" aria-hidden="true"><use href="#i-eye"/></svg></button>' +
        '</div><div id="dt-token-meter" class="dt-input-hint">24 символа · вводится один раз на устройстве</div></div>' +
        '<div class="dt-field"><label for="dt-device-label">Название устройства</label><input id="dt-device-label" type="text" maxlength="80" placeholder="' + _escAttr(_defaultDeviceLabel()) + '"></div>' + banner +
        _btn('[["submitDevTokenForm"]]', 'Активировать устройство', (signedIn ? 'dt-submit-btn' : 'secondary dt-submit-btn'), _busy, 'key') + '</div>' +
        '<div class="dt-security-note">После первой активации устройство запоминается навсегда — токен не нужно вводить повторно.</div>';
    }
    return '<div class="modal-head"><div><div class="modal-kicker">Авторизация · однократный ввод</div><h2 class="modal-title">Аккаунт и доступ Икра+</h2></div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>' +
      '<div class="modal-body-pad dt-modal-body">' + bodyHtml + '</div>';
  }

  var _openGen = 0;
  function _unauthMsg(msg, kind) {
    return (!msg && !IqraDevAccess.hasProAccess() && _isCurrentHostKnownUnauthorized())
      ? [_friendlyAuthError({ code: 'auth/unauthorized-domain' }), 'error'] : [msg, kind];
  }
  async function openModal(statusText, statusKind) {
    if (typeof showModal !== 'function') return;
    var gen = ++_openGen, u = _ctx && _ctx.auth ? _ctx.auth.currentUser : null;
    var hadCtx = !!_ctx, hadU = !!u, st = _unauthMsg(statusText, statusKind), devices = [];
    showModal(_renderModalHtml(st[0], st[1], u, _lastDeviceList), { className: 'dev-access-modal' });
    _bindTokenInputUx();
    try {
      var ctx = _ctx || await Promise.race([_ensureSdk(), new Promise(function (_, r) { setTimeout(function () { r(new Error('timeout')); }, 8000); })]);
      u = ctx.auth.currentUser || await _waitForInitialAuth(ctx, 1800);
      if (IqraDevAccess.hasProAccess() && _isVerifiedAdmin(u)) devices = await listBoundDevices();
      st = _unauthMsg(statusText, statusKind);
      if ((!hadCtx || (!hadU && u) || devices.length || st[0] !== statusText) && gen === _openGen && document.querySelector('#modal-bg.active .dev-access-modal')) {
        var i0 = document.getElementById('dt-token-input'), l0 = document.getElementById('dt-device-label');
        var vT = i0 ? i0.value : '', tT = i0 ? i0.type : 'password', vL = l0 ? l0.value : '';
        showModal(_renderModalHtml(st[0], st[1], u, devices), { className: 'dev-access-modal' });
        _bindTokenInputUx();
        var i1 = document.getElementById('dt-token-input'), l1 = document.getElementById('dt-device-label');
        if (i1) { i1.type = tT; if (vT) { i1.value = vT; i1.dispatchEvent(new Event('input')); } }
        if (l1 && vL) l1.value = vL;
      }
    } catch (e) {
      if (gen === _openGen && !statusText && !IqraDevAccess.hasProAccess()) {
        var b = document.querySelector('#modal-bg.active .dev-access-modal .dt-modal-body');
        if (b && !b.querySelector('.dt-status')) b.insertAdjacentHTML('afterbegin', '<div class="dt-status dt-status--error" role="status">Нет связи с облачной проверкой.</div>');
      }
    }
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
      var res = await fn(); _busy = false;
      var msg = typeof okMsg === 'function' ? okMsg(res) : okMsg;
      await openModal(msg.text || msg, msg.kind || okKind || 'ok');
    } catch (err) { _busy = false; await openModal(errFallback || _friendlyAuthError(err), 'error'); }
  }

  function handleSignIn() { return _runModalOp(signInWithGoogle, 'Аккаунт Google подключён.', 'ok'); }
  function handleSignOut() { return _runModalOp(signOutGoogle, 'Вы вышли из аккаунта Google. Привязка устройства сохранена.', 'info', 'Не удалось выйти.'); }

  async function handleSubmit() {
    if (_busy) return;
    var i = document.getElementById('dt-token-input'), l = document.getElementById('dt-device-label');
    var raw = i ? i.value : '', label = l ? l.value : '';
    var restore = async function (msg, kind) {
      await openModal(msg, kind);
      var i2 = document.getElementById('dt-token-input'), l2 = document.getElementById('dt-device-label');
      if (i2 && raw) { i2.value = raw; i2.dispatchEvent(new Event('input')); }
      if (l2 && label) l2.value = label;
    };
    try {
      if (Date.now() < _cooldownUntil) return await restore(_reasonMessage({ reason: 'cooldown', waitSec: Math.ceil((_cooldownUntil - Date.now()) / 1000) }), 'error');
      var pre = IqraDevAccess.validateAccessCodeSyntax(raw);
      if (!pre.valid) { _registerFailure(); return await restore(_reasonMessage({ reason: pre.reason === 'empty' ? 'empty' : 'format' }), 'error'); }
      _busy = true;
      if (_ctx && (!_ctx.auth.currentUser || !_ctx.auth.currentUser.emailVerified)) await signInWithGoogle();
      var res = await activateWithToken(raw, label); _busy = false;
      if (res && res.ok) return await openModal('Доступ активирован и запомнен на этом устройстве (' + res.count + ' / ' + res.max + ').', 'ok');
      return await restore(_reasonMessage(res), 'error');
    } catch (err) { _busy = false; return await restore(_friendlyAuthError(err), 'error'); }
  }

  async function pasteDevTokenInput() {
    var inp = document.getElementById('dt-token-input'), clip = typeof navigator !== 'undefined' && navigator.clipboard;
    if (!inp || !clip || !clip.readText) return _toast('Вставьте токен вручную долгим нажатием');
    try { var t = await clip.readText(); if (t) { inp.value = String(t).trim().slice(0, 64); inp.dispatchEvent(new Event('input')); inp.focus(); } }
    catch (e) { _toast('Нет доступа к буферу обмена'); }
  }
  function handleDeactivateSelf() { return _runModalOp(function () { return releaseDeviceSlot(null); }, 'Устройство отвязано, слот освобождён.', 'ok', 'Не удалось освободить слот.'); }
  function handleRevokeDevice(id) { return _runModalOp(function () { return releaseDeviceSlot(id); }, 'Устройство отозвано.', 'ok', 'Не удалось отозвать устройство.'); }
  function handleToggleTokenActive(next) {
    return _runModalOp(function () { return setTokenActive(next); }, function (r) {
      return (r && r.ok) ? { text: next ? 'Токен снова активен.' : 'Токен приостановлен.', kind: 'ok' } : { text: 'Доступно только владельцу.', kind: 'error' };
    }, 'ok', 'Не удалось обновить статус токена.');
  }

  var api = {
    MAX_DEVICES, OperationType, getSdkContext: _ensureSdk, getAuthSummary,
    handleFirestoreError: _handleFirestoreError, signInWithGoogle, signOutGoogle,
    verifyStoredSession, activateWithToken, listBoundDevices, listTokenDevices,
    listTokenVisits, deleteTokenVisit, clearTokenVisits, releaseDeviceSlot, setTokenActive,
    listVaultTokens, mintVaultTokens, toggleVaultToken, deleteVaultToken,
    rebindCurrentDeviceToAdminToken, openModal, handleSignIn, handleSignOut,
    handleSubmit, handleDeactivateSelf, handleRevokeDevice, handleToggleTokenActive,
    pasteDevTokenInput
  };

  if (root) { root.IqraDevTokenClient = api; root.pasteDevTokenInput = pasteDevTokenInput; }
})(typeof window !== 'undefined' ? window : globalThis);
