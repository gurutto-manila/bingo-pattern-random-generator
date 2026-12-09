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
      'playerStatusText'
    ].forEach(function (id) {
      els[id] = document.getElementById(id);
    });
    els.btnPlayerJoin.addEventListener('click', onJoinClick);
    els.playerName.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') onJoinClick();
    });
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

    var accepted =
      own && own.status === 'accepted' && Array.isArray(own.cards) && own.cards.length > 0;

    if (!accepted) {
      els.playerWait.hidden = false;
      els.playerCards.textContent = '';
      if (own && own.status === 'accepted') {
        els.playerWaitText.textContent = 'Your cards are being dealt. Keep this page open.';
      } else if (own && own.status === 'rejected') {
        els.playerWaitText.textContent = 'The host did not accept your request this time.';
      } else {
        els.playerWaitText.textContent =
          'Waiting for the host to accept you. Keep this page open.';
      }
      return;
    }

    els.playerWait.hidden = true;
    renderCards({ name: own.name || profile.name, cards: own.cards });
    announceIfWinner();
  }

  function renderCards(player) {
    els.playerCards.textContent = '';

    var bar = document.createElement('div');
    bar.className = 'player-app__bar';
    bar.textContent =
      'Game ' + state.gameNumber + ' | ' + (state.pattern ? state.pattern.name : '') + ' | ' +
      state.called.length + ' of 75 called';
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
