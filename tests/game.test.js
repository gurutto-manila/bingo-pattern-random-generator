'use strict';

const { assert, suite, test, seededRandomInt } = require('./harness.js');
const Game = require('../assets/js/game.js');
const Patterns = require('../assets/js/patterns.js');

module.exports = function run() {
  suite('Game setup defaults', () => {
    test('a fresh state starts in Setup with 12 custom cells', () => {
      const state = Game.createState();
      assert.strictEqual(state.gameNumber, 1);
      assert.strictEqual(state.status, 'setup');
      assert.strictEqual(state.mode, 'manual');
      assert.strictEqual(state.locked, false);
      assert.strictEqual(state.called.length, 0);
      assert.strictEqual(state.customCount, 12);
      assert.strictEqual(state.freeCenter, false);
      assert.strictEqual(state.pattern.source, 'customRandom');
      assert.strictEqual(state.pattern.count, 12);
    });
  });

  suite('Number calling', () => {
    test('prevents duplicate calls', () => {
      const state = Game.createState();
      assert.strictEqual(Game.callNumber(state, 7).ok, true);
      const duplicate = Game.callNumber(state, 7);
      assert.strictEqual(duplicate.ok, false);
      assert.strictEqual(duplicate.reason, 'duplicate');
      assert.deepStrictEqual(state.called, [7]);
      assert.strictEqual(Game.totalCalled(state), 1);
      assert.strictEqual(Game.remainingCount(state), 74);
    });

    test('rejects invalid numbers', () => {
      const state = Game.createState();
      [0, 76, -1, 4.5, '12', null, undefined, NaN].forEach((value) => {
        const result = Game.callNumber(state, value);
        assert.strictEqual(result.ok, false, 'value ' + String(value));
      });
      assert.strictEqual(state.called.length, 0);
    });

    test('records the letter for each call', () => {
      const state = Game.createState();
      assert.strictEqual(Game.callNumber(state, 1).letter, 'B');
      assert.strictEqual(Game.callNumber(state, 16).letter, 'I');
      assert.strictEqual(Game.callNumber(state, 45).letter, 'N');
      assert.strictEqual(Game.callNumber(state, 60).letter, 'G');
      assert.strictEqual(Game.callNumber(state, 75).letter, 'O');
    });

    test('calls all 75 balls without duplication', () => {
      const state = Game.createState();
      state.mode = 'auto';
      const randomInt = seededRandomInt(2026);
      const seen = new Set();
      for (let i = 0; i < 75; i++) {
        const result = Game.drawAuto(state, randomInt);
        assert.strictEqual(result.ok, true, 'draw ' + i);
        assert.ok(!seen.has(result.number));
        seen.add(result.number);
      }
      assert.strictEqual(seen.size, 75);
      assert.strictEqual(Game.totalCalled(state), 75);
      assert.strictEqual(Game.isComplete(state), true);
      assert.strictEqual(Game.drawAuto(state, randomInt).ok, false);
    });

    test('latest, recent and progress track chronological calls', () => {
      const state = Game.createState();
      [5, 18, 33, 47, 61, 72].forEach((number) => Game.callNumber(state, number));
      assert.strictEqual(Game.latestNumber(state), 72);
      assert.deepStrictEqual(Game.recentNumbers(state, 5), [18, 33, 47, 61, 72]);
      assert.strictEqual(Game.progress(state), 6 / 75);
    });
  });

  suite('Pattern locking and game integrity', () => {
    test('starting the game locks the pattern', () => {
      const state = Game.createState();
      Game.startGame(state);
      assert.strictEqual(state.locked, true);
      assert.strictEqual(state.status, 'playing');
      assert.strictEqual(Game.isPatternEditable(state), false);
    });

    test('the first called ball locks the pattern and setup controls', () => {
      const state = Game.createState();
      assert.strictEqual(Game.isPatternEditable(state), true);
      Game.callNumber(state, 12);
      assert.strictEqual(state.locked, true);
      assert.strictEqual(state.status, 'playing');

      const generate = Game.applyCustomRandom(state, 5);
      assert.strictEqual(generate.ok, false);
      assert.strictEqual(generate.reason, 'locked');

      const standard = Game.applyStandard(state, 'four-corners');
      assert.strictEqual(standard.ok, false);

      const freeCenter = Game.setFreeCenter(state, true);
      assert.strictEqual(freeCenter.ok, false);

      const mode = Game.setMode(state, 'auto');
      assert.strictEqual(mode.ok, false);

      const count = Game.setCustomCount(state, 9);
      assert.strictEqual(count.ok, false);

      const manualToggle = Game.toggleManualCell(state, 0);
      assert.strictEqual(manualToggle.ok, false);
    });
  });

  suite('Custom random and standard selection', () => {
    test('generating applies the requested count and never repeats silently', () => {
      const state = Game.createState();
      const first = Game.applyCustomRandom(state, 12);
      assert.strictEqual(first.ok, true);
      assert.strictEqual(state.pattern.count, 12);
      assert.strictEqual(state.customCount, 12);

      const second = Game.applyCustomRandom(state, 12);
      assert.strictEqual(second.ok, true);
      assert.notStrictEqual(
        Patterns.maskKey(state.pattern.mask),
        Patterns.maskKey(first.pattern.mask)
      );
    });

    test('invalid counts are rejected and the state is unchanged', () => {
      const state = Game.createState();
      const before = state.pattern.count;
      ['0', '26', '2.5', ''].forEach((value) => {
        const result = Game.applyCustomRandom(state, value);
        assert.strictEqual(result.ok, false);
        assert.strictEqual(state.pattern.count, before);
      });
    });

    test('standard patterns keep their shape when Free Center changes', () => {
      const state = Game.createState();
      Game.applyStandard(state, 'four-corners');
      const maskBefore = Patterns.maskKey(state.pattern.mask);
      const countBefore = state.pattern.count;

      Game.setFreeCenter(state, true);
      assert.strictEqual(Patterns.maskKey(state.pattern.mask), maskBefore);
      assert.strictEqual(state.pattern.count, countBefore);

      Game.setFreeCenter(state, false);
      assert.strictEqual(Patterns.maskKey(state.pattern.mask), maskBefore);
    });

    test('turning Free Center on for a custom pattern includes the centre', () => {
      const state = Game.createState();
      state.pattern.mask[Patterns.FREE_INDEX] = false;
      state.pattern.count = Patterns.countMask(state.pattern.mask);
      Game.setFreeCenter(state, true);
      assert.strictEqual(state.pattern.mask[Patterns.FREE_INDEX], true);
      assert.strictEqual(state.pattern.count, 12);
    });

    test('switching to standard selects a predefined mask', () => {
      const state = Game.createState();
      const result = Game.setSource(state, 'standard');
      assert.strictEqual(result.ok, true);
      assert.strictEqual(state.pattern.source, 'standard');
      assert.ok(Patterns.getStandardPattern(state.pattern.id));
    });

    test('custom manual editing names the pattern and can toggle cells', () => {
      const state = Game.createState();
      Game.setSource(state, 'customManual');
      const before = state.pattern.count;
      const cellIndex = state.pattern.mask.findIndex ? state.pattern.mask.findIndex((on) => !on) : (state.pattern.mask[0] ? 1 : 0);
      const result = Game.toggleManualCell(state, cellIndex);
      assert.strictEqual(result.ok, true);
      assert.strictEqual(state.pattern.count, before + 1);
      assert.strictEqual(state.pattern.name, 'Custom Manual — ' + state.pattern.count + ' Cells');
    });
  });

  suite('Undo Last Call', () => {
    test('restores the previous latest ball, counts and history', () => {
      const state = Game.createState();
      [4, 19, 31, 52].forEach((number) => Game.callNumber(state, number));
      assert.strictEqual(Game.totalCalled(state), 4);

      const result = Game.undoLastCall(state);
      assert.strictEqual(result.ok, true);
      assert.strictEqual(result.number, 52);
      assert.deepStrictEqual(state.called, [4, 19, 31]);
      assert.strictEqual(Game.latestNumber(state), 31);
      assert.strictEqual(Game.totalCalled(state), 3);
      assert.strictEqual(Game.remainingCount(state), 72);
      assert.strictEqual(Game.recentNumbers(state, 5).length, 3);
    });

    test('does not unlock an active game pattern', () => {
      const state = Game.createState();
      Game.callNumber(state, 9);
      Game.callNumber(state, 23);
      Game.undoLastCall(state);
      Game.undoLastCall(state);
      assert.strictEqual(state.called.length, 0);
      assert.strictEqual(state.locked, true, 'undo must not unlock the pattern');
      assert.strictEqual(Game.isPatternEditable(state), false);
    });

    test('reports an empty history instead of failing hard', () => {
      const state = Game.createState();
      const result = Game.undoLastCall(state);
      assert.strictEqual(result.ok, false);
      assert.strictEqual(result.reason, 'empty');
    });

    test('an undone number can be called again', () => {
      const state = Game.createState();
      Game.callNumber(state, 44);
      Game.undoLastCall(state);
      assert.strictEqual(Game.callNumber(state, 44).ok, true);
    });
  });

  suite('Concurrent draw prevention', () => {
    test('the draw lock only allows one draw at a time', () => {
      const lock = Game.createDrawLock();
      assert.strictEqual(lock.isBusy(), false);
      assert.strictEqual(lock.tryEnter(), true);
      assert.strictEqual(lock.isBusy(), true);
      assert.strictEqual(lock.tryEnter(), false);
      lock.exit();
      assert.strictEqual(lock.isBusy(), false);
      assert.strictEqual(lock.tryEnter(), true);
    });
  });

  suite('New game and reset', () => {
    test('a new game increments the number and clears the game', () => {
      const state = Game.createState();
      Game.callNumber(state, 3);
      Game.callNumber(state, 20);
      Game.newGame(state);
      assert.strictEqual(state.gameNumber, 2);
      assert.strictEqual(state.called.length, 0);
      assert.strictEqual(state.locked, false);
      assert.strictEqual(state.status, 'setup');
      assert.strictEqual(state.pattern.count, 12);
      assert.strictEqual(Game.isPatternEditable(state), true);
    });

    test('a new game keeps the standard pattern shape', () => {
      const state = Game.createState();
      Game.applyStandard(state, 'x-pattern');
      Game.callNumber(state, 5);
      Game.newGame(state);
      assert.strictEqual(state.pattern.id, 'x-pattern');
      assert.strictEqual(state.pattern.count, 9);
      assert.strictEqual(state.locked, false);
    });

    test('a new game keeps Free Center and the custom count', () => {
      const state = Game.createState();
      Game.setCustomCount(state, 15);
      Game.applyCustomRandom(state, 15);
      Game.setFreeCenter(state, true);
      Game.newGame(state);
      assert.strictEqual(state.customCount, 15);
      assert.strictEqual(state.freeCenter, true);
      assert.strictEqual(state.pattern.count, 15);
      assert.strictEqual(state.pattern.mask[Patterns.FREE_INDEX], true);
    });

    test('reset keeps the game number and unlocks setup', () => {
      const state = Game.createState({ gameNumber: 4 });
      Game.callNumber(state, 21);
      Game.resetGame(state);
      assert.strictEqual(state.gameNumber, 4);
      assert.strictEqual(state.called.length, 0);
      assert.strictEqual(state.locked, false);
      assert.strictEqual(state.status, 'setup');
    });
  });

  suite('Winner validation', () => {
    function cardFromMask(mask, called) {
      const card = new Array(25).fill(null);
      const pool = called.slice();
      let poolIndex = 0;
      mask.forEach((on, index) => {
        if (on) {
          card[index] = pool[poolIndex % pool.length];
          poolIndex += 1;
        }
      });
      return card;
    }

    test('a card that completes the locked pattern is valid', () => {
      const state = Game.createState();
      Game.applyStandard(state, 'four-corners');
      [1, 16, 61, 75].forEach((number) => Game.callNumber(state, number));
      const card = new Array(25).fill(null);
      card[0] = 1;
      card[4] = 16;
      card[20] = 61;
      card[24] = 75;
      const result = Game.verifyCard(state, card);
      assert.strictEqual(result.ok, true, JSON.stringify(result));
      assert.strictEqual(result.requiredCount, 4);
      assert.deepStrictEqual(result.missing, []);
    });

    test('a card with an uncalled pattern number is rejected', () => {
      const state = Game.createState();
      Game.applyStandard(state, 'four-corners');
      [1, 16, 61].forEach((number) => Game.callNumber(state, number));
      const card = new Array(25).fill(null);
      card[0] = 1;
      card[4] = 16;
      card[20] = 61;
      card[24] = 75;
      const result = Game.verifyCard(state, card);
      assert.strictEqual(result.ok, false);
      assert.deepStrictEqual(result.missing, [24]);
    });

    test('called numbers outside the pattern do not create a win', () => {
      const state = Game.createState();
      Game.applyStandard(state, 'outside-frame');
      for (let number = 1; number <= 40; number++) Game.callNumber(state, number);
      const result = Game.verifyCard(state, new Array(25).fill(null));
      assert.strictEqual(result.ok, false);
      assert.strictEqual(result.missing.length, 16);
    });

    test('Free Center removes one numbered requirement', () => {
      const state = Game.createState();
      Game.applyCustomRandom(state, 12);
      Game.setFreeCenter(state, true);
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].forEach((number) => Game.callNumber(state, number));

      const card = new Array(25).fill(null);
      const required = Game.requiredNumberedCells(state);
      assert.strictEqual(required.length, 11);
      required.forEach((index, position) => {
        card[index] = position + 1;
      });

      const result = Game.verifyCard(state, card);
      assert.strictEqual(result.ok, true, JSON.stringify(result));
      assert.strictEqual(result.freeCenterUsed, true);
      assert.strictEqual(result.requiredCount, 11);
    });

    test('duplicate card numbers and out-of-range values are reported', () => {
      const state = Game.createState();
      Game.startGame(state);
      const card = new Array(25).fill(null);
      card[0] = 7;
      card[1] = 7;
      card[2] = 99;
      const result = Game.verifyCard(state, card);
      assert.strictEqual(result.ok, false);
      assert.ok(result.errors.length >= 2);
    });

    test('the centre still needs a number when Free Center is off', () => {
      const state = Game.createState();
      Game.applyStandard(state, 'full-house');
      const card = new Array(25).fill(null);
      const called = [];
      for (let number = 1; number <= 75; number++) {
        called.push(number);
        Game.callNumber(state, number);
      }
      card.forEach((_, index) => {
        card[index] = called[index];
      });
      const result = Game.verifyCard(state, card);
      assert.strictEqual(result.ok, true, JSON.stringify(result));
      assert.strictEqual(result.requiredCount, 25);
    });
  });

  suite('Winner announcement', () => {
    test('a winner name and prize are stored with the game', () => {
      const state = Game.createState();
      const name = Game.setWinnerName(state, '  Juan   Dela Cruz ');
      assert.strictEqual(name.name, 'Juan Dela Cruz');
      const prize = Game.setPrizeAmount(state, '5000');
      assert.strictEqual(prize.ok, true);
      assert.strictEqual(state.prizeAmount, 5000);

      const summary = Game.summary(state);
      assert.strictEqual(summary.winnerName, 'Juan Dela Cruz');
      assert.strictEqual(summary.prizeAmount, 5000);
    });

    test('a new game clears the winner name and keeps the prize', () => {
      const state = Game.createState();
      Game.setWinnerName(state, 'Juan Dela Cruz');
      Game.setPrizeAmount(state, 5000);
      Game.newGame(state);
      assert.strictEqual(state.winnerName, '');
      assert.strictEqual(state.prizeAmount, 5000);
    });

    test('invalid prize amounts are rejected', () => {
      const state = Game.createState();
      assert.strictEqual(Game.setPrizeAmount(state, 'abc').ok, false);
      assert.strictEqual(Game.setPrizeAmount(state, -5).ok, false);
      assert.strictEqual(Game.setPrizeAmount(state, Game.MAX_PRIZE + 1).ok, false);
      assert.strictEqual(state.prizeAmount, 0);
      assert.strictEqual(Game.setPrizeAmount(state, '').ok, true);
    });

    test('a long winner name is capped at 80 characters', () => {
      const state = Game.createState();
      const result = Game.setWinnerName(state, 'A'.repeat(120));
      assert.strictEqual(result.name.length, 80);
    });
  });
};
