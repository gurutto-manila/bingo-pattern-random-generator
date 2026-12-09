'use strict';

const { assert, suite, test } = require('./harness.js');
const Cards = require('../assets/js/cards.js');
const Game = require('../assets/js/game.js');
const Patterns = require('../assets/js/patterns.js');

function maskFor(indices) {
  const mask = new Array(25).fill(false);
  indices.forEach((index) => {
    mask[index] = true;
  });
  return mask;
}

module.exports = function run() {
  suite('Card generation', () => {
    test('a card has 25 numbers in the right B I N G O ranges', () => {
      const card = Cards.buildCard('room-1:player-1', 'Card 1', true);
      assert.strictEqual(card.numbers.length, 25);
      card.numbers.forEach((value, index) => {
        const column = index % 5;
        const range = Cards.COLUMN_RANGES[column];
        if (index === 12 && card.freeCenter) {
          assert.strictEqual(value, 0, 'free centre is 0');
          return;
        }
        assert.ok(value >= range[0] && value <= range[1], 'column range for index ' + index);
      });
    });

    test('each column has five different numbers', () => {
      const card = Cards.buildCard('column-check', 'Card 1', false);
      for (let column = 0; column < 5; column++) {
        const values = [];
        for (let row = 0; row < 5; row++) values.push(card.numbers[row * 5 + column]);
        assert.strictEqual(new Set(values).size, 5);
      }
    });

    test('the same seed gives the same card', () => {
      const a = Cards.buildCard('same-seed', 'Card 1', true);
      const b = Cards.buildCard('same-seed', 'Card 1', true);
      assert.deepStrictEqual(a.numbers, b.numbers);
    });

    test('different seeds give different cards', () => {
      const a = Cards.buildCard('seed-one', 'Card 1', true);
      const b = Cards.buildCard('seed-two', 'Card 1', true);
      assert.notDeepStrictEqual(a.numbers, b.numbers);
    });

    test('cardsFor deals 1 to 5 cards and never more', () => {
      assert.strictEqual(Cards.cardsFor('p', 1, false).length, 1);
      assert.strictEqual(Cards.cardsFor('p', 5, false).length, 5);
      assert.strictEqual(Cards.cardsFor('p', 9, false).length, 5);
      assert.strictEqual(Cards.cardsFor('p', 0, false).length, 1);
    });

    test('cards from one player differ from each other', () => {
      const cards = Cards.cardsFor('player-x:1', 3, true);
      assert.notDeepStrictEqual(cards[0].numbers, cards[1].numbers);
      assert.notDeepStrictEqual(cards[1].numbers, cards[2].numbers);
    });
  });

  suite('Card checking', () => {
    test('a card is complete only when every pattern cell is called', () => {
      const card = { numbers: [1, 16, 31, 46, 61, 2, 17, 32, 47, 62, 3, 18, 0, 48, 63, 4, 19, 34, 49, 64, 5, 20, 35, 50, 65], freeCenter: true };
      const mask = maskFor([0, 6, 12]);
      let status = Cards.cardStatus(card, [1], mask, true);
      assert.strictEqual(status.required, 2);
      assert.strictEqual(status.matched, 1);
      assert.strictEqual(status.complete, false);
      assert.deepStrictEqual(status.missing, [6]);

      status = Cards.cardStatus(card, [1, 17], mask, true);
      assert.strictEqual(status.matched, 2);
      assert.strictEqual(status.complete, true);
      assert.strictEqual(status.freeUsed, true);
    });

    test('the free centre counts only when the game uses it', () => {
      const card = { numbers: [1, 16, 31, 46, 61, 2, 17, 32, 47, 62, 3, 18, 0, 48, 63, 4, 19, 34, 49, 64, 5, 20, 35, 50, 65], freeCenter: false };
      const mask = maskFor([12]);
      assert.strictEqual(Cards.cardStatus(card, [], mask, false).required, 1);
      assert.strictEqual(Cards.cardStatus(card, [], mask, false).complete, false);
      assert.strictEqual(Cards.cardStatus(card, [], mask, true).complete, true);
    });

    test('winningCard returns the first complete accepted card', () => {
      const cards = Cards.cardsFor('winner-check', 2, true);
      const mask = maskFor([0, 1]);
      const needed = [cards[0].numbers[0], cards[0].numbers[1]];
      const players = [
        { id: 'a', name: 'Ana', status: 'pending', cards: cards },
        { id: 'b', name: 'Ben', status: 'accepted', cards: Cards.cardsFor('ben', 1, true) }
      ];
      assert.strictEqual(Cards.winningCard(players, needed, mask, true), null);
      players[1].cards = [{ ...players[1].cards[0], numbers: cards[0].numbers.slice() }];
      const winner = Cards.winningCard(players, needed, mask, true);
      assert.ok(winner);
      assert.strictEqual(winner.playerName, 'Ben');
      assert.strictEqual(winner.card.label, 'Card 1');
    });
  });

  suite('Card mode in the game state', () => {
    test('card mode starts off with one card per player', () => {
      const state = Game.createState();
      assert.strictEqual(state.cardMode.enabled, false);
      assert.strictEqual(state.cardMode.cardsPerPlayer, 1);
      assert.strictEqual(state.cardMode.autoDeclare, true);
      assert.deepStrictEqual(state.players, []);
    });

    test('card mode clamps the cards per player to 1-5', () => {
      const state = Game.createState();
      Game.setCardMode(state, { enabled: true, cardsPerPlayer: 12 });
      assert.strictEqual(state.cardMode.enabled, true);
      assert.strictEqual(state.cardMode.cardsPerPlayer, 5);
      Game.setCardMode(state, { cardsPerPlayer: 0 });
      assert.strictEqual(state.cardMode.cardsPerPlayer, 1);
    });

    test('a join request waits until the host accepts it', () => {
      const state = Game.createState();
      const request = Game.addJoinRequest(state, { id: 'player-1', name: '  Ana   Cruz ' });
      assert.strictEqual(request.ok, true);
      assert.strictEqual(request.player.name, 'Ana Cruz');
      assert.strictEqual(request.player.status, 'pending');
      assert.deepStrictEqual(request.player.cards, []);

      Game.acceptPlayer(state, 'player-1');
      assert.strictEqual(state.players[0].status, 'accepted');
      assert.strictEqual(state.players[0].cards.length, 1);
      assert.ok(Cards.isValidCard(state.players[0].cards[0]));
    });

    test('a repeated join request does not add a second player', () => {
      const state = Game.createState();
      Game.addJoinRequest(state, { id: 'p1', name: 'Ana' });
      Game.addJoinRequest(state, { id: 'p1', name: 'Ana Cruz' });
      assert.strictEqual(state.players.length, 1);
      assert.strictEqual(state.players[0].name, 'Ana Cruz');
    });

    test('the host gives the configured number of cards', () => {
      const state = Game.createState();
      Game.setCardMode(state, { enabled: true, cardsPerPlayer: 3 });
      Game.addJoinRequest(state, { id: 'p1', name: 'Ana' });
      Game.acceptPlayer(state, 'p1');
      assert.strictEqual(state.players[0].cards.length, 3);
    });

    test('a new game deals fresh cards', () => {
      const state = Game.createState();
      Game.addJoinRequest(state, { id: 'p1', name: 'Ana' });
      Game.acceptPlayer(state, 'p1');
      const first = state.players[0].cards[0].numbers.slice();
      Game.newGame(state);
      assert.strictEqual(state.players[0].status, 'accepted');
      assert.notDeepStrictEqual(state.players[0].cards[0].numbers, first);
    });

    test('winningPlayerCard needs a locked pattern', () => {
      const state = Game.createState();
      state.pattern = {
        source: 'customManual',
        id: null,
        name: 'Row 1',
        mask: maskFor([0, 1, 2, 3, 4]),
        count: 5
      };
      Game.addJoinRequest(state, { id: 'p1', name: 'Ana' });
      Game.acceptPlayer(state, 'p1');
      const card = state.players[0].cards[0];
      state.called = [card.numbers[0], card.numbers[1], card.numbers[2], card.numbers[3], card.numbers[4]];
      assert.strictEqual(Game.winningPlayerCard(state), null);
      Game.startGame(state);
      const winner = Game.winningPlayerCard(state);
      assert.ok(winner);
      assert.strictEqual(winner.playerName, 'Ana');
    });

    test('a rejected player is not added again by a repeated request', () => {
      const state = Game.createState();
      Game.addJoinRequest(state, { id: 'p1', name: 'Ana' });
      Game.addJoinRequest(state, { id: 'p2', name: 'Ben' });
      Game.acceptPlayer(state, 'p2');
      Game.rejectPlayer(state, 'p1');

      const rejected = state.players.filter((player) => player.id === 'p1')[0];
      assert.strictEqual(rejected.status, 'rejected');
      assert.strictEqual(Game.rejectPlayer(state, 'p2').ok, false, 'accepted players are not rejected');
      assert.strictEqual(Game.addJoinRequest(state, { id: 'p1', name: 'Ana' }).reason, 'rejected');
      assert.strictEqual(state.players.length, 2);

      Game.resetPlayers(state);
      assert.strictEqual(state.players.length, 0);
    });

    test('the public room state hides every player card and id', () => {
      const state = Game.createState();
      Game.setCardMode(state, { enabled: true, cardsPerPlayer: 2 });
      Game.addJoinRequest(state, { id: 'secret-id-1', name: 'Ana' });
      Game.acceptPlayer(state, 'secret-id-1');

      const publicState = Game.publicState(state);
      assert.deepStrictEqual(publicState.players, []);
      assert.strictEqual(publicState.playerCount, 1);
      assert.strictEqual(publicState.acceptedCount, 1);
      const text = JSON.stringify(publicState);
      assert.ok(!text.includes('secret-id-1'), 'player id leaked');
      assert.ok(!text.includes('card-'), 'card data leaked');

      const local = Game.summary(state);
      assert.strictEqual(local.players[0].cards.length, 2);
    });

    test('the published summary carries players, cards and the winner card', () => {
      const state = Game.createState();
      Game.addJoinRequest(state, { id: 'p1', name: 'Ana' });
      Game.acceptPlayer(state, 'p1');
      state.winnerCard = 'Card 1';
      const summary = Game.summary(state);
      assert.strictEqual(summary.players.length, 1);
      assert.strictEqual(summary.players[0].cards.length, 1);
      assert.strictEqual(summary.winnerCard, 'Card 1');
      assert.strictEqual(summary.cardMode.cardsPerPlayer, 1);
    });
  });

  suite('Player card progress', () => {
    test('progress counts matched pattern cells', () => {
      const state = Game.createState();
      state.pattern = {
        source: 'customManual',
        id: null,
        name: 'Two cells',
        mask: maskFor([0, 1]),
        count: 2
      };
      Game.addJoinRequest(state, { id: 'p1', name: 'Ana' });
      Game.acceptPlayer(state, 'p1');
      const card = state.players[0].cards[0];
      state.called = [card.numbers[0]];
      const progress = Game.playerProgress(state, state.players[0]);
      assert.strictEqual(progress[0].status.matched, 1);
      assert.strictEqual(progress[0].status.required, 2);
      assert.strictEqual(progress[0].status.complete, false);
    });

    test('manual cards validate the column of every cell', () => {
      const numbers = [];
      for (let row = 0; row < 5; row++) {
        for (let column = 0; column < 5; column++) numbers.push(column * 15 + row + 1);
      }
      const parsed = Cards.parseManualCard(numbers.map(String), { label: 'Card 1' });
      assert.strictEqual(parsed.ok, true);
      assert.strictEqual(parsed.card.label, 'Card 1');
      assert.strictEqual(parsed.card.numbers.length, 25);
      assert.strictEqual(parsed.card.numbers[0], 1);
      assert.strictEqual(parsed.card.numbers[24], 65);

      const wrongColumn = numbers.slice();
      wrongColumn[0] = 20;
      const bad = Cards.parseManualCard(wrongColumn, {});
      assert.strictEqual(bad.ok, false);
      assert.ok(bad.errors[0].indexOf('B column') !== -1);
    });

    test('manual cards reject duplicates and empty cells', () => {
      const numbers = [];
      for (let row = 0; row < 5; row++) {
        for (let column = 0; column < 5; column++) numbers.push(column * 15 + row + 1);
      }

      const duplicate = numbers.slice();
      duplicate[5] = duplicate[0];
      const dup = Cards.parseManualCard(duplicate, {});
      assert.strictEqual(dup.ok, false);
      assert.ok(dup.errors.join(' ').indexOf('more than once') !== -1);

      const empty = numbers.slice();
      empty[6] = '';
      assert.strictEqual(Cards.parseManualCard(empty, {}).ok, false);

      const free = numbers.slice();
      free[12] = '';
      assert.strictEqual(Cards.parseManualCard(free, {}).ok, false);
      const freeOk = Cards.parseManualCard(free, { freeCenter: true });
      assert.strictEqual(freeOk.ok, true);
      assert.strictEqual(freeOk.card.numbers[12], 0);

      // The player screen sends the stored card back with 0 in a free centre.
      const freeZero = numbers.slice();
      freeZero[12] = 0;
      const freeZeroOk = Cards.parseManualCard(freeZero, { freeCenter: true });
      assert.strictEqual(freeZeroOk.ok, true);
      assert.strictEqual(freeZeroOk.card.numbers[12], 0);
      assert.strictEqual(Cards.parseManualCard(freeZero, {}).ok, false, 'no free centre means no empty cell');
    });

    test('manual card mode waits for the player and stores their cards', () => {
      const state = Game.createState();
      assert.strictEqual(Game.defaultCardMode().source, 'auto');
      Game.setCardMode(state, { enabled: true, cardsPerPlayer: 2, source: 'manual' });
      assert.strictEqual(state.cardMode.source, 'manual');

      Game.addJoinRequest(state, { id: 'p1', name: 'Ana' });
      Game.acceptPlayer(state, 'p1');
      assert.strictEqual(state.players[0].cards.length, 0, 'no generated card in manual mode');

      const numbers = [];
      for (let row = 0; row < 5; row++) {
        for (let column = 0; column < 5; column++) numbers.push(column * 15 + row + 1);
      }
      const parsed = Game.parsePlayerCards([{ numbers: numbers }], { cardMode: state.cardMode });
      assert.strictEqual(parsed.ok, true);
      Game.setPlayerCards(state, 'p1', parsed.cards);
      assert.strictEqual(state.players[0].cards.length, 1);
      assert.strictEqual(state.players[0].cards[0].label, 'Card 1');
      assert.ok(Game.playerProgress(state, state.players[0])[0].status.required > 0);

      Game.setCardMode(state, { cardsPerPlayer: 1 });
      assert.strictEqual(state.players[0].cards.length, 1, 'kept across a game');

      Game.setCardMode(state, { source: 'auto' });
      assert.strictEqual(state.players[0].cards.length, 1, 'automatic mode deals again');
      assert.strictEqual(state.players[0].cards[0].freeCenter, false);
    });

    test('patterns ignore cells outside the mask', () => {
      const card = Cards.buildCard('mask-check', 'Card 1', false);
      const status = Cards.cardStatus(card, [card.numbers[0]], maskFor([0]), false);
      assert.strictEqual(status.required, 1);
      assert.strictEqual(status.complete, true);
      assert.ok(Patterns.SIZE === 25);
    });
  });
};
