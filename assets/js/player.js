/*!
 * BINGO LIVE — player screen (?player=<room>).
 * Read-only cards for one player. The host approves the player and the host
 * declares the winner, so a player can never validate their own card.
 */
(function () {
  'use strict';

  var Live = window.BingoLive || {};
  var Cards = Live.Cards;
  var Game = Live.Game;
  var Sync = Live.Sync;

  var els = {};
  var room = '';
  var profile = null;
  var state = null;
  var own = null;
  var status = 'idle';
  var lastAnnounced = false;
  var editingCards = false;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    if (!Sync || !Cards || !Sync.isPlayerSearch(window.location.search)) return;

    room = String(Sync.playerRoomCode(window.location.search) || '')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '');

    document.body.classList.add('is-player');
    var app = document.getElementById('playerApp');
    if (app) app.hidden = false;

    cache();
    buildPattern();
    buildBoard();
    els.playerRoomLabel.textContent = room || '—';
    setStatus('connecting', 'Connecting');

    var name = readName();
    if (!name) {
      showJoin();
      return;
    }
    start(name);
  }

  function cache() {
    [
      'playerJoin',
      'playerWait',
      'playerWaitText',
      'playerCards',
      'playerRoomLabel',
      'playerName',
      'btnPlayerJoin',
      'playerStatusPill',
      'playerStatusText',
      'playerLive',
      'playerBall',
      'playerBallLetter',
      'playerBallNumber',
      'playerCalled',
      'playerRemaining',
      'playerPattern',
      'playerPatternName',
      'playerBoardPanel',
      'playerBoard',
      'playerBoardCount',
      'playerManual',
      'playerManualCards',
      'playerManualHint',
      'playerManualMessage',
      'btnSaveManualCards'
    ].forEach(function (id) {
      els[id] = document.getElementById(id);
    });
    els.btnSaveManualCards.addEventListener('click', onSaveManualCards);
    els.btnPlayerJoin.addEventListener('click', onJoinClick);
    els.playerName.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') onJoinClick();
    });
  }

  function buildPattern() {
    els.playerPattern.textContent = '';
    for (var index = 0; index < 25; index++) {
      var cell = document.createElement('span');
      cell.className = 'cell';
      cell.dataset.index = String(index);
      els.playerPattern.appendChild(cell);
    }
  }

  function buildBoard() {
    els.playerBoard.textContent = '';
    var letters = ['B', 'I', 'N', 'G', 'O'];
    letters.forEach(function (letter, letterIndex) {
      var row = document.createElement('div');
      row.className = 'player-board__row';

      var label = document.createElement('span');
      label.className = 'player-board__letter';
      label.textContent = letter;
      row.appendChild(label);

      var start = letterIndex * 15 + 1;
      for (var number = start; number < start + 15; number++) {
        var cell = document.createElement('span');
        cell.className = 'player-board__num';
        cell.dataset.number = String(number);
        cell.textContent = String(number);
        row.appendChild(cell);
      }
      els.playerBoard.appendChild(row);
    });
  }

  function manualCardCount() {
    var count = Math.floor(Number(own && own.cardsPerPlayer));
    if (!Number.isFinite(count) || count < 1) count = 1;
    return Math.min(Cards.MAX_CARDS, count);
  }

  function buildManualCards(force) {
    var count = manualCardCount();
    if (!force && els.playerManualCards.dataset.count === String(count)) return;
    els.playerManualCards.dataset.count = String(count);
    els.playerManualCards.textContent = '';
    els.playerManualMessage.textContent = '';

    els.playerManualHint.textContent =
      count === 1
        ? 'Type the 25 numbers of your card, then send them to the host.'
        : 'Type the 25 numbers of each of your ' + count + ' cards, then send them to the host.';

    for (var card = 0; card < count; card++) {
      var box = document.createElement('div');
      box.className = 'manual-card';

      var head = document.createElement('div');
      head.className = 'manual-card__head';
      head.textContent = 'Card ' + (card + 1);
      box.appendChild(head);

      var grid = document.createElement('div');
      grid.className = 'manual-grid';

      for (var index = 0; index < 25; index++) {
        var input = document.createElement('input');
        input.type = 'text';
        input.inputMode = 'numeric';
        input.autocomplete = 'off';
        input.maxLength = 2;
        input.dataset.card = String(card);
        input.dataset.index = String(index);
        input.setAttribute(
          'aria-label',
          'Card ' + (card + 1) + ' row ' + (Math.floor(index / 5) + 1) + ' column ' + (index % 5 + 1)
        );

        if (index === 12 && state && state.freeCenter) {
          input.placeholder = 'FREE';
          input.disabled = true;
          input.classList.add('is-free');
        } else {
          var existing =
            own && Array.isArray(own.cards) && own.cards[card] && Array.isArray(own.cards[card].numbers)
              ? own.cards[card].numbers[index]
              : 0;
          if (existing) input.value = String(existing);
        }

        grid.appendChild(input);
      }

      box.appendChild(grid);
      els.playerManualCards.appendChild(box);
    }
  }

  function onSaveManualCards() {
    var count = manualCardCount();
    var cards = [];
    var errors = [];
    var inputs = els.playerManualCards.querySelectorAll('input');

    Array.prototype.forEach.call(inputs, function (input) {
      input.classList.remove('is-invalid');
    });

    for (var card = 0; card < count; card++) {
      var values = [];
      for (var index = 0; index < 25; index++) {
        var input = els.playerManualCards.querySelector(
          'input[data-card="' + card + '"][data-index="' + index + '"]'
        );
        values.push(input ? input.value : '');
      }

      var parsed = Cards.parseManualCard(values, {
        freeCenter: !!(state && state.freeCenter),
        label: 'Card ' + (card + 1)
      });

      if (!parsed.ok) {
        errors = errors.concat(parsed.errors);
        for (var i = 0; i < 25; i++) {
          var cell = els.playerManualCards.querySelector(
            'input[data-card="' + card + '"][data-index="' + i + '"]'
          );
          if (!cell) continue;
          var range = Cards.COLUMN_RANGES[i % 5];
          var value = Number(cell.value);
          if (
            cell.value === '' ||
            !Number.isInteger(value) ||
            value < range[0] ||
            value > range[1]
          ) {
            cell.classList.add('is-invalid');
          }
        }
        continue;
      }
      cards.push({ label: parsed.card.label, numbers: parsed.card.numbers });
    }

    if (errors.length) {
      els.playerManualMessage.textContent = errors[0];
      return;
    }

    var sent = Sync.playerPublishCard(cards);
    editingCards = false;
    els.playerManualMessage.textContent = sent
      ? 'Sent to the host. Your cards appear here when the host accepts them.'
      : 'The numbers could not be sent. Check the connection and try again.';
  }

  function readName() {
    try {
      return Cards.normaliseName(window.localStorage.getItem('bingo-live:player-name'));
    } catch (error) {
      return '';
    }
  }

  function saveName(name) {
    try {
      window.localStorage.setItem('bingo-live:player-name', name);
    } catch (error) {
      /* The name is kept in memory for this visit. */
    }
  }

  function playerId() {
    var key = 'bingo-live:player-id:' + room;
    try {
      var saved = window.sessionStorage.getItem(key);
      if (saved) return saved;
      var bytes = new Uint8Array(8);
      window.crypto.getRandomValues(bytes);
      var id = Array.prototype.map
        .call(bytes, function (value) {
          return value.toString(16).padStart(2, '0');
        })
        .join('');
      window.sessionStorage.setItem(key, id);
      return id;
    } catch (error) {
      return 'player-' + Math.random().toString(36).slice(2, 10);
    }
  }

  function showJoin() {
    els.playerJoin.hidden = false;
    els.playerWait.hidden = true;
    els.playerCards.textContent = '';
    els.playerName.focus();
  }

  function onJoinClick() {
    var name = Cards.normaliseName(els.playerName.value || readName());
    if (!name) {
      els.playerName.focus();
      return;
    }
    saveName(name);
    start(name);
  }

  function start(name) {
    profile = { id: playerId(), name: Cards.normaliseName(name) };
    els.playerJoin.hidden = true;
    els.playerWait.hidden = false;
    els.playerWaitText.textContent =
      'You joined as ' + profile.name + '. The host must accept you before your cards appear.';
    setStatus('connecting', 'Connecting');
    Sync.playerStart(room, profile, onState, onOwn, onStatus);
  }

  function onState(next) {
    if (!next) return;
    state = next;
    render();
  }

  function onOwn(message) {
    if (!message || message.type !== 'player') return;
    own = message;
    render();
  }

  function onStatus(next) {
    status = next;
    if (next === 'connected' || next === 'subscribed') setStatus('connected', 'Live');
    else if (next === 'connecting') setStatus('connecting', 'Connecting');
    else if (next === 'reconnecting') setStatus('reconnecting', 'Reconnecting');
    else if (next === 'disconnected') setStatus('disconnected', 'Disconnected');
    else if (next === 'error') setStatus('error', 'Connection failed');
  }

  function setStatus(key, label) {
    els.playerStatusPill.dataset.status = key;
    els.playerStatusText.textContent = label;
  }

  function render() {
    if (!state || !profile) return;

    var accepted = !!own && own.status === 'accepted';
    var manual = !!own && own.cardSource === 'manual';
    var hasCards = accepted && Array.isArray(own.cards) && own.cards.length > 0;

    if (!accepted) {
      editingCards = false;
      els.playerWait.hidden = false;
      els.playerLive.hidden = true;
      els.playerBoardPanel.hidden = true;
      els.playerManual.hidden = true;
      els.playerCards.textContent = '';
      if (own && own.status === 'rejected') {
        els.playerWaitText.textContent = 'The host did not accept your request this time.';
      } else {
        els.playerWaitText.textContent =
          'Waiting for the host to accept you. Keep this page open.';
      }
      return;
    }

    els.playerWait.hidden = true;
    els.playerLive.hidden = false;
    els.playerBoardPanel.hidden = false;
    renderLive();

    var showForm = manual && (!hasCards || editingCards);
    els.playerManual.hidden = !showForm;
    if (showForm) buildManualCards(false);

    if (hasCards) {
      renderCards({ name: own.name || profile.name, cards: own.cards });
      announceIfWinner();
      return;
    }

    els.playerCards.textContent = '';
    var note = document.createElement('p');
    note.className = 'player-app__bar';
    note.textContent = manual
      ? 'Your card numbers are not with the host yet.'
      : 'Your cards are being dealt. Keep this page open.';
    els.playerCards.appendChild(note);
  }

  function renderLive() {
    var called = state.called || [];
    var latest = called.length ? called[called.length - 1] : null;
    var letter = latest ? Game.letterOf(latest) : '–';

    els.playerBallLetter.textContent = letter;
    els.playerBallNumber.textContent = latest ? String(latest) : '–';
    els.playerBall.setAttribute(
      'aria-label',
      latest ? 'Latest call: ' + letter + ' ' + latest : 'No ball called yet'
    );
    els.playerBall.classList.toggle('is-live', !!latest);

    els.playerCalled.textContent = String(called.length);
    els.playerRemaining.textContent = String(75 - called.length);
    els.playerBoardCount.textContent = called.length + ' / 75';

    var mask = state.pattern && state.pattern.mask ? state.pattern.mask : [];
    Array.prototype.forEach.call(els.playerPattern.children, function (cell) {
      var index = Number(cell.dataset.index);
      cell.classList.toggle('is-on', !!mask[index]);
      cell.classList.toggle('is-free', state.freeCenter && index === 12 && !!mask[index]);
    });
    els.playerPatternName.textContent = state.pattern ? state.pattern.name : '—';

    var calledSet = Object.create(null);
    called.forEach(function (number) {
      calledSet[number] = true;
    });
    Array.prototype.forEach.call(els.playerBoard.querySelectorAll('.player-board__num'), function (cell) {
      var number = Number(cell.dataset.number);
      cell.classList.toggle('is-called', !!calledSet[number]);
      cell.classList.toggle('is-latest', number === latest);
    });
  }

  function renderCards(player) {
    els.playerCards.textContent = '';

    var bar = document.createElement('div');
    bar.className = 'player-app__bar';

    var barText = document.createElement('span');
    barText.textContent = 'Game ' + state.gameNumber + ' | Your cards';
    bar.appendChild(barText);

    if (own.cardSource === 'manual') {
      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'btn btn--sm';
      edit.textContent = 'Edit my card numbers';
      edit.addEventListener('click', function () {
        editingCards = true;
        buildManualCards(true);
        render();
        if (els.playerManual) els.playerManual.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
      bar.appendChild(edit);
    }

    els.playerCards.appendChild(bar);

    if (state.winnerAnnounced) {
      var winner = document.createElement('p');
      winner.className = 'player-app__winner';
      winner.textContent =
        'BINGO! ' +
        (state.winnerName || 'A player') +
        (state.winnerCard ? ' \u00b7 ' + state.winnerCard : '');
      els.playerCards.appendChild(winner);
    }

    Game.playerProgress(state, player).forEach(function (entry) {
      var card = document.createElement('article');
      card.className = 'pcard';

      var head = document.createElement('header');
      head.className = 'pcard__head';

      var name = document.createElement('strong');
      name.className = 'pcard__name';
      name.textContent = player.name;

      var label = document.createElement('span');
      label.className = 'pcard__label';
      label.textContent = entry.card.label;

      var score = document.createElement('span');
      score.className = 'pcard__score';
      score.textContent = entry.status.matched + '/' + entry.status.required;

      head.appendChild(name);
      head.appendChild(label);
      head.appendChild(score);
      card.appendChild(head);

      var grid = document.createElement('div');
      grid.className = 'pcard__grid';
      var calledSet = Object.create(null);
      state.called.forEach(function (number) {
        calledSet[number] = true;
      });

      entry.card.numbers.forEach(function (number, index) {
        var cell = document.createElement('span');
        cell.className = 'pcard__cell';
        if (!number) {
          cell.classList.add('is-free');
          cell.textContent = 'FREE';
        } else {
          cell.textContent = String(number);
          if (calledSet[number]) cell.classList.add('is-called');
          else if (!state.locked || !state.pattern.mask[index]) cell.classList.add('is-idle');
        }
        grid.appendChild(cell);
      });

      card.appendChild(grid);

      if (entry.status.complete) {
        var bingo = document.createElement('p');
        bingo.className = 'pcard__bingo';
        bingo.textContent = 'BINGO! Waiting for the host.';
        card.appendChild(bingo);
      }

      els.playerCards.appendChild(card);
    });
  }

  function announceIfWinner() {
    var announced = !!state.winnerAnnounced;
    if (announced && !lastAnnounced) {
      document.body.classList.add('has-player-winner');
    } else if (!announced && lastAnnounced) {
      document.body.classList.remove('has-player-winner');
    }
    lastAnnounced = announced;
  }
})();
