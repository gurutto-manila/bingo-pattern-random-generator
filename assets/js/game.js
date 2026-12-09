/*!
 * BINGO LIVE — game engine.
 * Framework-free, runs in the browser (window.BingoLive.Game) and in tests (CommonJS).
 */
(function (global) {
  'use strict';

  var Patterns =
    typeof module === 'object' && module.exports
      ? require('./patterns.js')
      : global.BingoLive.Patterns;
  var Cards =
    typeof module === 'object' && module.exports
      ? require('./cards.js')
      : global.BingoLive.Cards;

  var MAX_NUMBER = 75;
  var MAX_WINNER_NAME = 80;
  var MAX_PLAYERS = 60;
  var MAX_PRIZE = 10000000;
  var SCHEMA_VERSION = 1;
  var STATUS_SETUP = 'setup';
  var STATUS_PLAYING = 'playing';
  var VALID_STATUS = [STATUS_SETUP, STATUS_PLAYING];
  var VALID_MODE = ['manual', 'auto'];
  var VALID_SOURCE = ['customRandom', 'standard', 'customManual'];
  var VALID_CARD_SOURCE = ['auto', 'manual'];
  var FREE_INDEX = Patterns.FREE_INDEX;

  var DEFAULT_SHORTCUTS = Object.freeze({
    nextBall: 'space',
    manualCall: 'enter',
    undo: 'ctrl+z',
    fullscreen: 'f',
    presentation: 'p'
  });

  var SHORTCUT_ACTIONS = Object.freeze([
    { id: 'nextBall', label: 'Draw next ball (Automatic)' },
    { id: 'manualCall', label: 'Confirm manual number' },
    { id: 'undo', label: 'Undo last call' },
    { id: 'fullscreen', label: 'Toggle fullscreen' },
    { id: 'presentation', label: 'Toggle presentation mode' }
  ]);

  /* ------------------------------------------------------------- helpers */

  function isValidNumber(number) {
    return Number.isInteger(number) && number >= 1 && number <= MAX_NUMBER;
  }

  function defaultPrefs() {
    return {
      sound: true,
      speech: false,
      presentation: false,
      shortcuts: Object.assign({}, DEFAULT_SHORTCUTS)
    };
  }

  function buildCustomPattern(count, freeCenter, previousKey) {
    var result = Patterns.randomSizedMask(count, {
      freeCenter: freeCenter,
      previousKey: previousKey || null
    });
    return {
      source: 'customRandom',
      id: null,
      name: result.name,
      mask: result.mask,
      count: result.count
    };
  }

  function buildStandardPattern(pattern) {
    return {
      source: 'standard',
      id: pattern.id,
      name: pattern.name,
      mask: Patterns.cloneMask(pattern.mask),
      count: pattern.count
    };
  }

  function createState(overrides) {
    var state = {
      version: SCHEMA_VERSION,
      gameNumber: 1,
      status: STATUS_SETUP,
      mode: 'manual',
      called: [],
      locked: false,
      customCount: 12,
      freeCenter: false,
      winnerName: '',
      prizeAmount: 0,
      winnerAnnounced: false,
      winnerCard: '',
      cardMode: defaultCardMode(),
      players: [],
      pattern: buildCustomPattern(12, false, null),
      prefs: defaultPrefs()
    };
    if (overrides && typeof overrides === 'object') {
      Object.keys(overrides).forEach(function (key) {
        state[key] = overrides[key];
      });
    }
    return state;
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function isLocked(state) {
    return !!(state && state.locked);
  }

  function isPatternEditable(state) {
    return !isLocked(state);
  }

  function calledNumbers(state) {
    return state.called.slice();
  }

  function totalCalled(state) {
    return state.called.length;
  }

  function remainingCount(state) {
    return MAX_NUMBER - state.called.length;
  }

  function latestNumber(state) {
    if (!state.called.length) return null;
    return state.called[state.called.length - 1];
  }

  function recentNumbers(state, limit) {
    var count = typeof limit === 'number' ? limit : 5;
    return state.called.slice(-count);
  }

  function progress(state) {
    return state.called.length / MAX_NUMBER;
  }

  function isComplete(state) {
    return state.called.length >= MAX_NUMBER;
  }

  function letterOf(number) {
    return Patterns.letterForNumber(number);
  }

  function maskedNumbers(state) {
    var set = Object.create(null);
    for (var i = 0; i < state.called.length; i++) set[state.called[i]] = true;
    return set;
  }

  function patternIncludedFreeCenter(state) {
    return !!state.freeCenter && !!state.pattern.mask[FREE_INDEX];
  }

  function requiredNumberedCells(state) {
    var required = [];
    var freeIndex = patternIncludedFreeCenter(state) ? FREE_INDEX : -1;
    for (var i = 0; i < state.pattern.mask.length; i++) {
      if (state.pattern.mask[i] && i !== freeIndex) required.push(i);
    }
    return required;
  }

  /* --------------------------------------------------------- transitions */

  function lockPattern(state) {
    state.locked = true;
    if (state.status !== STATUS_PLAYING) state.status = STATUS_PLAYING;
  }

  function startGame(state) {
    lockPattern(state);
    return { ok: true, state: state };
  }

  function callNumber(state, number) {
    if (!isValidNumber(number)) {
      return { ok: false, reason: 'invalid', message: 'Enter a whole number from 1 to 75.' };
    }
    if (state.called.indexOf(number) !== -1) {
      return {
        ok: false,
        reason: 'duplicate',
        message: 'Number ' + number + ' has already been called in this game.'
      };
    }
    if (state.called.length >= MAX_NUMBER) {
      return { ok: false, reason: 'complete', message: 'All 75 balls have been called.' };
    }
    lockPattern(state);
    state.called.push(number);
    return { ok: true, number: number, letter: letterOf(number) };
  }

  function availableNumbers(state) {
    var set = maskedNumbers(state);
    var available = [];
    for (var n = 1; n <= MAX_NUMBER; n++) if (!set[n]) available.push(n);
    return available;
  }

  function drawAuto(state, randomInt) {
    if (state.called.length >= MAX_NUMBER) {
      return { ok: false, reason: 'complete', message: 'All 75 balls have been called.' };
    }
    var rng = typeof randomInt === 'function' ? randomInt : Patterns.secureRandomInt;
    var available = availableNumbers(state);
    var number = available[rng(available.length)];
    return callNumber(state, number);
  }

  function undoLastCall(state) {
    if (!state.called.length) {
      return { ok: false, reason: 'empty', message: 'There is no call to undo.' };
    }
    var removed = state.called.pop();
    // The winning pattern of a started game must stay locked after an undo.
    return { ok: true, number: removed };
  }

  function resetGame(state) {
    state.winnerName = '';
    state.winnerAnnounced = false;
    state.winnerCard = '';
    state.called = [];
    state.locked = false;
    state.status = STATUS_SETUP;
    return { ok: true };
  }

  function newGame(state) {
    state.winnerName = '';
    state.winnerAnnounced = false;
    state.winnerCard = '';
    state.gameNumber = state.gameNumber + 1;
    state.called = [];
    state.locked = false;
    state.status = STATUS_SETUP;
    dealCards(state);
    if (state.pattern.source === 'customRandom') {
      state.pattern = buildCustomPattern(state.customCount, state.freeCenter, null);
    } else if (state.pattern.source === 'standard') {
      var standard = Patterns.getStandardPattern(state.pattern.id);
      if (standard) state.pattern = buildStandardPattern(standard);
    }
    return { ok: true };
  }

  /* ------------------------------------------------------ setup mutations */

  function canChangeSetup(state) {
    return !isLocked(state);
  }

  function applyCustomRandom(state, count, options) {
    if (!canChangeSetup(state)) {
      return { ok: false, reason: 'locked', message: 'The winning pattern is locked.' };
    }
    var parsed = Patterns.parseCount(count);
    if (!parsed.ok) return { ok: false, reason: 'invalid', message: parsed.error };
    state.customCount = parsed.count;
    var avoidRepeat = !(options && options.avoidRepeat === false);
    var previousKey =
      avoidRepeat && state.pattern.source === 'customRandom'
        ? Patterns.maskKey(state.pattern.mask)
        : null;
    state.pattern = buildCustomPattern(state.customCount, state.freeCenter, previousKey);
    return { ok: true, pattern: state.pattern };
  }

  function applyRandomCount(state, options) {
    var previousKey = options && options.previousKey;
    state.pattern = buildCustomPattern(
      state.customCount,
      state.freeCenter,
      previousKey === undefined ? null : previousKey
    );
    return state.pattern;
  }

  function setCustomCount(state, count) {
    if (!canChangeSetup(state)) {
      return { ok: false, reason: 'locked', message: 'The winning pattern is locked.' };
    }
    var parsed = Patterns.parseCount(count);
    if (!parsed.ok) return { ok: false, reason: 'invalid', message: parsed.error };
    state.customCount = parsed.count;
    return { ok: true, count: parsed.count };
  }

  function applyStandard(state, patternId) {
    if (!canChangeSetup(state)) {
      return { ok: false, reason: 'locked', message: 'The winning pattern is locked.' };
    }
    var pattern = Patterns.getStandardPattern(patternId);
    if (!pattern) return { ok: false, reason: 'unknown', message: 'Unknown standard pattern.' };
    state.pattern = buildStandardPattern(pattern);
    return { ok: true, pattern: state.pattern };
  }

  function stepStandardPattern(state, direction) {
    if (!canChangeSetup(state)) {
      return { ok: false, reason: 'locked', message: 'The winning pattern is locked.' };
    }
    var currentId = state.pattern.source === 'standard' ? state.pattern.id : Patterns.STANDARD_PATTERNS[0].id;
    var pattern = Patterns.stepStandard(currentId, direction);
    state.pattern = buildStandardPattern(pattern);
    return { ok: true, pattern: state.pattern };
  }

  function applyRandomStandardPattern(state, randomInt) {
    if (!canChangeSetup(state)) {
      return { ok: false, reason: 'locked', message: 'The winning pattern is locked.' };
    }
    var pattern = Patterns.randomStandard(randomInt);
    state.pattern = buildStandardPattern(pattern);
    return { ok: true, pattern: state.pattern };
  }

  function setFreeCenter(state, enabled) {
    if (!canChangeSetup(state)) {
      return { ok: false, reason: 'locked', message: 'The winning pattern is locked.' };
    }
    state.freeCenter = !!enabled;
    if (state.freeCenter && state.pattern.source === 'customRandom') {
      // Custom random patterns must always contain the centre position.
      state.pattern = buildCustomPattern(state.customCount, true, Patterns.maskKey(state.pattern.mask));
    }
    return { ok: true, freeCenter: state.freeCenter, pattern: state.pattern };
  }

  function setMode(state, mode) {
    if (!canChangeSetup(state)) {
      return {
        ok: false,
        reason: 'locked',
        message: 'The calling mode is locked while a game is in progress.'
      };
    }
    if (VALID_MODE.indexOf(mode) === -1) {
      return { ok: false, reason: 'invalid', message: 'Unknown calling mode.' };
    }
    state.mode = mode;
    return { ok: true, mode: mode };
  }

  function setSource(state, source) {
    if (!canChangeSetup(state)) {
      return { ok: false, reason: 'locked', message: 'The winning pattern is locked.' };
    }
    if (VALID_SOURCE.indexOf(source) === -1) {
      return { ok: false, reason: 'invalid', message: 'Unknown pattern source.' };
    }
    if (source === 'standard') {
      return applyStandard(state, Patterns.STANDARD_PATTERNS[0].id);
    }
    if (source === 'customRandom') {
      return applyCustomRandom(state, state.customCount);
    }
    // Custom manual keeps the current mask and lets the operator edit it.
    state.pattern = {
      source: 'customManual',
      id: null,
      name: 'Custom Manual — ' + Patterns.countMask(state.pattern.mask) + ' Cells',
      mask: Patterns.cloneMask(state.pattern.mask),
      count: Patterns.countMask(state.pattern.mask)
    };
    return { ok: true, pattern: state.pattern };
  }

  function toggleManualCell(state, index) {
    if (!canChangeSetup(state) || state.pattern.source !== 'customManual') {
      return { ok: false, reason: 'not-editable' };
    }
    if (!Number.isInteger(index) || index < 0 || index >= Patterns.SIZE) {
      return { ok: false, reason: 'invalid' };
    }
    var mask = Patterns.cloneMask(state.pattern.mask);
    mask[index] = !mask[index];
    var count = Patterns.countMask(mask);
    if (count < 1) {
      return { ok: false, reason: 'empty-pattern', message: 'A pattern needs at least 1 cell.' };
    }
    state.pattern = {
      source: 'customManual',
      id: null,
      name: 'Custom Manual — ' + count + ' Cells',
      mask: mask,
      count: count
    };
    return { ok: true, pattern: state.pattern };
  }

  /* ------------------------------------------------------------- utility */

  function setWinnerName(state, value) {
    var name = value === null || value === undefined ? '' : String(value);
    name = name.replace(/\s+/g, ' ').trim().slice(0, MAX_WINNER_NAME);
    state.winnerName = name;
    return { ok: true, name: name };
  }

  function setPrizeAmount(state, value) {
    if (value === '' || value === null || value === undefined) {
      state.prizeAmount = 0;
      return { ok: true, prize: 0 };
    }
    var amount = typeof value === 'number' ? value : Number(String(value).trim());
    if (!Number.isFinite(amount) || amount < 0 || amount > MAX_PRIZE) {
      return {
        ok: false,
        reason: 'invalid',
        message: 'Prize must be between 0 and 10,000,000 pesos.'
      };
    }
    state.prizeAmount = Math.round(amount * 100) / 100;
    return { ok: true, prize: state.prizeAmount };
  }

  function createDrawLock() {
    var busy = false;
    return {
      isBusy: function () {
        return busy;
      },
      tryEnter: function () {
        if (busy) return false;
        busy = true;
        return true;
      },
      exit: function () {
        busy = false;
      }
    };
  }

  function verifyCard(state, entries) {
    var errors = [];
    var required = requiredNumberedCells(state);
    var missing = [];
    var seen = Object.create(null);
    var values = Array.isArray(entries) ? entries : [];
    var freeIncluded = patternIncludedFreeCenter(state);

    if (values.length !== Patterns.SIZE) {
      errors.push('A bingo card needs 25 positions.');
    }

    for (var i = 0; i < values.length; i++) {
      var raw = values[i];
      if (raw === null || raw === undefined || raw === '') {
        continue;
      }
      var value = typeof raw === 'string' ? Number(raw.trim()) : raw;
      if (!isValidNumber(value)) {
        errors.push('Position ' + (i + 1) + ' must be a whole number from 1 to 75.');
        continue;
      }
      if (seen[value]) {
        errors.push('Number ' + value + ' appears more than once on the card.');
      }
      seen[value] = true;
    }

    var calledSet = maskedNumbers(state);

    for (var r = 0; r < required.length; r++) {
      var index = required[r];
      var rawValue = values[index];
      var cardValue = typeof rawValue === 'string' ? Number(String(rawValue).trim()) : rawValue;
      if (!isValidNumber(cardValue) || !calledSet[cardValue]) {
        missing.push(index);
      }
    }

    var ok = errors.length === 0 && missing.length === 0;

    return {
      ok: ok,
      errors: errors,
      missing: missing,
      requiredCount: required.length,
      freeCenterUsed: freeIncluded,
      calledCount: state.called.length
    };
  }

  /* ------------------------------------------------------------ card mode */

  function defaultCardMode() {
    return { enabled: false, cardsPerPlayer: 1, autoDeclare: true, source: 'auto' };
  }

  function normaliseCardMode(mode) {
    var base = defaultCardMode();
    if (!mode || typeof mode !== 'object') return base;
    var count = Math.floor(Number(mode.cardsPerPlayer));
    return {
      enabled: mode.enabled === true,
      cardsPerPlayer: Number.isFinite(count) ? Math.max(1, Math.min(Cards.MAX_CARDS, count)) : 1,
      autoDeclare: mode.autoDeclare !== false,
      source: mode.source === 'manual' ? 'manual' : 'auto'
    };
  }

  function manualCards(state) {
    return normaliseCardMode(state.cardMode).source === 'manual';
  }

  function setCardMode(state, patch) {
    var before = normaliseCardMode(state.cardMode);
    var next = Object.assign({}, before, patch || {});
    state.cardMode = normaliseCardMode(next);
    if (before.source !== state.cardMode.source) {
      // Generated cards are not the player's physical card, so a source change
      // clears every accepted card. Automatic mode deals fresh cards at once.
      (state.players || []).forEach(function (player) {
        if (player.status === 'accepted') player.cards = [];
      });
      if (state.cardMode.source === 'auto') dealCards(state);
    }
    return { ok: true, cardMode: state.cardMode };
  }

  function findPlayer(state, playerId) {
    var list = state.players || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === playerId) return list[i];
    }
    return null;
  }

  function addJoinRequest(state, request) {
    var name = Cards.normaliseName(request && request.name);
    var id = request && typeof request.id === 'string' ? request.id.trim().slice(0, 40) : '';
    if (!id || !name) return { ok: false, reason: 'invalid', message: 'A player needs a name.' };
    var existing = findPlayer(state, id);
    if (existing) {
      if (existing.status === 'accepted') {
        return { ok: false, reason: 'already', player: existing };
      }
      if (existing.status === 'rejected') {
        return { ok: false, reason: 'rejected', player: existing };
      }
      existing.name = name;
      return { ok: true, player: existing, repeated: true };
    }
    if ((state.players || []).length >= MAX_PLAYERS) {
      return { ok: false, reason: 'full', message: 'The room is full.' };
    }
    var player = { id: id, name: name, status: 'pending', cards: [] };
    state.players = state.players || [];
    state.players.push(player);
    return { ok: true, player: player };
  }

  function dealCards(state) {
    var mode = normaliseCardMode(state.cardMode);
    (state.players || []).forEach(function (player) {
      if (player.status !== 'accepted') return;
      if (mode.source === 'manual') {
        // Manual players keep the cards they typed, cut to the current limit.
        player.cards = (player.cards || []).slice(0, mode.cardsPerPlayer);
        return;
      }
      player.cards = Cards.cardsFor(
        player.id + ':' + state.gameNumber,
        mode.cardsPerPlayer,
        !!state.freeCenter
      );
    });
  }

  function acceptPlayer(state, playerId) {
    var player = findPlayer(state, playerId);
    if (!player) return { ok: false, reason: 'missing', message: 'Player not found.' };
    player.status = 'accepted';
    player.cards = manualCards(state)
      ? []
      : Cards.cardsFor(
          player.id + ':' + state.gameNumber,
          normaliseCardMode(state.cardMode).cardsPerPlayer,
          !!state.freeCenter
        );
    return { ok: true, player: player };
  }

  /**
   * Validate the cards a player typed on the player screen.
   */
  function parsePlayerCards(input, options) {
    var mode = normaliseCardMode(options && options.cardMode);
    var freeCenter = !!(options && options.freeCenter);
    var list = Array.isArray(input) ? input.slice(0, mode.cardsPerPlayer) : [];
    if (!list.length) {
      return { ok: false, errors: ['No card numbers were sent.'] };
    }
    var cards = [];
    var errors = [];
    list.forEach(function (entry, index) {
      var parsed = Cards.parseManualCard(entry && entry.numbers, {
        freeCenter: freeCenter,
        label: 'Card ' + (index + 1)
      });
      if (!parsed.ok) errors = errors.concat(parsed.errors);
      else cards.push(parsed.card);
    });
    if (errors.length) return { ok: false, errors: errors.slice(0, 4) };
    return { ok: true, errors: [], cards: cards };
  }

  function setPlayerCards(state, playerId, cards) {
    var player = findPlayer(state, playerId);
    if (!player || player.status !== 'accepted') {
      return { ok: false, reason: 'missing', message: 'Player not found.' };
    }
    if (!Array.isArray(cards)) return { ok: false, reason: 'invalid', message: 'No cards.' };
    player.cards = cards.slice(0, normaliseCardMode(state.cardMode).cardsPerPlayer);
    return { ok: true, player: player };
  }

  function rejectPlayer(state, playerId) {
    var player = findPlayer(state, playerId);
    if (!player || player.status === 'accepted') return { ok: false };
    player.status = 'rejected';
    player.cards = [];
    return { ok: true, player: player };
  }

  function removePlayer(state, playerId) {
    var before = (state.players || []).length;
    state.players = (state.players || []).filter(function (player) {
      return player.id !== playerId;
    });
    return { ok: state.players.length !== before };
  }

  function resetPlayers(state) {
    state.players = [];
    return { ok: true };
  }

  function playerProgress(state, player) {
    return Cards.playerCardsProgress(player, state.called, state.pattern.mask, !!state.freeCenter);
  }

  function winningPlayerCard(state) {
    if (!state.locked) return null;
    return Cards.winningCard(state.players || [], state.called, state.pattern.mask, !!state.freeCenter);
  }

  /**
   * The state sent to the room. Player ids and cards stay on the host and
   * travel only to the player's own topic.
   */
  function publicState(state) {
    var copy = JSON.parse(JSON.stringify(state));
    copy.players = [];
    copy.playerCount = (state.players || []).length;
    copy.acceptedCount = (state.players || []).filter(function (player) {
      return player.status === 'accepted';
    }).length;
    return copy;
  }

  function summary(state) {
    var cardMode = normaliseCardMode(state.cardMode);
    return {
      gameNumber: state.gameNumber,
      status: state.status,
      mode: state.mode,
      pattern: {
        source: state.pattern.source,
        id: state.pattern.id,
        name: state.pattern.name,
        count: state.pattern.count,
        mask: Patterns.cloneMask(state.pattern.mask)
      },
      freeCenter: !!state.freeCenter,
      locked: !!state.locked,
      winnerName: state.winnerName || '',
      winnerCard: state.winnerCard || '',
      cardMode: cardMode,
      players: JSON.parse(JSON.stringify(state.players || [])),
      prizeAmount: Number(state.prizeAmount) || 0,
      winnerAnnounced: !!state.winnerAnnounced,
      called: state.called.slice(),
      totalCalled: state.called.length,
      remaining: remainingCount(state)
    };
  }

  var api = {
    MAX_NUMBER: MAX_NUMBER,
    MAX_WINNER_NAME: MAX_WINNER_NAME,
    MAX_PLAYERS: MAX_PLAYERS,
    MAX_PRIZE: MAX_PRIZE,
    SCHEMA_VERSION: SCHEMA_VERSION,
    STATUS_SETUP: STATUS_SETUP,
    STATUS_PLAYING: STATUS_PLAYING,
    VALID_STATUS: VALID_STATUS,
    VALID_MODE: VALID_MODE,
    VALID_SOURCE: VALID_SOURCE,
    VALID_CARD_SOURCE: VALID_CARD_SOURCE,
    FREE_INDEX: FREE_INDEX,
    DEFAULT_SHORTCUTS: DEFAULT_SHORTCUTS,
    SHORTCUT_ACTIONS: SHORTCUT_ACTIONS,
    isValidNumber: isValidNumber,
    defaultPrefs: defaultPrefs,
    createState: createState,
    cloneState: cloneState,
    isLocked: isLocked,
    isPatternEditable: isPatternEditable,
    canChangeSetup: canChangeSetup,
    calledNumbers: calledNumbers,
    totalCalled: totalCalled,
    remainingCount: remainingCount,
    latestNumber: latestNumber,
    recentNumbers: recentNumbers,
    progress: progress,
    isComplete: isComplete,
    letterOf: letterOf,
    requiredNumberedCells: requiredNumberedCells,
    patternIncludedFreeCenter: patternIncludedFreeCenter,
    lockPattern: lockPattern,
    startGame: startGame,
    callNumber: callNumber,
    availableNumbers: availableNumbers,
    drawAuto: drawAuto,
    undoLastCall: undoLastCall,
    resetGame: resetGame,
    newGame: newGame,
    setCustomCount: setCustomCount,
    applyCustomRandom: applyCustomRandom,
    applyRandomCount: applyRandomCount,
    applyStandard: applyStandard,
    stepStandardPattern: stepStandardPattern,
    applyRandomStandardPattern: applyRandomStandardPattern,
    setFreeCenter: setFreeCenter,
    setMode: setMode,
    setSource: setSource,
    toggleManualCell: toggleManualCell,
    createDrawLock: createDrawLock,
    setWinnerName: setWinnerName,
    setPrizeAmount: setPrizeAmount,
    verifyCard: verifyCard,
    defaultCardMode: defaultCardMode,
    normaliseCardMode: normaliseCardMode,
    setCardMode: setCardMode,
    addJoinRequest: addJoinRequest,
    acceptPlayer: acceptPlayer,
    rejectPlayer: rejectPlayer,
    removePlayer: removePlayer,
    resetPlayers: resetPlayers,
    dealCards: dealCards,
    parsePlayerCards: parsePlayerCards,
    setPlayerCards: setPlayerCards,
    findPlayer: findPlayer,
    manualCards: manualCards,
    playerProgress: playerProgress,
    winningPlayerCard: winningPlayerCard,
    publicState: publicState,
    summary: summary
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (global) {
    global.BingoLive = global.BingoLive || {};
    global.BingoLive.Game = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
