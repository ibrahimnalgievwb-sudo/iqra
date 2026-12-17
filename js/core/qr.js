"use strict";

/* ============================================================
   QR.JS — Лёгкий офлайн-генератор QR-кода (ТЗ-2, G-05)
   Чистый JS по стандарту ISO/IEC 18004 (Byte mode, ECC Level M),
   версии 1..4 (21×21 .. 33×33) без внешних библиотек и запросов.
   ============================================================ */

(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IqraQR = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var VERSIONS = [
    null,
    { version: 1, size: 21, dataCodewords: 16, ecCodewords: 10, align: [] },
    { version: 2, size: 25, dataCodewords: 28, ecCodewords: 16, align: [6, 18] },
    { version: 3, size: 29, dataCodewords: 44, ecCodewords: 26, align: [6, 22] },
    { version: 4, size: 33, dataCodewords: 64, ecCodewords: 36, align: [6, 26] }
  ];

  // GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
  var GF_EXP = new Array(512);
  var GF_LOG = new Array(256);
  (function initGf() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) {
      GF_EXP[j] = GF_EXP[j - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i++) {
      var next = new Array(poly.length + 1);
      for (var k = 0; k < next.length; k++) next[k] = 0;
      var root = GF_EXP[i];
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], root);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    var gen = rsGeneratorPoly(ecLen);
    var res = data.slice();
    for (var i = 0; i < ecLen; i++) res.push(0);
    for (var j = 0; j < data.length; j++) {
      var coef = res[j];
      if (coef !== 0) {
        for (var k = 0; k < gen.length; k++) {
          res[j + k] ^= gfMul(gen[k], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  function toUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(String(str || '')));
    }
    var utf8 = unescape(encodeURIComponent(String(str || '')));
    var bytes = [];
    for (var i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));
    return bytes;
  }

  function pickVersion(byteLen) {
    // Byte mode overhead: 4-bit mode + 8-bit length + 4-bit terminator -> 2 bytes
    for (var v = 1; v < VERSIONS.length; v++) {
      if (byteLen + 2 <= VERSIONS[v].dataCodewords) return VERSIONS[v];
    }
    throw new Error('QR payload too long for versions 1-4');
  }

  function encodeDataBytes(bytes, spec) {
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    }
    // Mode 0100 (Byte)
    pushBits(4, 4);
    pushBits(bytes.length, 8);
    for (var i = 0; i < bytes.length; i++) {
      pushBits(bytes[i], 8);
    }
    var maxBits = spec.dataCodewords * 8;
    var termLen = Math.min(4, maxBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    var codewords = [];
    for (var b = 0; b < bits.length; b += 8) {
      var val = 0;
      for (var k = 0; k < 8; k++) val = (val << 1) | bits[b + k];
      codewords.push(val);
    }
    var pad = [0xec, 0x11];
    var pi = 0;
    while (codewords.length < spec.dataCodewords) {
      codewords.push(pad[pi % 2]);
      pi++;
    }
    var ec = rsRemainder(codewords, spec.ecCodewords);
    return codewords.concat(ec);
  }

  function makeGrid(size, fill) {
    var g = new Array(size);
    for (var r = 0; r < size; r++) {
      g[r] = new Array(size);
      for (var c = 0; c < size; c++) g[r][c] = fill;
    }
    return g;
  }

  function placeFinder(modules, reserved, top, left) {
    var size = modules.length;
    for (var dr = -1; dr <= 7; dr++) {
      for (var dc = -1; dc <= 7; dc++) {
        var r = top + dr;
        var c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        var isDark = false;
        if (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) {
          isDark =
            dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
        }
        modules[r][c] = isDark;
        reserved[r][c] = true;
      }
    }
  }

  function placeAlignment(modules, reserved, row, col) {
    for (var dr = -2; dr <= 2; dr++) {
      for (var dc = -2; dc <= 2; dc++) {
        var r = row + dr;
        var c = col + dc;
        if (reserved[r][c]) continue;
        var isDark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
        modules[r][c] = isDark;
        reserved[r][c] = true;
      }
    }
  }

  function placeFormatBits(modules, reserved, maskIdx) {
    // ECC M (00) + mask (3 bits) -> 15-bit BCH + XOR 0x5412
    var data = (0 << 3) | maskIdx; // M = 0b00
    var d = data << 10;
    var poly = 0x537;
    for (var i = 14; i >= 10; i--) {
      if ((d >>> i) & 1) d ^= poly << (i - 10);
    }
    var fmt = ((data << 10) | d) ^ 0x5412;
    var size = modules.length;

    for (var k = 0; k < 15; k++) {
      var bit = ((fmt >>> k) & 1) === 1;
      // Vertical strip left of top-left / bottom-left
      if (k < 6) {
        modules[k][8] = bit;
        reserved[k][8] = true;
      } else if (k < 8) {
        modules[k + 1][8] = bit;
        reserved[k + 1][8] = true;
      } else {
        modules[size - 15 + k][8] = bit;
        reserved[size - 15 + k][8] = true;
      }
      // Horizontal strip
      if (k < 8) {
        modules[8][size - k - 1] = bit;
        reserved[8][size - k - 1] = true;
      } else if (k < 9) {
        modules[8][15 - k] = bit;
        reserved[8][15 - k] = true;
      } else {
        modules[8][14 - k] = bit;
        reserved[8][14 - k] = true;
      }
    }
  }

  function maskFn(idx, r, c) {
    switch (idx) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function penaltyScore(grid) {
    var size = grid.length;
    var score = 0;
    // Rule 1: adjacent same-color modules in row/col
    for (var r = 0; r < size; r++) {
      var run = 1;
      for (var c = 1; c < size; c++) {
        if (grid[r][c] === grid[r][c - 1]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          run = 1;
        }
      }
    }
    for (var c2 = 0; c2 < size; c2++) {
      var run2 = 1;
      for (var r2 = 1; r2 < size; r2++) {
        if (grid[r2][c2] === grid[r2 - 1][c2]) {
          run2++;
          if (run2 === 5) score += 3;
          else if (run2 > 5) score += 1;
        } else {
          run2 = 1;
        }
      }
    }
    // Rule 2: 2x2 blocks
    for (var r3 = 0; r3 < size - 1; r3++) {
      for (var c3 = 0; c3 < size - 1; c3++) {
        var v = grid[r3][c3];
        if (grid[r3][c3 + 1] === v && grid[r3 + 1][c3] === v && grid[r3 + 1][c3 + 1] === v) {
          score += 3;
        }
      }
    }
    return score;
  }

  function encodeMatrix(text) {
    var bytes = toUtf8Bytes(text);
    var spec = pickVersion(bytes.length);
    var codewords = encodeDataBytes(bytes, spec);
    var size = spec.size;

    var baseModules = makeGrid(size, false);
    var reserved = makeGrid(size, false);

    placeFinder(baseModules, reserved, 0, 0);
    placeFinder(baseModules, reserved, 0, size - 7);
    placeFinder(baseModules, reserved, size - 7, 0);

    // Timing patterns
    for (var t = 8; t < size - 8; t++) {
      var tDark = t % 2 === 0;
      if (!reserved[6][t]) {
        baseModules[6][t] = tDark;
        reserved[6][t] = true;
      }
      if (!reserved[t][6]) {
        baseModules[t][6] = tDark;
        reserved[t][6] = true;
      }
    }

    // Alignment patterns
    if (spec.align.length >= 2) {
      for (var ai = 0; ai < spec.align.length; ai++) {
        for (var aj = 0; aj < spec.align.length; aj++) {
          var ar = spec.align[ai];
          var ac = spec.align[aj];
          if (!reserved[ar][ac]) placeAlignment(baseModules, reserved, ar, ac);
        }
      }
    }

    // Dark module + format reservation
    baseModules[size - 8][8] = true;
    reserved[size - 8][8] = true;
    placeFormatBits(baseModules, reserved, 0);

    // Place data bits zigzag
    var totalBits = codewords.length * 8;
    var bitIndex = 0;
    var dirUp = true;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (var step = 0; step < size; step++) {
        var row = dirUp ? size - 1 - step : step;
        for (var d = 0; d < 2; d++) {
          var c = col - d;
          if (reserved[row][c]) continue;
          var bit = false;
          if (bitIndex < totalBits) {
            var cw = codewords[bitIndex >>> 3];
            bit = ((cw >>> (7 - (bitIndex & 7))) & 1) === 1;
            bitIndex++;
          }
          baseModules[row][c] = bit;
        }
      }
      dirUp = !dirUp;
    }

    var bestGrid = null;
    var bestScore = Infinity;
    var bestMask = 0;

    for (var m = 0; m < 8; m++) {
      var cand = makeGrid(size, false);
      var candRes = makeGrid(size, false);
      for (var r = 0; r < size; r++) {
        for (var c2 = 0; c2 < size; c2++) {
          candRes[r][c2] = reserved[r][c2];
          cand[r][c2] = reserved[r][c2]
            ? baseModules[r][c2]
            : (baseModules[r][c2] !== maskFn(m, r, c2));
        }
      }
      placeFormatBits(cand, candRes, m);
      var p = penaltyScore(cand);
      if (p < bestScore) {
        bestScore = p;
        bestGrid = cand;
        bestMask = m;
      }
    }

    return {
      version: spec.version,
      size: size,
      mask: bestMask,
      modules: bestGrid
    };
  }

  function renderSvg(text, opts) {
    var options = opts || {};
    var margin = typeof options.margin === 'number' ? Math.max(2, options.margin) : 3;
    var pxSize = typeof options.size === 'number' ? Math.max(96, options.size) : 168;
    var encoded = encodeMatrix(text);
    var n = encoded.size;
    var total = n + margin * 2;
    var paths = [];

    for (var r = 0; r < n; r++) {
      var runStart = -1;
      for (var c = 0; c <= n; c++) {
        var dark = c < n ? encoded.modules[r][c] : false;
        if (dark && runStart === -1) {
          runStart = c;
        } else if (!dark && runStart !== -1) {
          paths.push('M' + (runStart + margin) + ' ' + (r + margin) + 'h' + (c - runStart) + 'v1h-' + (c - runStart) + 'z');
          runStart = -1;
        }
      }
    }

    var aria = options.label ? String(options.label).replace(/"/g, '&quot;') : 'QR-код ссылки';
    return (
      '<svg class="iqra-qr-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '" width="' + pxSize + '" height="' + pxSize + '" role="img" aria-label="' + aria + '">' +
        '<rect class="iqra-qr-bg" x="0" y="0" width="' + total + '" height="' + total + '" rx="2" fill="#FFFFFF"/>' +
        '<path class="iqra-qr-fg" d="' + paths.join('') + '" fill="#111111"/>' +
      '</svg>'
    );
  }

  return Object.freeze({
    encodeMatrix: encodeMatrix,
    renderSvg: renderSvg
  });
});
