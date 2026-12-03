'use strict';

const { assert, suite, test, fakeStorage } = require('./harness.js');
const Game = require('../assets/js/game.js');
const Patterns = require('../assets/js/patterns.js');
const Storage = require('../assets/js/storage.js');

module.exports = function run() {
  suite('LocalStorage round trip', () => {
    test('saves and restores the exact ongoing game', () => {
      const storage = fakeStorage();
      const state = Game.createState();
      state.mode = 'auto';
      Game.setCustomCount(state, 12);
      Game.applyCustomRandom(state, 12);
      Game.setFreeCenter(state, true);
      [3, 18, 34, 49, 63].forEach((number) => Game.callNumber(state, number));
      state.prefs.presentation = true;
      state.prefs.sound = false;

      assert.strictEqual(Storage.save(state, storage).ok, true);

      const loaded = Storage.load(storage);
      assert.strictEqual(loaded.warning, null);
      assert.ok(loaded.state);
      assert.strictEqual(loaded.state.gameNumber, state.gameNumber);
      assert.strictEqual(loaded.state.mode, 'auto');
      assert.strictEqual(loaded.state.freeCenter, true);
      assert.strictEqual(loaded.state.locked, true);
      assert.strictEqual(loaded.state.status, 'playing');
      assert.deepStrictEqual(loaded.state.called, [3, 18, 34, 49, 63]);
      assert.strictEqual(loaded.state.pattern.count, 12);
      assert.strictEqual(loaded.state.pattern.mask[12], true);
      assert.strictEqual(loaded.state.prefs.presentation, true);
      assert.strictEqual(loaded.state.prefs.sound, false);
    });

    test('restores the exact custom random mask, not a new one', () => {
      const storage = fakeStorage();
      const state = Game.createState();
      Game.applyCustomRandom(state, 17);
      const savedMask = state.pattern.mask.slice();
      Storage.save(state, storage);
      const loaded = Storage.load(storage);
      assert.deepStrictEqual(loaded.state.pattern.mask, savedMask);
      assert.strictEqual(loaded.state.pattern.source, 'customRandom');
      assert.strictEqual(loaded.state.customCount, 17);
    });

    test('restores the winner name and prize', () => {
      const storage = fakeStorage();
      const state = Game.createState();
      Game.setWinnerName(state, 'Machael Gregorio');
      Game.setPrizeAmount(state, 5000);
      Storage.save(state, storage);
      const loaded = Storage.load(storage);
      assert.strictEqual(loaded.state.winnerName, 'Machael Gregorio');
      assert.strictEqual(loaded.state.prizeAmount, 5000);
    });

    test('a saved game without winner fields still restores', () => {
      const storage = fakeStorage();
      const state = Game.createState();
      delete state.winnerName;
      delete state.prizeAmount;
      storage.setItem(Storage.STORAGE_KEY, JSON.stringify(state));
      const loaded = Storage.load(storage);
      assert.ok(loaded.state);
      assert.strictEqual(loaded.state.winnerName, '');
      assert.strictEqual(loaded.state.prizeAmount, 0);
    });

    test('returns no state and no warning for a first visit', () => {
      const loaded = Storage.load(fakeStorage());
      assert.strictEqual(loaded.state, null);
      assert.strictEqual(loaded.warning, null);
    });
  });

  suite('Recovery from corrupted or incompatible data', () => {
    test('invalid JSON is kept as a recovery copy and reported', () => {
      const storage = fakeStorage();
      storage.setItem(Storage.STORAGE_KEY, '{"version":1,"gameNumber":');
      const loaded = Storage.load(storage);
      assert.strictEqual(loaded.state, null);
      assert.match(loaded.warning, /could not be decoded/i);
      assert.ok(storage.getItem(Storage.BACKUP_KEY));
    });

    test('structurally invalid data is rejected with a warning', () => {
      const storage = fakeStorage();
      const broken = Game.createState();
      broken.called = [5, 5, 9];
      storage.setItem(Storage.STORAGE_KEY, JSON.stringify(broken));
      const loaded = Storage.load(storage);
      assert.strictEqual(loaded.state, null);
      assert.match(loaded.warning, /failed validation/i);
      assert.ok(storage.getItem(Storage.BACKUP_KEY));
    });

    test('a mask that disagrees with its count is rejected', () => {
      const storage = fakeStorage();
      const broken = Game.createState();
      broken.pattern.count = Patterns.countMask(broken.pattern.mask) + 1;
      storage.setItem(Storage.STORAGE_KEY, JSON.stringify(broken));
      const loaded = Storage.load(storage);
      assert.strictEqual(loaded.state, null);
      assert.match(loaded.warning, /does not match/i);
    });

    test('an incompatible schema version is not silently discarded', () => {
      const storage = fakeStorage();
      const saved = Game.createState();
      saved.version = 0;
      storage.setItem(Storage.STORAGE_KEY, JSON.stringify(saved));
      const loaded = Storage.load(storage);
      assert.strictEqual(loaded.state, null);
      assert.match(loaded.warning, /schema version/i);
      assert.ok(storage.getItem(Storage.BACKUP_KEY));
    });

    test('invalid preferences fall back without losing the game', () => {
      const storage = fakeStorage();
      const saved = Game.createState();
      saved.prefs = { sound: 'yes', speech: 3, presentation: null, shortcuts: { undo: 42 } };
      storage.setItem(Storage.STORAGE_KEY, JSON.stringify(saved));
      const loaded = Storage.load(storage);
      assert.ok(loaded.state, 'game data should still restore');
      assert.strictEqual(loaded.state.prefs.sound, true);
      assert.strictEqual(loaded.state.prefs.speech, false);
      assert.strictEqual(loaded.state.prefs.presentation, false);
      assert.strictEqual(loaded.state.prefs.shortcuts.undo, Game.DEFAULT_SHORTCUTS.undo);
      assert.strictEqual(saved.called.length, 0);
    });

    test('custom shortcut bindings survive a reload', () => {
      const storage = fakeStorage();
      const state = Game.createState();
      state.prefs.shortcuts.undo = 'ctrl+u';
      Storage.save(state, storage);
      const loaded = Storage.load(storage);
      assert.strictEqual(loaded.state.prefs.shortcuts.undo, 'ctrl+u');
      assert.strictEqual(loaded.state.prefs.shortcuts.nextBall, 'space');
    });
  });

  suite('Validation details', () => {
    test('accepts a valid restored state', () => {
      const state = Game.createState();
      Game.callNumber(state, 11);
      const result = Storage.validateState(JSON.parse(JSON.stringify(state)));
      assert.strictEqual(result.ok, true);
      assert.deepStrictEqual(result.errors, []);
    });

    test('rejects a locked pattern that is not part of a running game', () => {
      const state = Game.createState();
      state.locked = true;
      state.status = 'setup';
      const result = Storage.validateState(JSON.parse(JSON.stringify(state)));
      assert.strictEqual(result.ok, false);
      assert.match(result.errors.join(' '), /game in progress/i);
    });

    test('rejects an unknown standard pattern id', () => {
      const state = Game.createState();
      Game.applyStandard(state, 'x-pattern');
      state.pattern.id = 'not-a-pattern';
      const result = Storage.validateState(JSON.parse(JSON.stringify(state)));
      assert.strictEqual(result.ok, false);
    });

    test('rejects an invalid winner prize', () => {
      const state = Game.createState();
      state.prizeAmount = -1;
      const result = Storage.validateState(JSON.parse(JSON.stringify(state)));
      assert.strictEqual(result.ok, false);
      assert.match(result.errors.join(' '), /prize/i);
    });

    test('clear removes the saved game', () => {
      const storage = fakeStorage();
      Storage.save(Game.createState(), storage);
      assert.ok(storage.getItem(Storage.STORAGE_KEY));
      Storage.clear(storage);
      assert.strictEqual(storage.getItem(Storage.STORAGE_KEY), null);
    });
  });
};
