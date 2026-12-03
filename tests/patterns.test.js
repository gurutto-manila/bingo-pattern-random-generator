'use strict';

const { assert, suite, test, seededRandomInt } = require('./harness.js');
const Patterns = require('../assets/js/patterns.js');

module.exports = function run() {
  suite('Custom random patterns (1–25 highlighted cells)', () => {
    test('every count from 1 to 25 highlights exactly that many unique cells', () => {
      for (let count = 1; count <= 25; count++) {
        const randomInt = seededRandomInt(1000 + count);
        const result = Patterns.randomSizedMask(count, { randomInt });
        assert.strictEqual(result.mask.length, 25, 'mask length for ' + count);
        assert.strictEqual(Patterns.countMask(result.mask), count, 'highlighted count for ' + count);
        assert.strictEqual(result.count, count);
        const indices = Patterns.maskIndices(result.mask);
        assert.strictEqual(new Set(indices).size, count, 'unique positions for ' + count);
      }
    });

    test('full pool of 25 highlights the whole board', () => {
      const result = Patterns.randomSizedMask(25, { randomInt: seededRandomInt(7) });
      assert.strictEqual(Patterns.countMask(result.mask), 25);
      assert.ok(result.mask.every(Boolean));
    });

    test('samples without replacement across many draws', () => {
      const randomInt = seededRandomInt(424242);
      for (let draw = 0; draw < 200; draw++) {
        const count = 1 + (draw % 25);
        const result = Patterns.randomSizedMask(count, { randomInt });
        assert.strictEqual(Patterns.countMask(result.mask), count);
        assert.strictEqual(new Set(Patterns.maskIndices(result.mask)).size, count);
      }
    });

    test('Web Crypto provides values inside the requested range', () => {
      for (let i = 0; i < 500; i++) {
        const value = Patterns.secureRandomInt(25);
        assert.ok(Number.isInteger(value));
        assert.ok(value >= 0 && value < 25);
      }
    });

    test('avoids immediately repeating the previous pattern', () => {
      const randomInt = seededRandomInt(99);
      const first = Patterns.randomSizedMask(12, { randomInt });
      const second = Patterns.randomSizedMask(12, {
        randomInt,
        previousKey: first.key
      });
      assert.notStrictEqual(second.key, first.key);
    });

    test('accepts a repeat only when no other combination exists', () => {
      const first = Patterns.randomSizedMask(25, { randomInt: seededRandomInt(3) });
      const second = Patterns.randomSizedMask(25, {
        randomInt: seededRandomInt(4),
        previousKey: first.key
      });
      assert.strictEqual(second.key, first.key);
    });

    test('names custom patterns by requested cell count', () => {
      assert.strictEqual(
        Patterns.randomSizedMask(12, { randomInt: seededRandomInt(1) }).name,
        'Custom Random — 12 Cells'
      );
      assert.strictEqual(
        Patterns.randomSizedMask(15, { randomInt: seededRandomInt(1) }).name,
        'Custom Random — 15 Cells'
      );
    });
  });

  suite('Free Center rules', () => {
    test('custom patterns include the centre and count it', () => {
      for (let count = 1; count <= 25; count++) {
        const result = Patterns.randomSizedMask(count, {
          freeCenter: true,
          randomInt: seededRandomInt(200 + count)
        });
        assert.strictEqual(result.mask[Patterns.FREE_INDEX], true, 'centre for ' + count);
        assert.strictEqual(Patterns.countMask(result.mask), count, 'count for ' + count);
      }
    });

    test('a 12 cell free-center pattern is the centre plus 11 unique cells', () => {
      const result = Patterns.randomSizedMask(12, {
        freeCenter: true,
        randomInt: seededRandomInt(321)
      });
      const numbered = Patterns.maskIndices(result.mask).filter(
        (index) => index !== Patterns.FREE_INDEX
      );
      assert.strictEqual(numbered.length, 11);
      assert.strictEqual(new Set(numbered).size, 11);
    });

    test('the centre may stay unselected when Free Center is off', () => {
      let sawWithoutCentre = false;
      for (let seed = 0; seed < 60 && !sawWithoutCentre; seed++) {
        const result = Patterns.randomSizedMask(12, {
          freeCenter: false,
          randomInt: seededRandomInt(seed + 1)
        });
        if (!result.mask[Patterns.FREE_INDEX]) sawWithoutCentre = true;
      }
      assert.ok(sawWithoutCentre, 'centre should be optional when Free Center is off');
    });
  });

  suite('Invalid highlighted cell counts', () => {
    test('rejects empty, fractional, negative, zero and greater-than-25 values', () => {
      const invalid = ['', '   ', '0', '-3', '2.5', '12.0001', '26', '100', 'twelve', null, undefined];
      invalid.forEach((value) => {
        const parsed = Patterns.parseCount(value);
        assert.strictEqual(parsed.ok, false, 'parseCount(' + String(value) + ')');
      });
    });

    test('rejects invalid counts instead of silently changing them', () => {
      ['0', '-2', '2.5', '26', ''].forEach((value) => {
        assert.throws(() => Patterns.randomSizedMask(value, { randomInt: seededRandomInt(1) }));
      });
    });

    test('accepts numeric strings of whole numbers 1 to 25', () => {
      assert.strictEqual(Patterns.parseCount('1').count, 1);
      assert.strictEqual(Patterns.parseCount(' 25 ').count, 25);
      assert.strictEqual(Patterns.parseCount(12).count, 12);
    });
  });

  suite('Standard pattern library', () => {
    test('every pattern has a 25 cell mask and a matching count', () => {
      assert.ok(Patterns.STANDARD_PATTERNS.length >= 24);
      Patterns.STANDARD_PATTERNS.forEach((pattern) => {
        assert.strictEqual(pattern.mask.length, 25, pattern.id);
        assert.ok(pattern.mask.every((value) => typeof value === 'boolean'));
        assert.strictEqual(pattern.count, Patterns.countMask(pattern.mask), pattern.id);
        assert.ok(pattern.count >= 1 && pattern.count <= 25, pattern.id);
        assert.ok(pattern.name.length > 0);
      });
    });

    test('predefined shapes have the expected masks and cell counts', () => {
      const expected = {
        'single-horizontal': 5,
        'single-vertical': 5,
        'diagonal-main': 5,
        'x-pattern': 9,
        'four-corners': 4,
        'plus-sign': 9,
        'small-diamond': 5,
        'large-diamond': 8,
        'outside-frame': 16,
        'inside-frame': 8,
        'letter-c': 13,
        'letter-l': 9,
        'letter-t': 9,
        'letter-e': 16,
        'letter-f': 12,
        'letter-u': 13,
        'letter-y': 7,
        'letter-o': 16,
        'letter-n': 13,
        'small-square': 9,
        'double-squares': 17,
        'three-horizontal-lines': 15,
        'double-vertical-lines': 10,
        'full-house': 25
      };

      Object.keys(expected).forEach((id) => {
        const pattern = Patterns.getStandardPattern(id);
        assert.ok(pattern, 'missing standard pattern ' + id);
        assert.strictEqual(pattern.count, expected[id], id);
      });
    });

    test('specific cells are set where the shape demands them', () => {
      const fourCorners = Patterns.getStandardPattern('four-corners');
      [0, 4, 20, 24].forEach((index) => assert.strictEqual(fourCorners.mask[index], true));
      assert.strictEqual(fourCorners.mask[12], false);

      const xPattern = Patterns.getStandardPattern('x-pattern');
      [0, 6, 12, 18, 24, 4, 8, 16, 20].forEach((index) =>
        assert.strictEqual(xPattern.mask[index], true, 'x cell ' + index)
      );

      const blackout = Patterns.getStandardPattern('full-house');
      assert.ok(blackout.mask.every(Boolean));

      const fourCornersRow = Patterns.getStandardPattern('single-horizontal');
      [10, 11, 12, 13, 14].forEach((index) => assert.strictEqual(fourCornersRow.mask[index], true));

      const vertical = Patterns.getStandardPattern('single-vertical');
      [2, 7, 12, 17, 22].forEach((index) => assert.strictEqual(vertical.mask[index], true));
    });

    test('stepping and random selection stay inside the library', () => {
      const first = Patterns.STANDARD_PATTERNS[0];
      const next = Patterns.stepStandard(first.id, 1);
      const previous = Patterns.stepStandard(first.id, -1);
      assert.strictEqual(next.id, Patterns.STANDARD_PATTERNS[1].id);
      assert.strictEqual(previous.id, Patterns.STANDARD_PATTERNS[Patterns.STANDARD_PATTERNS.length - 1].id);

      const randomPattern = Patterns.randomStandard(seededRandomInt(11));
      assert.ok(Patterns.getStandardPattern(randomPattern.id));
    });

    test('the standard library never mixes custom counts', () => {
      Patterns.STANDARD_PATTERNS.forEach((pattern) => {
        const custom = Patterns.randomSizedMask(pattern.count, { randomInt: seededRandomInt(5) });
        assert.strictEqual(Patterns.countMask(custom.mask), pattern.count);
        assert.strictEqual(Patterns.countMask(pattern.mask), pattern.count);
      });
    });
  });

  suite('Bingo letter mapping', () => {
    test('all 75 numbers map to B, I, N, G, O in groups of 15', () => {
      const groups = { B: [1, 15], I: [16, 30], N: [31, 45], G: [46, 60], O: [61, 75] };
      Object.keys(groups).forEach((letter) => {
        for (let number = groups[letter][0]; number <= groups[letter][1]; number++) {
          assert.strictEqual(Patterns.letterForNumber(number), letter, 'number ' + number);
        }
      });
      assert.strictEqual(Patterns.letterForNumber(0), null);
      assert.strictEqual(Patterns.letterForNumber(76), null);
      assert.strictEqual(Patterns.letterForNumber(12.5), null);
    });

    test('the five columns cover 1 to 75 exactly once', () => {
      const seen = new Set();
      Patterns.LETTERS.forEach((letter) => {
        const range = Patterns.columnRange(letter);
        assert.strictEqual(range.max - range.min + 1, 15);
        for (let number = range.min; number <= range.max; number++) {
          assert.ok(!seen.has(number), 'duplicate ' + number);
          seen.add(number);
        }
      });
      assert.strictEqual(seen.size, 75);
    });
  });
};
