/*!
 * BINGO LIVE — card mode engine.
 * Builds 75-ball cards from a seed, tracks how far each card is from the
 * winning pattern and finds the first winning card. No dependencies beyond
 * patterns.js; runs in the browser and in Node tests.
 */
(function (global) {
  'use strict';

  var Patterns =
    typeof module === 'object' && module.exports
      ? require('./patterns.js')
      : global.BingoLive.Patterns;

  var SIZE = Patterns.SIZE;
  var FREE_INDEX = Patterns.FREE_INDEX;
  var MAX_CARDS = 5;
  var MAX_CARD_LABEL = 12;
  var COLUMN_RANGES = [
    [1, 15],
    [16, 30],
    [31, 45],
    [46, 60],
    [61, 75]
  ];

  /* ------------------------------------------------------------- helpers */

  function hashSeed(text) {
    var source = String(text === undefined || text === null ? '' : text);
    var hash = 2166136261 >>> 0;
    for (var i = 0; i < source.length; i++) {
      hash ^= source.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash >>> 0;
  }

  function mulberry32(seed) {
    var value = seed >>> 0;
    return function next(limit) {
      value = (value + 0x6d2b79f5) >>> 0;
      var t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      var result = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      if (typeof limit === 'number' && limit > 0) return Math.floor(result * limit);
      return result;
    };
  }

  function shuffle(list, random) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = random(i + 1);
      var swap = list[i];
      list[i] = list[j];
      list[j] = swap;
    }
    return list;
  }

  function isValidCard(card) {
    return !!(
      card &&
      Array.isArray(card.numbers) &&
      card.numbers.length === SIZE &&
      card.numbers.every(function (value) {
        return Number.isInteger(value) && (value === 0 || (value >= 1 && value <= 75));
      })
    );
  }

  /* --------------------------------------------------------------- build */

  function buildCard(seedText, label, freeCenter) {
    var random = mulberry32(hashSeed(seedText));
    var numbers = new Array(SIZE).fill(0);

    for (var column = 0; column < 5; column++) {
      var pool = [];
      for (var n = COLUMN_RANGES[column][0]; n <= COLUMN_RANGES[column][1]; n++) pool.push(n);
      shuffle(pool, random);
      for (var row = 0; row < 5; row++) numbers[row * 5 + column] = pool[row];
    }

    if (freeCenter) numbers[FREE_INDEX] = 0;

    return {
      id: 'card-' + hashSeed(String(seedText)).toString(36),
      label: String(label || 'Card').slice(0, MAX_CARD_LABEL),
      numbers: numbers,
      freeCenter: !!freeCenter
    };
  }

  function cardsFor(seedText, count, freeCenter) {
    var total = Math.max(1, Math.min(MAX_CARDS, Math.floor(Number(count) || 1)));
    var cards = [];
    for (var i = 0; i < total; i++) {
      cards.push(buildCard(String(seedText) + ':card-' + i, 'Card ' + (i + 1), freeCenter));
    }
    return cards;
  }

  /* ------------------------------------------------------------ checking */

  function cardStatus(card, called, mask, freeCenter) {
    var calledSet = Object.create(null);
    (called || []).forEach(function (number) {
      calledSet[number] = true;
    });

    var required = 0;
    var matched = 0;
    var missing = [];
    var freeUsed = false;

    for (var index = 0; index < SIZE; index++) {
      if (!mask || !mask[index]) continue;
      if (index === FREE_INDEX && freeCenter) {
        freeUsed = true;
        continue;
      }
      required += 1;
      var value = card && card.numbers ? card.numbers[index] : 0;
      if (value && calledSet[value]) {
        matched += 1;
      } else {
        missing.push(index);
      }
    }

    return {
      required: required,
      matched: matched,
      missing: missing,
      freeUsed: freeUsed,
      complete: matched === required && (required > 0 || freeUsed)
    };
  }

  function playerCardsProgress(player, called, mask, freeCenter) {
    return (player && player.cards ? player.cards : []).map(function (card) {
      return {
        card: card,
        status: cardStatus(card, called, mask, freeCenter)
      };
    });
  }

  function winningCard(players, called, mask, freeCenter) {
    var list = Array.isArray(players) ? players : [];
    for (var p = 0; p < list.length; p++) {
      var player = list[p];
      if (!player || player.status !== 'accepted' || !Array.isArray(player.cards)) continue;
      for (var c = 0; c < player.cards.length; c++) {
        var status = cardStatus(player.cards[c], called, mask, freeCenter);
        if (status.complete) {
          return {
            playerId: player.id,
            playerName: player.name,
            card: player.cards[c],
            status: status
          };
        }
      }
    }
    return null;
  }

  function normaliseName(value) {
    var name = value === null || value === undefined ? '' : String(value);
    name = name.replace(/\s+/g, ' ').trim().slice(0, 40);
    return name;
  }

  var api = {
    MAX_CARDS: MAX_CARDS,
    COLUMN_RANGES: COLUMN_RANGES,
    hashSeed: hashSeed,
    mulberry32: mulberry32,
    buildCard: buildCard,
    cardsFor: cardsFor,
    cardStatus: cardStatus,
    playerCardsProgress: playerCardsProgress,
    winningCard: winningCard,
    isValidCard: isValidCard,
    normaliseName: normaliseName
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (global) {
    global.BingoLive = global.BingoLive || {};
    global.BingoLive.Cards = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
