/*!
 * BINGO LIVE — versioned LocalStorage persistence with validation and recovery.
 * Framework-free, runs in the browser (window.BingoLive.Storage) and in tests (CommonJS).
 */
(function (global) {
  'use strict';

  var Patterns =
    typeof module === 'object' && module.exports
      ? require('./patterns.js')
      : global.BingoLive.Patterns;
  var Game =
    typeof module === 'object' && module.exports
      ? require('./game.js')
      : global.BingoLive.Game;

  var SCHEMA_VERSION = Game.SCHEMA_VERSION;
  var STORAGE_KEY = 'bingo-live:game-state';
  var BACKUP_KEY = 'bingo-live:game-state:recovery-copy';

  function resolveStorage(storage) {
    if (storage) return storage;
    try {
      if (global && global.localStorage) return global.localStorage;
    } catch (error) {
      return null;
    }
    return null;
  }

  function isObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function normaliseShortcuts(raw) {
    var shortcuts = Object.assign({}, Game.DEFAULT_SHORTCUTS);
    if (isObject(raw)) {
      Game.SHORTCUT_ACTIONS.forEach(function (action) {
        var value = raw[action.id];
        if (typeof value === 'string' && value.trim() !== '') {
          shortcuts[action.id] = value.trim().toLowerCase();
        }
      });
    }
    return shortcuts;
  }

  function normaliseCards(raw) {
    if (!Array.isArray(raw)) return [];
    var cards = [];
    raw.slice(0, 5).forEach(function (card) {
      if (!isObject(card) || !Array.isArray(card.numbers) || card.numbers.length !== 25) return;
      var numbers = card.numbers.map(function (value) {
        return Number(value) || 0;
      });
      var valid = numbers.every(function (value) {
        return Number.isInteger(value) && value >= 0 && value <= 75;
      });
      if (!valid) return;
      cards.push({
        id: String(card.id || 'card'),
        label: String(card.label || 'Card').slice(0, 12),
        numbers: numbers,
        freeCenter: !!card.freeCenter
      });
    });
    return cards;
  }

  function normalisePlayers(raw) {
    if (!Array.isArray(raw)) return [];
    var players = [];
    raw.slice(0, Game.MAX_PLAYERS).forEach(function (player) {
      if (!isObject(player)) return;
      var id = typeof player.id === 'string' ? player.id.trim().slice(0, 40) : '';
      var name = typeof player.name === 'string' ? player.name.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
      if (!id || !name) return;
      var status =
        player.status === 'accepted' || player.status === 'rejected' ? player.status : 'pending';
      players.push({
        id: id,
        name: name,
        status: status,
        cards: status === 'accepted' ? normaliseCards(player.cards) : []
      });
    });
    return players;
  }

  /**
   * Validate a decoded state. Returns { ok, state, errors }.
   * A state is only restored when every field passes.
   */
  function validateState(raw) {
    var errors = [];

    if (!isObject(raw)) {
      return { ok: false, errors: ['Saved data is not a game object.'] };
    }
    if (raw.version !== SCHEMA_VERSION) {
      return {
        ok: false,
        errors: ['Saved data uses schema version ' + raw.version + ' instead of ' + SCHEMA_VERSION + '.']
      };
    }
    if (!Number.isInteger(raw.gameNumber) || raw.gameNumber < 1) {
      errors.push('Game number is invalid.');
    }
    if (Game.VALID_STATUS.indexOf(raw.status) === -1) {
      errors.push('Game status is invalid.');
    }
    if (Game.VALID_MODE.indexOf(raw.mode) === -1) {
      errors.push('Calling mode is invalid.');
    }
    if (typeof raw.locked !== 'boolean') {
      errors.push('Pattern lock state is invalid.');
    }
    if (typeof raw.freeCenter !== 'boolean') {
      errors.push('Free Center setting is invalid.');
    }
    if (raw.winnerName !== undefined && raw.winnerName !== null) {
      if (typeof raw.winnerName !== 'string') {
        errors.push('Winner name is invalid.');
      } else if (raw.winnerName.length > Game.MAX_WINNER_NAME) {
        errors.push('Winner name is too long.');
      }
    }
    if (raw.prizeAmount !== undefined && raw.prizeAmount !== null) {
      if (
        typeof raw.prizeAmount !== 'number' ||
        !Number.isFinite(raw.prizeAmount) ||
        raw.prizeAmount < 0 ||
        raw.prizeAmount > Game.MAX_PRIZE
      ) {
        errors.push('Prize amount is invalid.');
      }
    }
    if (raw.winnerAnnounced !== undefined && raw.winnerAnnounced !== null) {
      if (typeof raw.winnerAnnounced !== 'boolean') {
        errors.push('Winner announcement state is invalid.');
      }
    }
    var count = Patterns.parseCount(raw.customCount);
    if (!count.ok) {
      errors.push('Highlighted cell count is invalid.');
    }

    if (!Array.isArray(raw.called)) {
      errors.push('Called numbers are missing.');
    } else {
      var seen = Object.create(null);
      for (var i = 0; i < raw.called.length; i++) {
        var number = raw.called[i];
        if (!Game.isValidNumber(number)) {
          errors.push('Called numbers must be whole numbers from 1 to 75.');
          break;
        }
        if (seen[number]) {
          errors.push('Called numbers contain the duplicate ' + number + '.');
          break;
        }
        seen[number] = true;
      }
      if (raw.locked && raw.status !== Game.STATUS_PLAYING) {
        errors.push('A locked winning pattern must belong to a game in progress.');
      }
    }

    if (!isObject(raw.pattern)) {
      errors.push('Winning pattern is missing.');
    } else {
      if (Game.VALID_SOURCE.indexOf(raw.pattern.source) === -1) {
        errors.push('Pattern source is invalid.');
      }
      if (typeof raw.pattern.name !== 'string' || raw.pattern.name.trim() === '') {
        errors.push('Pattern name is missing.');
      }
      if (!Patterns.isValidMask(raw.pattern.mask)) {
        errors.push('Pattern mask must hold 25 positions.');
      } else if (Patterns.countMask(raw.pattern.mask) !== raw.pattern.count) {
        errors.push('Pattern cell count does not match its mask.');
      } else if (raw.pattern.count < 1) {
        errors.push('A pattern needs at least one highlighted cell.');
      }
      if (raw.pattern.source === 'standard' && !Patterns.getStandardPattern(raw.pattern.id)) {
        errors.push('Standard pattern is unknown.');
      }
    }

    if (errors.length) {
      return { ok: false, errors: errors };
    }

    var prefs = isObject(raw.prefs) ? raw.prefs : {};
    var state = {
      version: SCHEMA_VERSION,
      gameNumber: raw.gameNumber,
      status: raw.status,
      mode: raw.mode,
      called: raw.called.slice(),
      locked: raw.locked,
      customCount: count.count,
      freeCenter: raw.freeCenter,
      winnerName: typeof raw.winnerName === 'string' ? raw.winnerName : '',
      prizeAmount: typeof raw.prizeAmount === 'number' ? raw.prizeAmount : 0,
      winnerAnnounced: raw.winnerAnnounced === true,
      winnerCard: typeof raw.winnerCard === 'string' ? raw.winnerCard.slice(0, 40) : '',
      cardMode: Game.normaliseCardMode(raw.cardMode),
      players: normalisePlayers(raw.players),
      pattern: {
        source: raw.pattern.source,
        id: raw.pattern.id || null,
        name: raw.pattern.name,
        mask: raw.pattern.mask.slice(),
        count: raw.pattern.count
      },
      prefs: {
        sound: typeof prefs.sound === 'boolean' ? prefs.sound : true,
        speech: typeof prefs.speech === 'boolean' ? prefs.speech : false,
        presentation: typeof prefs.presentation === 'boolean' ? prefs.presentation : false,
        shortcuts: normaliseShortcuts(prefs.shortcuts)
      }
    };

    return { ok: true, state: state, errors: [] };
  }

  function save(state, storage) {
    var target = resolveStorage(storage);
    if (!target) {
      return {
        ok: false,
        warning:
          'LocalStorage is unavailable in this browser, so the game cannot be saved between sessions.'
      };
    }
    try {
      target.setItem(STORAGE_KEY, JSON.stringify(state));
      return { ok: true, warning: null };
    } catch (error) {
      return {
        ok: false,
        warning: 'The game could not be saved (browser storage is full or blocked).'
      };
    }
  }

  function keepRecoveryCopy(raw, storage) {
    var target = resolveStorage(storage);
    if (!target || typeof raw !== 'string') return;
    try {
      target.setItem(BACKUP_KEY, raw);
    } catch (error) {
      /* A failed backup must not break loading. */
    }
  }

  function load(storage) {
    var target = resolveStorage(storage);
    if (!target) {
      return {
        state: null,
        warning:
          'LocalStorage is unavailable in this browser. The game will run, but it cannot be restored after a refresh.'
      };
    }

    var raw = null;
    try {
      raw = target.getItem(STORAGE_KEY);
    } catch (error) {
      return {
        state: null,
        warning: 'Saved game data could not be read from browser storage.'
      };
    }

    if (raw === null || raw === '') {
      return { state: null, warning: null };
    }

    var decoded = null;
    try {
      decoded = JSON.parse(raw);
    } catch (error) {
      keepRecoveryCopy(raw, target);
      return {
        state: null,
        warning:
          'The saved game could not be decoded (invalid JSON). A recovery copy was kept and a fresh game was started.'
      };
    }

    var result = validateState(decoded);
    if (!result.ok) {
      keepRecoveryCopy(raw, target);
      return {
        state: null,
        warning:
          'The saved game failed validation (' +
          result.errors[0] +
          '). A recovery copy was kept and a fresh game was started.'
      };
    }

    return { state: result.state, warning: null };
  }

  function clear(storage) {
    var target = resolveStorage(storage);
    if (!target) return false;
    try {
      target.removeItem(STORAGE_KEY);
      return true;
    } catch (error) {
      return false;
    }
  }

  var api = {
    SCHEMA_VERSION: SCHEMA_VERSION,
    STORAGE_KEY: STORAGE_KEY,
    BACKUP_KEY: BACKUP_KEY,
    validateState: validateState,
    save: save,
    load: load,
    clear: clear
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (global) {
    global.BingoLive = global.BingoLive || {};
    global.BingoLive.Storage = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
