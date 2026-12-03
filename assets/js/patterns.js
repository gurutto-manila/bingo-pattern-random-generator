/*!
 * BINGO LIVE — pattern library and custom random pattern generator.
 * Framework-free, runs in the browser (window.BingoLive.Patterns) and in tests (CommonJS).
 */
(function (global) {
  'use strict';

  var GRID = 5;
  var SIZE = 25;
  var FREE_INDEX = 12;
  var LETTERS = Object.freeze(['B', 'I', 'N', 'G', 'O']);
  var COLUMN_COLORS = Object.freeze({
    B: '#3B82F6',
    I: '#EC4899',
    N: '#F97316',
    G: '#22C55E',
    O: '#A855F7'
  });
  var MIN_COUNT = 1;
  var MAX_COUNT = SIZE;

  /* ---------------------------------------------------------------- masks */

  function emptyMask() {
    var mask = new Array(SIZE);
    for (var i = 0; i < SIZE; i++) mask[i] = false;
    return mask;
  }

  function maskFromCells(cells) {
    var mask = emptyMask();
    for (var i = 0; i < cells.length; i++) {
      var row = cells[i][0];
      var col = cells[i][1];
      mask[row * GRID + col] = true;
    }
    return mask;
  }

  function countMask(mask) {
    var total = 0;
    for (var i = 0; i < mask.length; i++) if (mask[i]) total++;
    return total;
  }

  function maskIndices(mask) {
    var indices = [];
    for (var i = 0; i < mask.length; i++) if (mask[i]) indices.push(i);
    return indices;
  }

  function maskKey(mask) {
    var key = '';
    for (var i = 0; i < mask.length; i++) key += mask[i] ? '1' : '0';
    return key;
  }

  function isValidMask(mask) {
    if (!Array.isArray(mask) || mask.length !== SIZE) return false;
    for (var i = 0; i < SIZE; i++) if (typeof mask[i] !== 'boolean') return false;
    return true;
  }

  function cloneMask(mask) {
    return mask.slice();
  }

  /* -------------------------------------------------------------- letters */

  function letterForNumber(number) {
    if (!Number.isInteger(number) || number < 1 || number > 75) return null;
    return LETTERS[Math.floor((number - 1) / 15)];
  }

  function columnRange(letter) {
    var index = LETTERS.indexOf(letter);
    if (index < 0) return null;
    return { min: index * 15 + 1, max: index * 15 + 15 };
  }

  function columnOfIndex(index) {
    if (!Number.isInteger(index) || index < 0 || index >= SIZE) return null;
    return LETTERS[Math.floor(index / GRID)];
  }

  /* ---------------------------------------------------------- count input */

  function parseCount(value) {
    if (value === null || value === undefined) {
      return { ok: false, error: 'Enter a highlighted cell count between 1 and 25.' };
    }
    if (typeof value === 'string') {
      var trimmed = value.trim();
      if (trimmed === '') {
        return { ok: false, error: 'Enter a highlighted cell count between 1 and 25.' };
      }
      if (!/^\d+$/.test(trimmed)) {
        return { ok: false, error: 'Whole numbers only — no fractions, signs or decimals.' };
      }
      value = Number(trimmed);
    }
    if (typeof value !== 'number' || !isFinite(value)) {
      return { ok: false, error: 'Enter a highlighted cell count between 1 and 25.' };
    }
    if (!Number.isInteger(value)) {
      return { ok: false, error: 'Whole numbers only — no fractions or decimals.' };
    }
    if (value < MIN_COUNT) {
      return { ok: false, error: 'The count must be at least 1 cell.' };
    }
    if (value > MAX_COUNT) {
      return { ok: false, error: 'The count cannot be greater than 25 cells.' };
    }
    return { ok: true, count: value };
  }

  /* ------------------------------------------------------------ randomness */

  /**
   * Unbiased integer in [0, maxExclusive) using the Web Crypto API.
   * Rejection sampling removes the modulo bias.
   */
  function secureRandomInt(maxExclusive) {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
      throw new RangeError('maxExclusive must be a positive integer.');
    }
    var cryptoObj = global && global.crypto;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      var buf = new Uint32Array(1);
      var limit = Math.floor(4294967296 / maxExclusive) * maxExclusive;
      var value = 0;
      do {
        cryptoObj.getRandomValues(buf);
        value = buf[0];
      } while (value >= limit);
      return value % maxExclusive;
    }
    // Fallback for environments without Web Crypto (tests / legacy browsers).
    return Math.floor(Math.random() * maxExclusive);
  }

  /**
   * Sample `need` unique positions from `pool` without replacement
   * (partial Fisher–Yates driven by randomInt).
   */
  function sampleWithoutReplacement(pool, need, randomInt) {
    var copy = pool.slice();
    for (var i = 0; i < need; i++) {
      var j = i + randomInt(copy.length - i);
      var swap = copy[i];
      copy[i] = copy[j];
      copy[j] = swap;
    }
    return copy.slice(0, need);
  }

  /**
   * Build a mask with exactly `count` highlighted cells.
   * options.freeCenter  — the centre cell is always highlighted and counts as one cell.
   * options.randomInt   — injectable integer source (tests).
   * options.previousKey — mask key to avoid repeating when another combination exists.
   */
  function randomSizedMask(count, options) {
    options = options || {};
    var parsed = parseCount(count);
    if (!parsed.ok) throw new RangeError(parsed.error);

    var freeCenter = !!options.freeCenter;
    var randomInt = typeof options.randomInt === 'function' ? options.randomInt : secureRandomInt;
    var previousKey = options.previousKey || null;
    var requested = parsed.count;

    var pool = [];
    for (var i = 0; i < SIZE; i++) {
      if (freeCenter && i === FREE_INDEX) continue;
      pool.push(i);
    }
    var need = freeCenter ? requested - 1 : requested;
    if (need > pool.length) need = pool.length;

    var combinations = 1;
    // Only a couple of degenerate counts have a single possible combination.
    var onlyOneCombination = requested === SIZE || (freeCenter && requested === 1);

    var attempts = onlyOneCombination ? 1 : 12;
    var mask = emptyMask();
    var key = '';

    for (var attempt = 0; attempt < attempts; attempt++) {
      mask = emptyMask();
      if (freeCenter) mask[FREE_INDEX] = true;
      if (need > 0) {
        var picked = sampleWithoutReplacement(pool, need, randomInt);
        for (var p = 0; p < picked.length; p++) mask[picked[p]] = true;
      }
      key = maskKey(mask);
      if (!previousKey || key !== previousKey) break;
    }

    combinations = countMask(mask);

    return {
      mask: mask,
      count: combinations,
      requestedCount: requested,
      freeCenter: freeCenter,
      key: key,
      name: 'Custom Random — ' + requested + ' Cells'
    };
  }

  /* ------------------------------------------------------- standard shapes */

  function row(r) {
    return [[r, 0], [r, 1], [r, 2], [r, 3], [r, 4]];
  }

  function col(c) {
    return [[0, c], [1, c], [2, c], [3, c], [4, c]];
  }

  function union() {
    var seen = {};
    var out = [];
    for (var a = 0; a < arguments.length; a++) {
      var list = arguments[a];
      for (var b = 0; b < list.length; b++) {
        var id = list[b][0] + ':' + list[b][1];
        if (!seen[id]) {
          seen[id] = true;
          out.push(list[b]);
        }
      }
    }
    return out;
  }

  function block3x3(rowOffset, colOffset) {
    var cells = [];
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 3; c++) cells.push([rowOffset + r, colOffset + c]);
    }
    return cells;
  }

  var DIAGONAL_MAIN = [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4]];
  var DIAGONAL_ANTI = [[0, 4], [1, 3], [2, 2], [3, 1], [4, 0]];
  var OUTER_FRAME = union(row(0), row(4), col(0), col(4));

  var STANDARD_DEFINITIONS = [
    { id: 'single-horizontal', name: 'Single Horizontal Line', cells: row(2) },
    { id: 'single-vertical', name: 'Single Vertical Line', cells: col(2) },
    { id: 'diagonal-main', name: 'Diagonal', cells: DIAGONAL_MAIN },
    { id: 'x-pattern', name: 'X Pattern', cells: union(DIAGONAL_MAIN, DIAGONAL_ANTI) },
    { id: 'four-corners', name: 'Four Corners', cells: [[0, 0], [0, 4], [4, 0], [4, 4]] },
    { id: 'plus-sign', name: 'Plus Sign', cells: union(row(2), col(2)) },
    { id: 'small-diamond', name: 'Small Diamond', cells: [[1, 2], [2, 1], [2, 2], [2, 3], [3, 2]] },
    {
      id: 'large-diamond',
      name: 'Large Diamond',
      cells: [[0, 2], [1, 1], [1, 3], [2, 0], [2, 4], [3, 1], [3, 3], [4, 2]]
    },
    { id: 'outside-frame', name: 'Outside Frame', cells: OUTER_FRAME },
    {
      id: 'inside-frame',
      name: 'Inside Frame',
      cells: [[1, 1], [1, 2], [1, 3], [2, 1], [2, 3], [3, 1], [3, 2], [3, 3]]
    },
    { id: 'letter-c', name: 'Letter C', cells: union(row(0), row(4), col(0)) },
    { id: 'letter-l', name: 'Letter L', cells: union(col(0), row(4)) },
    { id: 'letter-t', name: 'Letter T', cells: union(row(0), col(2)) },
    {
      id: 'letter-e',
      name: 'Letter E',
      cells: union(col(0), row(0), row(4), [[2, 1], [2, 2], [2, 3]])
    },
    {
      id: 'letter-f',
      name: 'Letter F',
      cells: union(col(0), row(0), [[2, 1], [2, 2], [2, 3]])
    },
    {
      id: 'letter-u',
      name: 'Letter U',
      cells: union([[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 4], [1, 4], [2, 4], [3, 4]], row(4))
    },
    {
      id: 'letter-y',
      name: 'Letter Y',
      cells: [[0, 0], [0, 4], [1, 1], [1, 3], [2, 2], [3, 2], [4, 2]]
    },
    { id: 'letter-o', name: 'Letter O', cells: OUTER_FRAME },
    {
      id: 'letter-n',
      name: 'Letter N',
      cells: union(col(0), col(4), [[1, 1], [2, 2], [3, 3]])
    },
    { id: 'small-square', name: 'Small Square', cells: block3x3(1, 1) },
    {
      id: 'double-squares',
      name: 'Double Squares',
      cells: union(block3x3(0, 0), block3x3(2, 2))
    },
    { id: 'three-horizontal-lines', name: 'Three Horizontal Lines', cells: union(row(0), row(2), row(4)) },
    { id: 'double-vertical-lines', name: 'Double Vertical Lines', cells: union(col(0), col(4)) },
    { id: 'full-house', name: 'Full House / Blackout', cells: block3x3(0, 0).slice() }
  ];

  var STANDARD_PATTERNS = STANDARD_DEFINITIONS.map(function (definition) {
    var mask;
    if (definition.id === 'full-house') {
      mask = new Array(SIZE);
      for (var i = 0; i < SIZE; i++) mask[i] = true;
    } else {
      mask = maskFromCells(definition.cells);
    }
    return Object.freeze({
      id: definition.id,
      name: definition.name,
      mask: Object.freeze(mask),
      count: countMask(mask),
      key: maskKey(mask),
      source: 'standard'
    });
  });

  var STANDARD_BY_ID = {};
  STANDARD_PATTERNS.forEach(function (pattern) {
    STANDARD_BY_ID[pattern.id] = pattern;
  });

  function getStandardPattern(id) {
    return STANDARD_BY_ID[id] || null;
  }

  function standardIndex(id) {
    for (var i = 0; i < STANDARD_PATTERNS.length; i++) {
      if (STANDARD_PATTERNS[i].id === id) return i;
    }
    return -1;
  }

  function stepStandard(id, direction) {
    var index = standardIndex(id);
    var length = STANDARD_PATTERNS.length;
    if (index < 0) index = 0;
    var next = (index + (direction < 0 ? -1 : 1) + length) % length;
    return STANDARD_PATTERNS[next];
  }

  function randomStandard(randomInt) {
    var rng = typeof randomInt === 'function' ? randomInt : secureRandomInt;
    return STANDARD_PATTERNS[rng(STANDARD_PATTERNS.length)];
  }

  var api = {
    GRID: GRID,
    SIZE: SIZE,
    FREE_INDEX: FREE_INDEX,
    LETTERS: LETTERS,
    COLUMN_COLORS: COLUMN_COLORS,
    MIN_COUNT: MIN_COUNT,
    MAX_COUNT: MAX_COUNT,
    emptyMask: emptyMask,
    maskFromCells: maskFromCells,
    countMask: countMask,
    maskIndices: maskIndices,
    maskKey: maskKey,
    isValidMask: isValidMask,
    cloneMask: cloneMask,
    letterForNumber: letterForNumber,
    columnRange: columnRange,
    columnOfIndex: columnOfIndex,
    parseCount: parseCount,
    secureRandomInt: secureRandomInt,
    sampleWithoutReplacement: sampleWithoutReplacement,
    randomSizedMask: randomSizedMask,
    STANDARD_PATTERNS: STANDARD_PATTERNS,
    getStandardPattern: getStandardPattern,
    standardIndex: standardIndex,
    stepStandard: stepStandard,
    randomStandard: randomStandard
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (global) {
    global.BingoLive = global.BingoLive || {};
    global.BingoLive.Patterns = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
