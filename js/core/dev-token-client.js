"use strict";

/* ============================================================
   DEV-TOKEN-CLIENT.JS — Ленивый Firebase-клиент проверки токена
   разработчика и Pro-подписки (строгий лимит: 10 устройств).
   - Токен и его хеш НИКОГДА не хранятся в исходном коде.
   - Привязка/освобождение слотов выполняются атомарно в
     Firestore runTransaction и защищены правилами firestore.rules.
   - Не загружается у обычных пользователей без активной сессии
     или открытия модального окна «Доступ разработчика».
   ============================================================ */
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

  function _esc(s) {
    if (typeof esc === 'function') return esc(s);
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _escAttr(s) {
    return _esc(s);
  }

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

      // Check authorizedDomains in background so unauthorized custom domains fail with a clear message
      _refreshAuthorizedDomains(cfg);

      // Startup connectivity check (error-handling-and-sdk.md)
      if (!_connectionChecked && typeof window !== 'undefined') {
        _connectionChecked = true;
        fbFs.getDocFromServer(fbFs.doc(db, 'test', 'connection')).catch(function (err) {
          if (err && err.message && err.message.indexOf('the client is offline') !== -1) {
            console.error('Please check your Firebase configuration.');
          }
        });
      }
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
        if (!settled) { settled = true; resolve(ctx.auth.currentUser || null); }
      }, 3500);
      var unsub = ctx.fbAuth.onAuthStateChanged(ctx.auth, function (u) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          try { unsub(); } catch (e) {}
          resolve(u || null);
        }
      });
    });
  }

  function _applyUiSync() {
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

  function signInWithGoogle() {
    // Keep signInWithPopup synchronous inside the click gesture on iOS Safari when SDK is ready.
    if (_ctx) {
      if (_isCurrentHostKnownUnauthorized()) {
        return _refreshAuthorizedDomains(_ctx.cfg).then(function () {
          if (_isCurrentHostKnownUnauthorized()) throw _makeUnauthorizedDomainError();
          return _ctx.fbAuth.signInWithPopup(_ctx.auth, _ctx.provider);
        }).then(function (res) {
          if (!res || !res.user || !res.user.emailVerified) {
            throw new Error('Требуется подтверждённый аккаунт Google');
          }
          return res.user;
        });
      }
      return _ctx.fbAuth.signInWithPopup(_ctx.auth, _ctx.provider).then(function (res) {
        if (!res || !res.user || !res.user.emailVerified) {
          throw new Error('Требуется подтверждённый аккаунт Google');
        }
        return res.user;
      });
    }
    return _ensureSdk().then(function (ctx) {
      if (_isCurrentHostKnownUnauthorized()) {
        throw _makeUnauthorizedDomainError();
      }
      return ctx.fbAuth.signInWithPopup(ctx.auth, ctx.provider);
    }).then(function (res) {
      if (!res || !res.user || !res.user.emailVerified) {
        throw new Error('Требуется подтверждённый аккаунт Google');
      }
      return res.user;
    });
  }

  async function signOutGoogle() {
    var ctx = await _ensureSdk();
    await ctx.fbAuth.signOut(ctx.auth);
    if (typeof IqraDevAccess !== 'undefined') IqraDevAccess.clearVerifiedSession();
    _lastDeviceList = [];
    _applyUiSync();
    return true;
  }

  async function verifyStoredSession() {
    if (typeof IqraDevAccess === 'undefined') return { ok: false, reason: 'missing_module' };
    var ref = IqraDevAccess.getSessionRef();
    if (!ref || !ref.tokenHash) return { ok: false, reason: 'none' };

    try {
      var ctx = await _ensureSdk();
      var user = await _waitForInitialAuth(ctx);
      if (!user || !user.emailVerified) {
        IqraDevAccess.clearVerifiedSession();
        _applyUiSync();
        return { ok: false, reason: 'signed_out' };
      }

      var deviceId = IqraDevAccess.getInstallId();
      var secret = IqraDevAccess.getOrCreateDeviceSecret();
      if (!deviceId || !secret) {
        IqraDevAccess.clearVerifiedSession();
        _applyUiSync();
        return { ok: false, reason: 'no_device_id' };
      }
      var secretHash = await _sha256Hex(secret);
      var tokenPath = 'dev_tokens/' + ref.tokenHash;
      var devicePath = tokenPath + '/devices/' + deviceId;
      var fs = ctx.fbFs;

      var tokenSnap;
      try {
        tokenSnap = await fs.getDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash));
      } catch (e) {
        _handleFirestoreError(e, OperationType.GET, tokenPath);
      }

      if (!tokenSnap || !tokenSnap.exists() || tokenSnap.data().active !== true) {
        IqraDevAccess.clearVerifiedSession();
        _applyUiSync();
        return { ok: false, reason: 'revoked' };
      }

      var deviceSnap;
      try {
        deviceSnap = await fs.getDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash, 'devices', deviceId));
      } catch (e) {
        _handleFirestoreError(e, OperationType.GET, devicePath);
      }

      if (!deviceSnap || !deviceSnap.exists()) {
        IqraDevAccess.clearVerifiedSession();
        _applyUiSync();
        return { ok: false, reason: 'device_removed' };
      }

      var dData = deviceSnap.data();
      var tData = tokenSnap.data();
      if (dData.active !== true || dData.ownerUid !== user.uid || dData.deviceSecretHash !== secretHash) {
        IqraDevAccess.clearVerifiedSession();
        _applyUiSync();
        return { ok: false, reason: 'device_mismatch' };
      }

      // Heartbeat (non-blocking)
      fs.updateDoc(fs.doc(ctx.db, 'dev_tokens', ref.tokenHash, 'devices', deviceId), {
        deviceId: deviceId,
        ownerUid: dData.ownerUid,
        platform: IqraDevAccess.getPlatformLabel(),
        label: dData.label,
        deviceSecretHash: dData.deviceSecretHash,
        active: dData.active,
        createdAt: dData.createdAt,
        lastSeenAt: fs.serverTimestamp()
      }).catch(function () {});

      IqraDevAccess.setVerifiedSession({
        active: true,
        proAccess: true,
        isAdmin: _isVerifiedAdmin(user),
        tokenHash: ref.tokenHash,
        deviceId: deviceId,
        deviceCount: tData.deviceCount,
        maxDevices: tData.maxDevices,
        platform: IqraDevAccess.getPlatformLabel(),
        label: dData.label || ref.label || _defaultDeviceLabel()
      });
      _applyUiSync();
      return { ok: true, count: tData.deviceCount, max: tData.maxDevices };
    } catch (err) {
      // Never grant access if verification fails.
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
    compact = ''; // Discard plaintext immediately.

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
          if (!adminMode) {
            return { ok: false, reason: 'invalid_token' };
          }
          // One-time owner/admin bootstrap: atomically create token + device #1.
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
          tx.set(deviceRef, {
            deviceId: deviceId,
            ownerUid: user.uid,
            platform: platform,
            label: label,
            deviceSecretHash: secretHash,
            active: true,
            createdAt: fs.serverTimestamp(),
            lastSeenAt: fs.serverTimestamp()
          });
          return { ok: true, count: 1, max: MAX_DEVICES, bootstrapped: true };
        }

        var tData = tokenSnap.data();
        if (tData.active !== true) {
          return { ok: false, reason: 'revoked' };
        }

        if (deviceSnap.exists()) {
          var existingDev = deviceSnap.data();
          if (existingDev.ownerUid === user.uid && existingDev.active === true) {
            tx.update(deviceRef, {
              deviceId: deviceId,
              ownerUid: existingDev.ownerUid,
              platform: platform,
              label: label,
              deviceSecretHash: existingDev.deviceSecretHash,
              active: existingDev.active,
              createdAt: existingDev.createdAt,
              lastSeenAt: fs.serverTimestamp()
            });
            return { ok: true, count: tData.deviceCount, max: tData.maxDevices, rebound: true };
          }
          return { ok: false, reason: 'device_blocked' };
        }

        if (tData.deviceCount >= tData.maxDevices || tData.deviceCount >= MAX_DEVICES) {
          return { ok: false, reason: 'limit_reached', count: tData.deviceCount, max: tData.maxDevices };
        }

        var nextCount = tData.deviceCount + 1;
        tx.update(tokenRef, {
          deviceCount: nextCount,
          lastDeviceId: deviceId,
          updatedAt: fs.serverTimestamp()
        });
        tx.set(deviceRef, {
          deviceId: deviceId,
          ownerUid: user.uid,
          platform: platform,
          label: label,
          deviceSecretHash: secretHash,
          active: true,
          createdAt: fs.serverTimestamp(),
          lastSeenAt: fs.serverTimestamp()
        });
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
    IqraDevAccess.setVerifiedSession({
      active: true,
      proAccess: true,
      isAdmin: adminMode,
      tokenHash: tokenHash,
      deviceId: deviceId,
      deviceCount: outcome.count,
      maxDevices: outcome.max,
      platform: platform,
      label: label
    });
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
        if (cur.active) {
          IqraDevAccess.setVerifiedSession({
            active: true,
            proAccess: cur.proAccess,
            isAdmin: cur.isAdmin,
            tokenHash: ref.tokenHash,
            deviceId: cur.deviceId,
            deviceCount: res.count,
            maxDevices: res.max || MAX_DEVICES,
            platform: cur.platform,
            label: cur.label
          });
        }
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
    switch (res.reason) {
      case 'empty': return 'Введите токен доступа.';
      case 'format': return 'Неверный формат токена (24 символа без I, O, l, 0, 1).';
      case 'invalid_token': return 'Токен не найден или недействителен.';
      case 'revoked': return 'Действие этого токена приостановлено владельцем.';
      case 'limit_reached': return 'Достигнут лимит устройств (' + (res.count || 10) + ' / ' + (res.max || 10) + '). Освободите слот на одном из устройств.';
      case 'device_blocked': return 'Это устройство заблокировано или уже привязано к другому аккаунту.';
      case 'cooldown': return 'Слишком много попыток. Повторите через ' + (res.waitSec || 60) + ' сек.';
      default: return 'Ошибка проверки. Проверьте интернет и попробуйте снова.';
    }
  }

  function _renderModalHtml(statusText, statusKind, user, devices) {
    var st = IqraDevAccess.getAccessStatus();
    var userEmail = user && user.email ? _esc(user.email) : '';
    var isAdmin = _isVerifiedAdmin(user);
    var statusBanner = statusText
      ? '<div class="dt-status dt-status--' + _escAttr(statusKind || 'info') + '" role="status">' + _esc(statusText) + '</div>'
      : '';

    var bodyHtml = '';
    if (st.active) {
      var deviceRows = '';
      if (isAdmin && Array.isArray(devices) && devices.length) {
        deviceRows = '<div class="dt-devices-list">' + devices.map(function (d) {
          var isMe = d.deviceId === st.deviceId;
          return '<div class="dt-device-row">' +
            '<div class="dt-device-meta">' +
              '<div class="dt-device-title">' + _esc(d.label) + (isMe ? ' · это устройство' : '') + '</div>' +
              '<div class="dt-device-sub">' + _esc(d.platform) + ' · ' + _esc(_formatDate(d.lastSeenMs)) + '</div>' +
            '</div>' +
            '<button type="button" class="btn secondary btn-inline settings-inline-btn" data-click=\'[["revokeDevDeviceSlot","' + _escAttr(d.deviceId) + '"]]\'>Отозвать</button>' +
          '</div>';
        }).join('') + '</div>';
      }
      bodyHtml =
        '<div class="dt-active-card">' +
          '<div class="dt-active-kicker">Защищённый доступ активен</div>' +
          '<div class="dt-active-title">Разработчик + Подписка Pro</div>' +
          '<div class="dt-active-sub">Устройств: <strong>' + _esc(String(st.deviceCount)) + ' / ' + _esc(String(st.maxDevices)) + '</strong> · ' + _esc(st.platform) + '</div>' +
          (userEmail ? '<div class="dt-active-sub">Аккаунт: ' + userEmail + '</div>' : '') +
        '</div>' +
        statusBanner +
        '<div class="dt-actions">' +
          '<button type="button" class="btn" data-click=\'[["closeModal"],["openIqraPlusModal"]]\'>Открыть кабинет Икра+</button>' +
          '<button type="button" class="btn secondary" data-click=\'[["deactivateDevDevice"]]\'>Отвязать это устройство</button>' +
          (isAdmin ? '<button type="button" class="btn secondary" data-click=\'[["toggleDevTokenActive",false]]\'>Приостановить токен</button>' : '') +
        '</div>' +
        (isAdmin ? '<div class="dt-admin-sec"><div class="dt-sec-title">Активные устройства (' + _esc(String(st.deviceCount)) + ' / ' + _esc(String(st.maxDevices)) + ')</div>' + (deviceRows || '<div class="sub">Загрузите список или обновите.</div>') + '</div>' : '');
    } else {
      bodyHtml =
        '<p class="hc-note">Токен открывает инструменты разработчика и все возможности подписки Pro максимум на <strong>10 устройствах</strong>. Токен проверяется только в защищённой базе и не хранится в коде приложения.</p>' +
        (userEmail
          ? '<div class="dt-auth-row"><span class="sub">Google: ' + userEmail + '</span><button type="button" class="btn secondary btn-inline settings-inline-btn" data-click=\'[["signOutDevAccessGoogle"]]\'>Сменить</button></div>'
          : '<button type="button" class="btn secondary dt-google-btn" data-click=\'[["signInDevAccessGoogle"]]\'>Войти через Google</button>'
        ) +
        '<div class="dt-field">' +
          '<label for="dt-token-input">Токен доступа (24 символа)</label>' +
          '<div class="dt-input-wrap">' +
            '<input id="dt-token-input" type="password" autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="XXXX-XXXX-…-XXXX">' +
            '<button type="button" class="btn secondary btn-inline settings-inline-btn" data-click=\'[["toggleDevTokenVisibility"]]\' aria-label="Показать или скрыть токен">Показать</button>' +
          '</div>' +
        '</div>' +
        '<div class="dt-field">' +
          '<label for="dt-device-label">Название устройства (необязательно)</label>' +
          '<input id="dt-device-label" type="text" maxlength="80" placeholder="' + _escAttr(_defaultDeviceLabel()) + '">' +
        '</div>' +
        statusBanner +
        '<div class="dt-actions">' +
          '<button type="button" class="btn" data-click=\'[["submitDevTokenForm"]]\'>Активировать доступ</button>' +
        '</div>';
    }

    return '<div class="modal-head">' +
      '<div>' +
        '<div class="modal-kicker">Защита · до 10 устройств</div>' +
        '<h2 class="modal-title">Доступ разработчика и Pro</h2>' +
      '</div>' +
      '<button type="button" class="modal-x" data-click=\'[["closeModal"]]\' aria-label="Закрыть"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>' +
    '</div>' +
    '<div class="modal-body-pad dt-modal-body">' + bodyHtml + '</div>';
  }

  async function openModal(statusText, statusKind) {
    if (typeof showModal !== 'function') return;
    var user = null;
    var devices = [];
    try {
      var ctx = await _ensureSdk();
      if (_authorizedDomains === null) {
        await _refreshAuthorizedDomains(ctx.cfg);
      }
      user = ctx.auth.currentUser || await _waitForInitialAuth(ctx);
      if (IqraDevAccess.isDeveloperMode() && _isVerifiedAdmin(user)) {
        devices = await listBoundDevices();
      }
      if (!statusText && !IqraDevAccess.isDeveloperMode() && _isCurrentHostKnownUnauthorized()) {
        statusText = _friendlyAuthError({ code: 'auth/unauthorized-domain' });
        statusKind = 'error';
      }
    } catch (e) {
      statusText = statusText || 'Нет связи с облачной проверкой токена.';
      statusKind = 'error';
    }
    showModal(_renderModalHtml(statusText, statusKind, user, devices), { className: 'dev-access-modal' });
  }

  function _friendlyAuthError(err) {
    var code = err && err.code ? String(err.code) : '';
    if (code === 'auth/popup-blocked') return 'Браузер заблокировал окно входа Google. Разрешите всплывающие окна.';
    if (code === 'auth/popup-closed-by-user') return 'Окно входа Google закрыто.';
    if (code === 'auth/unauthorized-domain') {
      var host = _currentHost();
      return 'Домен ' + (host || 'сайта') + ' ещё не добавлен в Firebase Auth (Authentication → Settings → Authorized domains). Добавьте его и повторите вход.';
    }
    return 'Не удалось выполнить вход через Google.';
  }

  async function handleSignIn() {
    try {
      await signInWithGoogle();
      await openModal('Аккаунт Google подключён. Введите токен для активации.', 'ok');
    } catch (err) {
      await openModal(_friendlyAuthError(err), 'error');
    }
  }

  async function handleSignOut() {
    try {
      await signOutGoogle();
      await openModal('Аккаунт отключён.', 'info');
    } catch (err) {
      await openModal('Не удалось выйти из аккаунта.', 'error');
    }
  }

  async function handleSubmit() {
    var inp = document.getElementById('dt-token-input');
    var lbl = document.getElementById('dt-device-label');
    var raw = inp ? inp.value : '';
    var label = lbl ? lbl.value : '';
    if (inp) inp.value = ''; // Clear input immediately from DOM.
    try {
      if (Date.now() < _cooldownUntil) {
        var waitSec = Math.ceil((_cooldownUntil - Date.now()) / 1000);
        await openModal(_reasonMessage({ reason: 'cooldown', waitSec: waitSec }), 'error');
        return;
      }
      var preCheck = IqraDevAccess.validateAccessCodeSyntax(raw);
      if (!preCheck.valid) {
        _registerFailure();
        await openModal(_reasonMessage({ reason: preCheck.reason === 'empty' ? 'empty' : 'format' }), 'error');
        return;
      }
      // Preserve iOS Safari user gesture when user submits a syntactically valid token while signed out.
      if (_ctx && (!_ctx.auth.currentUser || !_ctx.auth.currentUser.emailVerified)) {
        await signInWithGoogle();
      }
      var res = await activateWithToken(raw, label);
      if (res && res.ok) {
        var msg = res.bootstrapped
          ? 'Токен инициализирован в облаке и привязан (1 / 10).'
          : ('Доступ активирован (' + res.count + ' / ' + res.max + ').');
        await openModal(msg, 'ok');
      } else {
        await openModal(_reasonMessage(res), 'error');
      }
    } catch (err) {
      await openModal(_friendlyAuthError(err), 'error');
    }
  }

  async function handleDeactivateSelf() {
    try {
      await releaseDeviceSlot(null);
      await openModal('Это устройство отвязано, слот освобождён.', 'ok');
    } catch (err) {
      await openModal('Не удалось освободить слот устройства.', 'error');
    }
  }

  async function handleRevokeDevice(deviceId) {
    try {
      await releaseDeviceSlot(deviceId);
      await openModal('Устройство отозвано, слот освобождён.', 'ok');
    } catch (err) {
      await openModal('Не удалось отозвать устройство.', 'error');
    }
  }

  async function handleToggleTokenActive(nextActive) {
    try {
      var res = await setTokenActive(nextActive);
      if (res && res.ok) {
        await openModal(nextActive ? 'Токен снова активен.' : 'Токен приостановлен. Все устройства потеряют доступ при проверке.', 'ok');
      } else {
        await openModal('Операция доступна только владельцу.', 'error');
      }
    } catch (err) {
      await openModal('Не удалось обновить статус токена.', 'error');
    }
  }

  var api = {
    MAX_DEVICES: MAX_DEVICES,
    OperationType: OperationType,
    getSdkContext: _ensureSdk,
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
