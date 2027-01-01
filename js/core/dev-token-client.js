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

  function _handleFirestoreError(error, operationType, path) {
    var user = _ctx && _ctx.auth ? _ctx.auth.currentUser : null;
    var errInfo = {
      error: error instanceof Error ? error.message : String(error),
      code: error && error.code ? String(error.code) : 'firestore-error',
      authState: {
        signedIn: !!user,
        emailVerified: !!(user && user.emailVerified),
        isAnonymous: !!(user && user.isAnonymous)
      },
      operationType: operationType,
      path: path || null
    };
    console.error('Firestore Error:', errInfo.code, errInfo.operationType, errInfo.path);
    var wrapped = new Error(JSON.stringify(errInfo));
    wrapped.code = errInfo.code;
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

  function _waitForInitialAuth(ctx) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = setTimeout(function () { if (!settled) { settled = true; _syncCachedAuthSummary(); resolve(ctx.auth.currentUser || null); } }, 4000);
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

  function _saveSession(scope, isAdmin, tokenHash, deviceId, count, max, platform, label) {
    var sc = scope === 'pro' ? 'pro' : 'dev_pro';
    IqraDevAccess.setVerifiedSession({
      active: true, proAccess: true, devAccess: (sc !== 'pro' || !!isAdmin),
      scope: sc, isAdmin: !!isAdmin, tokenHash: tokenHash, deviceId: deviceId,
      deviceCount: count, maxDevices: max || MAX_DEVICES, platform: platform, label: label
    });
  }

  async function verifyStoredSession() {
    if (typeof IqraDevAccess === 'undefined' || _autoVerifyInFlight) return { ok: false, reason: 'busy_or_missing' };
    _autoVerifyInFlight = true;
    try {
      if (IqraDevAccess.hydrateFromMirror) await IqraDevAccess.hydrateFromMirror();
      var ref = IqraDevAccess.getSessionRef();
      if (!ref || !ref.tokenHash) return { ok: false, reason: 'none' };

      var ctx = await _ensureSdk();
      var user = await _waitForInitialAuth(ctx);
      // NEVER wipe sessionRef on transient sign-out or offline — only on explicit server revocation/removal.
      if (!user || !user.emailVerified) { IqraDevAccess.suspendVerifiedSession(); _applyUiSync(); return { ok: false, reason: 'signed_out' }; }

      var deviceId = IqraDevAccess.getInstallId(), secret = IqraDevAccess.getOrCreateDeviceSecret();
      if (!deviceId || !secret) { IqraDevAccess.suspendVerifiedSession(); _applyUiSync(); return { ok: false, reason: 'no_device_id' }; }
      var secretHash = await _sha256Hex(secret), tokenPath = 'dev_tokens/' + ref.tokenHash, fs = ctx.fbFs;

      var tokenSnap;
      try { tokenSnap = await fs.getDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash)); } catch (e) { _handleFirestoreError(e, OperationType.GET, tokenPath); }
      if (!tokenSnap || !tokenSnap.exists() || tokenSnap.data().active !== true) { IqraDevAccess.clearVerifiedSession(false); _applyUiSync(); return { ok: false, reason: 'revoked' }; }

      var deviceSnap;
      try { deviceSnap = await fs.getDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash, 'devices', deviceId)); } catch (e) { _handleFirestoreError(e, OperationType.GET, tokenPath + '/devices/' + deviceId); }
      if (!deviceSnap || !deviceSnap.exists()) { IqraDevAccess.clearVerifiedSession(false); _applyUiSync(); return { ok: false, reason: 'device_removed' }; }

      var dData = deviceSnap.data(), tData = tokenSnap.data(), plat = IqraDevAccess.getPlatformLabel();
      if (dData.active !== true || dData.ownerUid !== user.uid || dData.deviceSecretHash !== secretHash) {
        IqraDevAccess.clearVerifiedSession(false); _applyUiSync(); return { ok: false, reason: 'device_mismatch' };
      }

      var lbl = dData.label || ref.label || _defaultDeviceLabel();
      fs.updateDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash, 'devices', deviceId),
        _deviceDoc(fs, deviceId, dData.ownerUid, plat, lbl, dData.deviceSecretHash, dData.active, dData.createdAt)).catch(function () {});

      if (Date.now() - _lastVisitLoggedAt > VISIT_THROTTLE_MS) {
        _lastVisitLoggedAt = Date.now();
        _recordVisit(ctx, ref.tokenHash, deviceId, user.uid, plat, lbl, 'visit');
      }

      IqraDevAccess.saveSessionRef(ref.tokenHash, lbl, { scope: tData.scope || 'dev_pro', uid: user.uid });
      _saveSession(tData.scope || 'dev_pro', _isVerifiedAdmin(user), ref.tokenHash, deviceId, tData.deviceCount, tData.maxDevices, plat, lbl);
      _applyUiSync();
      return { ok: true, count: tData.deviceCount, max: tData.maxDevices, scope: tData.scope || 'dev_pro' };
    } catch (err) {
      return { ok: false, reason: 'network_or_error' };
    } finally {
      _autoVerifyInFlight = false;
    }
  }

  async function _bindDeviceTransaction(ctx, user, tokenHash, rawLabel, allowAdminBootstrap) {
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
          if (!adminMode || !allowAdminBootstrap) return { ok: false, reason: 'invalid_token' };
          tx.set(tokenRef, {
            tokenHash: tokenHash, active: true, maxDevices: MAX_DEVICES, deviceCount: 1,
            ownerUid: user.uid, lastDeviceId: deviceId, label: 'Основной токен разработчика',
            scope: 'dev_pro', createdAt: fs.serverTimestamp(), updatedAt: fs.serverTimestamp()
          });
          tx.set(deviceRef, _deviceDoc(fs, deviceId, user.uid, platform, label, secretHash, true, fs.serverTimestamp()));
          return { ok: true, count: 1, max: MAX_DEVICES, scope: 'dev_pro', bootstrapped: true };
        }

        var tData = tokenSnap.data();
        if (tData.active !== true) return { ok: false, reason: 'revoked' };
        var sc = tData.scope === 'pro' ? 'pro' : 'dev_pro';

        if (deviceSnap.exists()) {
          var existingDev = deviceSnap.data();
          if (existingDev.ownerUid === user.uid && existingDev.active === true) {
            tx.update(deviceRef, _deviceDoc(fs, deviceId, existingDev.ownerUid, platform, label, existingDev.deviceSecretHash, existingDev.active, existingDev.createdAt));
            return { ok: true, count: tData.deviceCount, max: tData.maxDevices, scope: sc, rebound: true };
          }
          return { ok: false, reason: 'device_blocked' };
        }

        if (tData.deviceCount >= tData.maxDevices || tData.deviceCount >= MAX_DEVICES) {
          return { ok: false, reason: 'limit_reached', count: tData.deviceCount, max: tData.maxDevices };
        }

        var nextCount = tData.deviceCount + 1;
        tx.update(tokenRef, { deviceCount: nextCount, lastDeviceId: deviceId, updatedAt: fs.serverTimestamp() });
        tx.set(deviceRef, _deviceDoc(fs, deviceId, user.uid, platform, label, secretHash, true, fs.serverTimestamp()));
        return { ok: true, count: nextCount, max: tData.maxDevices, scope: sc };
      });
    } catch (err) {
      _handleFirestoreError(err, OperationType.WRITE, 'dev_tokens/' + tokenHash);
    }

    if (!outcome || !outcome.ok) return outcome || { ok: false, reason: 'unknown' };
    _lastVisitLoggedAt = Date.now();
    _recordVisit(ctx, tokenHash, deviceId, user.uid, platform, label, outcome.rebound ? 'rebind' : 'activation');
    IqraDevAccess.saveSessionRef(tokenHash, label, { scope: outcome.scope, uid: user.uid });
    _saveSession(outcome.scope, adminMode, tokenHash, deviceId, outcome.count, outcome.max, platform, label);
    _applyUiSync();
    return outcome;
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

  async function listTokenDevices(tokenHash) {
    var refHash = tokenHash || (IqraDevAccess.getSessionRef() || {}).tokenHash;
    if (!refHash) return [];
    var a = await _requireAdminCtx().catch(function () { return null; });
    if (!a) return [];
    var path = 'dev_tokens/' + refHash + '/devices';
    try {
      var snap = await a.fs.getDocs(a.fs.query(a.fs.collection(a.ctx.db, 'dev_tokens', refHash, 'devices'), a.fs.limit(MAX_DEVICES)));
      var list = snap.docs.map(function (d) {
        var x = d.data();
        return { deviceId: x.deviceId || d.id, platform: x.platform || 'Desktop', label: x.label || 'Устройство', active: x.active === true, createdMs: _toMs(x.createdAt), lastSeenMs: _toMs(x.lastSeenAt) };
      }).sort(function (x, y) { return y.lastSeenMs - x.lastSeenMs; });
      if (!tokenHash) _lastDeviceList = list;
      return list;
    } catch (err) { _handleFirestoreError(err, OperationType.LIST, path); }
  }

  function listBoundDevices() { return listTokenDevices(null); }

  async function listTokenVisits(tokenHash) {
    if (!tokenHash) return [];
    var a = await _requireAdminCtx(), path = 'dev_tokens/' + tokenHash + '/visits';
    var col = a.fs.collection(a.ctx.db, 'dev_tokens', tokenHash, 'visits');
    try {
      return (await a.fs.getDocs(a.fs.query(col, a.fs.orderBy('createdAt', 'desc'), a.fs.limit(30)))).docs.map(_mapVisit);
    } catch (err) {
      try {
        return (await a.fs.getDocs(a.fs.query(col, a.fs.limit(30)))).docs.map(_mapVisit).sort(function (x, y) { return y.createdMs - x.createdMs; });
      } catch (err2) { _handleFirestoreError(err2, OperationType.LIST, path); }
    }
  }

  async function deleteTokenVisit(tokenHash, visitId) {
    var a = await _requireAdminCtx();
    try {
      await a.fs.deleteDoc(a.fs.doc(a.ctx.db, 'dev_tokens', tokenHash, 'visits', visitId));
      return { ok: true };
    } catch (err) { _handleFirestoreError(err, OperationType.DELETE, 'dev_tokens/' + tokenHash + '/visits/' + visitId); }
  }

  async function clearTokenVisits(tokenHash) {
    var a = await _requireAdminCtx();
    var visits = await listTokenVisits(tokenHash);
    if (!visits.length) return { ok: true, deleted: 0 };
    var batch = a.fs.writeBatch(a.ctx.db);
    visits.forEach(function (v) { batch.delete(a.fs.doc(a.ctx.db, 'dev_tokens', tokenHash, 'visits', v.visitId)); });
    try { await batch.commit(); return { ok: true, deleted: visits.length }; }
    catch (err) { _handleFirestoreError(err, OperationType.DELETE, 'dev_tokens/' + tokenHash + '/visits'); }
  }

  async function releaseDeviceSlot(targetDeviceId, specificTokenHash) {
    var refHash = specificTokenHash || (IqraDevAccess.getSessionRef() || {}).tokenHash;
    if (!refHash) { IqraDevAccess.clearVerifiedSession(false); _applyUiSync(); return { ok: true }; }
    var ctx = await _ensureSdk();
    var user = ctx.auth.currentUser || await signInWithGoogle();
    var myDeviceId = IqraDevAccess.getInstallId();
    var devId = targetDeviceId ? String(targetDeviceId) : myDeviceId;
    var fs = ctx.fbFs;
    var tokenRef = fs.doc(ctx.db, 'dev_tokens', refHash);
    var deviceRef = fs.doc(ctx.db, 'dev_tokens', refHash, 'devices', devId);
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
      if (devId === myDeviceId && curRef && curRef.tokenHash === refHash) {
        IqraDevAccess.clearVerifiedSession(false);
      } else if (curRef && curRef.tokenHash === refHash) {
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
      await a.fs.updateDoc(a.fs.doc(a.ctx.db, 'dev_tokens', refHash), { active: !!nextActive, updatedAt: a.fs.serverTimestamp() });
      if (!nextActive) _clearIfCurrent(refHash);
      _applyUiSync();
      return { ok: true, active: !!nextActive };
    } catch (err) { _handleFirestoreError(err, OperationType.UPDATE, 'dev_tokens/' + refHash); }
  }

  async function listVaultTokens() {
    var a = await _requireAdminCtx();
    try {
      var [vSnap, tSnap] = await Promise.all([
        a.fs.getDocs(a.fs.query(a.fs.collection(a.ctx.db, 'dev_admin_tokens'), a.fs.limit(100))),
        a.fs.getDocs(a.fs.query(a.fs.collection(a.ctx.db, 'dev_tokens'), a.fs.limit(100)))
      ]);
      var metaMap = {};
      tSnap.docs.forEach(function (d) { metaMap[d.id] = d.data(); });
      return vSnap.docs.map(function (d) {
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
    var a = await _requireAdminCtx();
    var count = Math.max(1, Math.min(20, parseInt(opts && opts.count || 1, 10) || 1));
    var scope = (opts && opts.scope === 'dev_pro') ? 'dev_pro' : 'pro';
    var baseLabel = _cleanLabel(opts && opts.labelPrefix, scope === 'dev_pro' ? 'Dev + Икра+' : 'Икра+ Безлимит');
    var notes = String(opts && opts.notes || '').trim().slice(0, 240);
    var startNum = Math.max(1, parseInt(opts && opts.startIndex || 1, 10) || 1);
    var batch = a.fs.writeBatch(a.ctx.db), created = [];
    for (var i = 0; i < count; i++) {
      var gen = IqraDevAccess.generateAccessCode(), tokenHash = await _sha256Hex(gen.compact);
      var label = count > 1 ? (baseLabel + ' #' + (startNum + i)).slice(0, 80) : baseLabel, ts = a.fs.serverTimestamp();
      batch.set(a.fs.doc(a.ctx.db, 'dev_tokens', tokenHash), { tokenHash: tokenHash, active: true, maxDevices: MAX_DEVICES, deviceCount: 0, ownerUid: a.user.uid, lastDeviceId: UNASSIGNED_DEVICE_ID, label: label, scope: scope, createdAt: ts, updatedAt: ts });
      batch.set(a.fs.doc(a.ctx.db, 'dev_admin_tokens', tokenHash), { tokenHash: tokenHash, codeFormatted: gen.formatted, label: label, scope: scope, active: true, notes: notes, ownerUid: a.user.uid, createdAt: ts, updatedAt: ts });
      created.push({ tokenHash: tokenHash, label: label, scope: scope });
    }
    try { await batch.commit(); return { ok: true, count: created.length, items: created }; }
    catch (err) { _handleFirestoreError(err, OperationType.WRITE, 'dev_admin_tokens'); }
  }

  async function toggleVaultToken(tokenHash, nextActive) {
    var a = await _requireAdminCtx(), batch = a.fs.writeBatch(a.ctx.db), ts = a.fs.serverTimestamp();
    batch.update(a.fs.doc(a.ctx.db, 'dev_tokens', tokenHash), { active: !!nextActive, updatedAt: ts });
    batch.update(a.fs.doc(a.ctx.db, 'dev_admin_tokens', tokenHash), { active: !!nextActive, updatedAt: ts });
    try {
      await batch.commit();
      if (!nextActive) _clearIfCurrent(tokenHash);
      _applyUiSync();
      return { ok: true, active: !!nextActive };
    } catch (err) { _handleFirestoreError(err, OperationType.UPDATE, 'dev_admin_tokens/' + tokenHash); }
  }

  async function deleteVaultToken(tokenHash) {
    var a = await _requireAdminCtx(), batch = a.fs.writeBatch(a.ctx.db), tRef = a.fs.doc(a.ctx.db, 'dev_tokens', tokenHash);
    try {
      if ((await a.fs.getDoc(tRef)).exists()) batch.update(tRef, { active: false, updatedAt: a.fs.serverTimestamp() });
      batch.delete(a.fs.doc(a.ctx.db, 'dev_admin_tokens', tokenHash));
      await batch.commit();
      _clearIfCurrent(tokenHash);
      _applyUiSync();
      return { ok: true };
    } catch (err) { _handleFirestoreError(err, OperationType.DELETE, 'dev_admin_tokens/' + tokenHash); }
  }

  async function rebindCurrentDeviceToAdminToken(tokenHash) {
    var a = await _requireAdminCtx();
    return _bindDeviceTransaction(a.ctx, a.user, tokenHash, _defaultDeviceLabel(), false);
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

  async function openModal(statusText, statusKind) {
    if (typeof showModal !== 'function') return;
    var user = null, devices = [];
    try {
      var ctx = await _ensureSdk();
      if (_authorizedDomains === null) await _refreshAuthorizedDomains(ctx.cfg);
      user = ctx.auth.currentUser || await _waitForInitialAuth(ctx);
      if (IqraDevAccess.hasProAccess() && _isVerifiedAdmin(user)) devices = await listBoundDevices();
      if (!statusText && !IqraDevAccess.hasProAccess() && _isCurrentHostKnownUnauthorized()) {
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
      var res = await fn(); _busy = false;
      var msg = typeof okMsg === 'function' ? okMsg(res) : okMsg;
      await openModal(msg.text || msg, msg.kind || okKind || 'ok');
    } catch (err) { _busy = false; await openModal(errFallback || _friendlyAuthError(err), 'error'); }
  }

  function handleSignIn() { return _runModalOp(signInWithGoogle, 'Аккаунт Google подключён.', 'ok'); }
  function handleSignOut() { return _runModalOp(signOutGoogle, 'Вы вышли из аккаунта Google. Привязка устройства сохранена.', 'info', 'Не удалось выйти.'); }

  async function handleSubmit() {
    if (_busy) return;
    var inp = document.getElementById('dt-token-input'), lbl = document.getElementById('dt-device-label');
    var raw = inp ? inp.value : '', label = lbl ? lbl.value : '';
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
    var inp = document.getElementById('dt-token-input');
    if (!inp || typeof navigator === 'undefined' || !navigator.clipboard || !navigator.clipboard.readText) {
      if (typeof showMarkToast === 'function') showMarkToast('Вставьте токен вручную долгим нажатием');
      return;
    }
    try {
      var txt = await navigator.clipboard.readText();
      if (txt) { inp.value = String(txt).trim().slice(0, 64); inp.dispatchEvent(new Event('input')); inp.focus(); }
    } catch (e) { if (typeof showMarkToast === 'function') showMarkToast('Нет доступа к буферу обмена'); }
  }

  function handleDeactivateSelf() { return _runModalOp(function () { return releaseDeviceSlot(null); }, 'Устройство отвязано, слот освобождён.', 'ok', 'Не удалось освободить слот.'); }
  function handleRevokeDevice(deviceId) { return _runModalOp(function () { return releaseDeviceSlot(deviceId); }, 'Устройство отозвано.', 'ok', 'Не удалось отозвать устройство.'); }
  function handleToggleTokenActive(nextActive) {
    return _runModalOp(function () { return setTokenActive(nextActive); }, function (r) {
      return (r && r.ok) ? { text: nextActive ? 'Токен снова активен.' : 'Токен приостановлен.', kind: 'ok' } : { text: 'Доступно только владельцу.', kind: 'error' };
    }, 'ok', 'Не удалось обновить статус токена.');
  }

  var api = {
    MAX_DEVICES: MAX_DEVICES, OperationType: OperationType,
    getSdkContext: _ensureSdk, getAuthSummary: getAuthSummary, handleFirestoreError: _handleFirestoreError,
    signInWithGoogle: signInWithGoogle, signOutGoogle: signOutGoogle,
    verifyStoredSession: verifyStoredSession, activateWithToken: activateWithToken,
    listBoundDevices: listBoundDevices, listTokenDevices: listTokenDevices,
    listTokenVisits: listTokenVisits, deleteTokenVisit: deleteTokenVisit, clearTokenVisits: clearTokenVisits,
    releaseDeviceSlot: releaseDeviceSlot, setTokenActive: setTokenActive,
    listVaultTokens: listVaultTokens, mintVaultTokens: mintVaultTokens,
    toggleVaultToken: toggleVaultToken, deleteVaultToken: deleteVaultToken,
    rebindCurrentDeviceToAdminToken: rebindCurrentDeviceToAdminToken,
    openModal: openModal, handleSignIn: handleSignIn, handleSignOut: handleSignOut,
    handleSubmit: handleSubmit, handleDeactivateSelf: handleDeactivateSelf,
    handleRevokeDevice: handleRevokeDevice, handleToggleTokenActive: handleToggleTokenActive,
    pasteDevTokenInput: pasteDevTokenInput
  };

  if (root) { root.IqraDevTokenClient = api; root.pasteDevTokenInput = pasteDevTokenInput; }
})(typeof window !== 'undefined' ? window : globalThis);
