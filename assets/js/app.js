/*!
 * BINGO LIVE — dashboard controller.
 * Browser-only: needs assets/js/patterns.js, game.js and storage.js loaded first.
 */
(function () {
  'use strict';

  var Live = window.BingoLive || {};
  var Patterns = Live.Patterns;
  var Cards = Live.Cards;
  var Game = Live.Game;
  var Storage = Live.Storage;

  var LETTERS = Patterns.LETTERS;
  var FREE_INDEX = Patterns.FREE_INDEX;

  var els = {};
  var state = null;
  var drawLock = Game.createDrawLock();
  var drawingTimer = null;
  var toastTimer = null;
  var audioContext = null;
  var confirmResolve = null;
  var capturingAction = null;
  var lastFocused = null;
  var countDirty = false;
  var SPECTATOR = false;
  var SPECTATOR_ROOM = '';
  var joinRole = 'spectator';
  var photoMarks = new Array(25).fill(false);
  var HOST_SHARING = false;
  var lastAnnouncedState = false;
  var spectatorStatus = 'idle';

  var KEY_LABELS = {
    space: 'Space',
    enter: 'Enter',
    escape: 'Esc',
    tab: 'Tab',
    backspace: 'Backspace',
    delete: 'Del',
    arrowup: '↑',
    arrowdown: '↓',
    arrowleft: '←',
    arrowright: '→'
  };

  /* ------------------------------------------------------------- bootstrap */

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    if (window.BingoLive.Sync && window.BingoLive.Sync.isPlayerSearch(window.location.search)) {
      document.body.classList.add('is-player');
      var playerApp = document.getElementById('playerApp');
      if (playerApp) playerApp.hidden = false;
      return;
    }

    cacheElements();
    buildPatternGrid();
    buildBoard();
    buildGallery();
    buildCardEntry();

    SPECTATOR = !!(window.BingoLive && window.BingoLive.Sync && window.BingoLive.Sync.isSpectatorSearch(window.location.search));
    if (SPECTATOR) {
      SPECTATOR_ROOM = window.BingoLive.Sync.spectatorRoomCode(window.location.search);
      state = Game.createState();
      document.body.classList.add('is-spectator');
      if (els.spectatorBadge) els.spectatorBadge.hidden = false;
      try { applyPresentation(true); } catch (error) { /* ignore */ }
    } else {
      var loaded = Storage.load(window.localStorage);
      state = loaded.state;
      var fresh = false;
      if (!state) {
        state = Game.createState();
        fresh = true;
      }
      if (loaded.warning) showBanner(loaded.warning);
      if (fresh) persist();
    }

    buildShortcutList();
    bindEvents();
    applyFullscreenState();
    if (!SPECTATOR) syncSettingsControls();
    renderAll();

    if (SPECTATOR && window.BingoLive && window.BingoLive.Sync && SPECTATOR_ROOM) {
      updateLiveStatus('connecting');
      window.BingoLive.Sync.spectate(SPECTATOR_ROOM, function (newState) {
        if (!newState) return;
        state = newState;
        if (!state.prefs) state.prefs = Game.defaultPrefs();
        renderAll();
        handleSpectatorAnnouncement();
      }, function (status) {
        spectatorStatus = status;
        updateLiveStatus(status);
        if (status === 'error') showToast('Live connection failed. Retrying…');
        else if (status === 'connected') showToast('Connected to live game.', 'ok');
      });
    }

    if (!document.documentElement.requestFullscreen) {
      els.btnFullscreen.title = 'Fullscreen is not supported in this browser';
    }
    if (!('speechSynthesis' in window)) {
      els.speechToggle.disabled = true;
      els.speechToggle.title = 'Speech synthesis is not available in this browser';
    }
  }

  function cacheElements() {
    var ids = {
      gameNumber: 'gameNumber',
      statusPill: 'statusPill',
      statusText: 'statusText',
      btnNewGame: 'btnNewGame',
      btnSettings: 'btnSettings',
      btnPresentation: 'btnPresentation',
      btnFullscreen: 'btnFullscreen',
      patternGrid: 'patternGrid',
      patternName: 'patternName',
      patternCount: 'patternCount',
      patternRequirement: 'patternRequirement',
      lockBadge: 'lockBadge',
      patternHint: 'patternHint',
      ball: 'ball',
      ballLetter: 'ballLetter',
      ballNumber: 'ballNumber',
      autoControls: 'autoControls',
      manualForm: 'manualForm',
      manualNumber: 'manualNumber',
      manualMessage: 'manualMessage',
      btnNextBall: 'btnNextBall',
      btnStartGame: 'btnStartGame',
      statCalled: 'statCalled',
      statRemaining: 'statRemaining',
      progressBar: 'progressBar',
      progressFill: 'progressFill',
      progressLabel: 'progressLabel',
      recentList: 'recentList',
      modeBadge: 'modeBadge',
      btnUndo: 'btnUndo',
      btnHistory: 'btnHistory',
      btnValidateWinner: 'btnValidateWinner',
      btnResetGame: 'btnResetGame',
      sourceGroup: 'sourceGroup',
      cellCount: 'cellCount',
      cellCountRange: 'cellCountRange',
      btnGenerate: 'btnGenerate',
      countMessage: 'countMessage',
      patternSelect: 'patternSelect',
      btnPrevPattern: 'btnPrevPattern',
      btnNextPattern: 'btnNextPattern',
      btnRandomStandard: 'btnRandomStandard',
      btnGallery: 'btnGallery',
      btnSaveManualPattern: 'btnSaveManualPattern',
      manualPatternHint: 'manualPatternHint',
      freeCenter: 'freeCenter',
      freeCenterHint: 'freeCenterHint',
      btnLockPattern: 'btnLockPattern',
      configHint: 'configHint',
      board: 'board',
      modalConfirm: 'modalConfirm',
      confirmTitle: 'confirmTitle',
      confirmBody: 'confirmBody',
      confirmAccept: 'confirmAccept',
      modalHistory: 'modalHistory',
      historyTitle: 'historyTitle',
      historySummary: 'historySummary',
      historyList: 'historyList',
      btnExportJson: 'btnExportJson',
      btnExportCsv: 'btnExportCsv',
      modalGallery: 'modalGallery',
      galleryList: 'galleryList',
      modalWinner: 'modalWinner',
      winnerName: 'winnerName',
      prizeAmount: 'prizeAmount',
      btnAnnounceWinner: 'btnAnnounceWinner',
      modalAnnounce: 'modalAnnounce',
      announceName: 'announceName',
      announceMeta: 'announceMeta',
      announcePrize: 'announcePrize',
      announcePattern: 'announcePattern',
      announcePatternName: 'announcePatternName',
      winnerPreview: 'winnerPreview',
      cardEntry: 'cardEntry',
      winnerResult: 'winnerResult',
      winnerHint: 'winnerHint',
      btnCheckCard: 'btnCheckCard',
      btnClearCard: 'btnClearCard',
      modalSettings: 'modalSettings',
      soundToggle: 'soundToggle',
      speechToggle: 'speechToggle',
      shortcutList: 'shortcutList',
      btnResetShortcuts: 'btnResetShortcuts',
      toast: 'toast',
      storageBanner: 'storageBanner',
      btnShareLive: 'btnShareLive',
      btnJoinLive: 'btnJoinLive',
      modalShare: 'modalShare',
      modalJoin: 'modalJoin',
      shareCodeInput: 'shareCodeInput',
      btnStartShare: 'btnStartShare',
      shareResult: 'shareResult',
      shareLink: 'shareLink',
      btnCopyShareLink: 'btnCopyShareLink',
      shareCode: 'shareCode',
      shareStatus: 'shareStatus',
      shareQr: 'shareQr',
      btnStopShare: 'btnStopShare',
      joinCode: 'joinCode',
      btnJoinSubmit: 'btnJoinSubmit',
      spectatorBadge: 'spectatorBadge',
      liveStatus: 'liveStatus',
      btnPlayers: 'btnPlayers',
      playerCount: 'playerCount',
      modalPlayers: 'modalPlayers',
      playersHint: 'playersHint',
      cardModeToggle: 'cardModeToggle',
      cardSource: 'cardSource',
      cardsPerPlayer: 'cardsPerPlayer',
      autoDeclareToggle: 'autoDeclareToggle',
      playersPending: 'playersPending',
      playersList: 'playersList',
      pendingCount: 'pendingCount',
      acceptedCount: 'acceptedCount',
      btnPlayersReset: 'btnPlayersReset',
      joinRole: 'joinRole',
      joinName: 'joinName',
      joinNameLabel: 'joinNameLabel',
      joinHint: 'joinHint',
      playerLink: 'playerLink',
      btnCopyPlayerLink: 'btnCopyPlayerLink',
      btnCardPhoto: 'btnCardPhoto',
      cardPhotoInput: 'cardPhotoInput',
      photoStage: 'photoStage',
      cardPhoto: 'cardPhoto',
      photoGrid: 'photoGrid',
      btnCheckPhoto: 'btnCheckPhoto',
      photoHint: 'photoHint',
      winnerCards: 'winnerCards'
    };
    Object.keys(ids).forEach(function (key) {
      els[key] = document.getElementById(ids[key]);
    });
    els.modeButtons = Array.prototype.slice.call(document.querySelectorAll('[data-mode]'));
    els.sourceButtons = Array.prototype.slice.call(document.querySelectorAll('[data-source]'));
    els.conditionalFields = Array.prototype.slice.call(document.querySelectorAll('[data-when]'));
  }

  /* --------------------------------------------------------------- markup */

  function buildPatternGrid() {
    var grid = els.patternGrid;
    grid.textContent = '';

    LETTERS.forEach(function (letter) {
      var head = document.createElement('span');
      head.className = 'pattern-grid__head';
      head.dataset.column = letter;
      head.setAttribute('aria-hidden', 'true');
      head.textContent = letter;
      grid.appendChild(head);
    });

    for (var index = 0; index < Patterns.SIZE; index++) {
      var row = Math.floor(index / 5) + 1;
      var column = LETTERS[Math.floor(index / 5)];
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      cell.dataset.index = String(index);
      cell.setAttribute('aria-label', 'Row ' + row + ' column ' + column);
      cell.setAttribute('aria-pressed', 'false');
      if (index === FREE_INDEX) cell.dataset.free = 'true';
      grid.appendChild(cell);
    }
  }

  function buildBoard() {
    var board = els.board;
    board.textContent = '';

    LETTERS.forEach(function (letter, letterIndex) {
      var label = document.createElement('div');
      label.className = 'board__letter';
      label.dataset.column = letter;
      label.textContent = letter;
      label.setAttribute('aria-hidden', 'true');
      board.appendChild(label);

      var start = letterIndex * 15 + 1;
      for (var number = start; number < start + 15; number++) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'num';
        button.dataset.number = String(number);
        button.textContent = String(number);
        button.setAttribute('aria-label', letter + ' ' + number + ', uncalled');
        board.appendChild(button);
      }
    });
  }

  function buildGallery() {
    var list = els.galleryList;
    list.textContent = '';

    Patterns.STANDARD_PATTERNS.forEach(function (pattern) {
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'gallery__item';
      item.dataset.patternId = pattern.id;
      item.setAttribute('aria-label', pattern.name + ', ' + pattern.count + ' cells');

      var grid = document.createElement('div');
      grid.className = 'gallery__grid';
      grid.setAttribute('aria-hidden', 'true');
      pattern.mask.forEach(function (on) {
        var cell = document.createElement('span');
        cell.className = 'gallery__cell' + (on ? ' is-on' : '');
        grid.appendChild(cell);
      });

      var name = document.createElement('span');
      name.className = 'gallery__name';
      name.textContent = pattern.name;

      var count = document.createElement('span');
      count.className = 'gallery__count';
      count.textContent = pattern.count + ' cells';

      item.appendChild(grid);
      item.appendChild(name);
      item.appendChild(count);
      list.appendChild(item);
    });
  }

  function buildCardEntry() {
    var entry = els.cardEntry;
    entry.textContent = '';
    for (var index = 0; index < Patterns.SIZE; index++) {
      var input = document.createElement('input');
      input.type = 'number';
      input.min = '1';
      input.max = '75';
      input.step = '1';
      input.inputMode = 'numeric';
      input.dataset.index = String(index);
      input.setAttribute('aria-label', 'Card position ' + (index + 1));
      input.addEventListener('input', clearCardResult);
      entry.appendChild(input);
    }
  }

  function buildShortcutList() {
    var list = els.shortcutList;
    list.textContent = '';

    Game.SHORTCUT_ACTIONS.forEach(function (action) {
      var row = document.createElement('div');
      row.className = 'shortcut-row';

      var label = document.createElement('span');
      label.className = 'shortcut-row__label';
      label.textContent = action.label;

      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn shortcut-row__btn';
      button.dataset.action = action.id;
      button.textContent =
        capturingAction === action.id
          ? 'Press keys…'
          : formatCombo(state.prefs.shortcuts[action.id]);

      row.appendChild(label);
      row.appendChild(button);
      list.appendChild(row);
    });
  }

  function buildPatternSelect() {
    var select = els.patternSelect;
    select.textContent = '';
    Patterns.STANDARD_PATTERNS.forEach(function (pattern) {
      var option = document.createElement('option');
      option.value = pattern.id;
      option.textContent = pattern.name + ' (' + pattern.count + ' cells)';
      select.appendChild(option);
    });
  }

  /* -------------------------------------------------------------- events */

  function bindEvents() {
    if (SPECTATOR) {
      els.btnFullscreen.addEventListener('click', toggleFullscreen);
      els.btnPresentation.addEventListener('click', function () {
        applyPresentation(!state.prefs.presentation);
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (element) {
        element.addEventListener('click', function () {
          var modal = element.closest('.modal');
          if (modal) closeModal(modal);
        });
      });
      document.addEventListener('fullscreenchange', applyFullscreenState);
      document.addEventListener('keydown', onKeydown);
      return;
    }
    buildPatternSelect();

    els.sourceButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        var result = Game.setSource(state, button.dataset.source);
        if (!result.ok) return warn(result.message);
        countDirty = false;
        persist();
        renderAll();
      });
    });

    els.modeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        var result = Game.setMode(state, button.dataset.mode);
        if (!result.ok) return warn(result.message);
        persist();
        renderAll();
      });
    });

    els.cellCount.addEventListener('input', function () {
      countDirty = true;
      validateCountInput(false);
    });
    els.cellCount.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        generatePattern();
      }
    });

    els.cellCountRange.addEventListener('input', function () {
      countDirty = true;
      els.cellCount.value = els.cellCountRange.value;
      validateCountInput(false);
    });

    els.btnGenerate.addEventListener('click', generatePattern);
    els.btnLockPattern.addEventListener('click', lockPattern);
    els.btnStartGame.addEventListener('click', lockPattern);

    els.btnPrevPattern.addEventListener('click', function () {
      stepStandard(-1);
    });
    els.btnNextPattern.addEventListener('click', function () {
      stepStandard(1);
    });
    els.btnRandomStandard.addEventListener('click', function () {
      var result = Game.applyRandomStandardPattern(state);
      if (!result.ok) return warn(result.message);
      persist();
      renderAll();
    });
    els.btnGallery.addEventListener('click', openGallery);
    els.patternSelect.addEventListener('change', function () {
      var result = Game.applyStandard(state, els.patternSelect.value);
      if (!result.ok) return warn(result.message);
      persist();
      renderAll();
    });

    els.btnSaveManualPattern.addEventListener('click', function () {
      if (state.locked) return warn('The winning pattern is locked.');
      persist();
      renderAll();
      showToast('Pattern saved: ' + state.pattern.name, 'ok');
    });

    els.freeCenter.addEventListener('change', function () {
      var result = Game.setFreeCenter(state, els.freeCenter.checked);
      if (!result.ok) return warn(result.message);
      persist();
      renderAll();
    });

    els.btnNextBall.addEventListener('click', drawNextBall);
    els.manualForm.addEventListener('submit', function (event) {
      event.preventDefault();
      submitManualNumber();
    });
    els.manualNumber.addEventListener('input', clearManualError);
    els.board.addEventListener('click', onBoardClick);
    els.patternGrid.addEventListener('click', onPatternCellClick);

    els.btnUndo.addEventListener('click', undoCall);
    els.btnHistory.addEventListener('click', openHistory);
    els.btnResetGame.addEventListener('click', resetGame);
    els.btnNewGame.addEventListener('click', newGame);
    els.btnValidateWinner.addEventListener('click', openWinner);
    els.btnCheckCard.addEventListener('click', checkCard);
    els.btnClearCard.addEventListener('click', clearCard);
    els.btnAnnounceWinner.addEventListener('click', announceWinner);

    els.winnerName.addEventListener('input', function () {
      Game.setWinnerName(state, els.winnerName.value);
      persist();
    });

    els.prizeAmount.addEventListener('input', function () {
      els.prizeAmount.classList.remove('is-error');
    });
    els.prizeAmount.addEventListener('change', function () {
      var result = Game.setPrizeAmount(state, els.prizeAmount.value);
      if (!result.ok) {
        els.prizeAmount.classList.add('is-error');
        return warn(result.message);
      }
      els.prizeAmount.classList.remove('is-error');
      els.prizeAmount.value = result.prize > 0 ? String(result.prize) : '';
      persist();
    });

    els.btnExportJson.addEventListener('click', exportJson);
    els.btnExportCsv.addEventListener('click', exportCsv);

    els.modalGallery.addEventListener('click', function (event) {
      var item = event.target.closest('.gallery__item');
      if (!item) return;
      var result = Game.applyStandard(state, item.dataset.patternId);
      if (!result.ok) return warn(result.message);
      persist();
      renderAll();
      closeModal(els.modalGallery);
    });

    els.shortcutList.addEventListener('click', function (event) {
      var button = event.target.closest('[data-action]');
      if (!button) return;
      capturingAction = button.dataset.action;
      buildShortcutList();
      var active = els.shortcutList.querySelector('[data-action="' + capturingAction + '"]');
      if (active) active.focus();
    });

    els.btnResetShortcuts.addEventListener('click', function () {
      state.prefs.shortcuts = Object.assign({}, Game.DEFAULT_SHORTCUTS);
      capturingAction = null;
      persist();
      buildShortcutList();
      showToast('Shortcuts reset to defaults.', 'ok');
    });

    els.soundToggle.addEventListener('change', function () {
      state.prefs.sound = els.soundToggle.checked;
      persist();
    });
    els.speechToggle.addEventListener('change', function () {
      state.prefs.speech = els.speechToggle.checked;
      persist();
      if (state.prefs.speech && 'speechSynthesis' in window) {
        announce('Speech enabled.');
      }
    });

    els.btnSettings.addEventListener('click', function () {
      buildShortcutList();
      syncSettingsControls();
      openModal(els.modalSettings);
    });

    els.btnShareLive.addEventListener('click', openShare);
    els.btnJoinLive.addEventListener('click', openJoin);
    els.btnStartShare.addEventListener('click', startSharing);
    els.btnCopyShareLink.addEventListener('click', copyShareLink);
    els.btnStopShare.addEventListener('click', stopSharing);
    els.btnJoinSubmit.addEventListener('click', submitJoin);
    els.btnPlayers.addEventListener('click', openPlayers);
    els.cardModeToggle.addEventListener('change', function () {
      Game.setCardMode(state, { enabled: els.cardModeToggle.checked });
      persist();
      syncCardModeControls();
      renderPlayers();
    });
    els.cardsPerPlayer.addEventListener('change', function () {
      Game.setCardMode(state, { cardsPerPlayer: els.cardsPerPlayer.value });
      Game.dealCards(state);
      persist();
      publishAllPlayers();
      syncCardModeControls();
      renderPlayers();
      showToast('Every accepted player now has ' + state.cardMode.cardsPerPlayer + ' card(s).', 'ok');
    });
    els.cardSource.addEventListener('change', function () {
      var source = els.cardSource.value === 'manual' ? 'manual' : 'auto';
      Game.setCardMode(state, { source: source });
      persist();
      publishAllPlayers();
      syncCardModeControls();
      renderPlayers();
      renderWinnerCards();
      showToast(
        source === 'manual'
          ? 'Players now type their own card numbers.'
          : 'Players now get generated cards.',
        'ok'
      );
    });
    els.autoDeclareToggle.addEventListener('change', function () {
      Game.setCardMode(state, { autoDeclare: els.autoDeclareToggle.checked });
      persist();
      syncCardModeControls();
    });
    els.modalPlayers.addEventListener('click', onPlayersClick);
    els.btnPlayersReset.addEventListener('click', resetPlayers);
    els.joinRole.addEventListener('click', onJoinRoleClick);
    els.btnCardPhoto.addEventListener('click', function () {
      els.cardPhotoInput.click();
    });
    els.cardPhotoInput.addEventListener('change', onCardPhotoChosen);
    els.photoGrid.addEventListener('click', onPhotoGridClick);
    els.btnCheckPhoto.addEventListener('click', checkPhoto);
    els.winnerCards.addEventListener('click', onWinnerCardsClick);
    if (els.btnCopyPlayerLink) els.btnCopyPlayerLink.addEventListener('click', copyPlayerLink);

    els.modalJoin.addEventListener('click', function (event) {
      if (event.target.dataset.close) closeModal(els.modalJoin);
    });

    els.modalShare.addEventListener('click', function (event) {
      if (event.target.dataset.close) closeModal(els.modalShare);
    });

    els.btnPresentation.addEventListener('click', function () {
      applyPresentation(!state.prefs.presentation);
      persist();
    });

    els.btnFullscreen.addEventListener('click', toggleFullscreen);

    els.confirmAccept.addEventListener('click', function () {
      settleConfirm(true);
      closeModal(els.modalConfirm);
    });

    els.modalConfirm.addEventListener('click', function (event) {
      if (event.target.dataset.close) {
        settleConfirm(false);
        closeModal(els.modalConfirm);
      }
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (element) {
      element.addEventListener('click', function () {
        var modal = element.closest('.modal');
        if (!modal) return;
        if (modal === els.modalConfirm) settleConfirm(false);
        closeModal(modal);
      });
    });

    document.addEventListener('fullscreenchange', applyFullscreenState);
    document.addEventListener('keydown', onKeydown);
  }

  /* ----------------------------------------------------------- call flow */

  function drawNextBall() {
    if (drawLock.isBusy()) return;
    if (state.mode !== 'auto') {
      return warn('Switch to Automatic mode to draw balls.');
    }
    if (Game.isComplete(state)) {
      return warn('All 75 balls have been called. Start a new game.');
    }
    if (!drawLock.tryEnter()) return;

    var reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      finishDraw();
      return;
    }

    var previewPool = Game.availableNumbers(state);
    var startedAt = Date.now();
    var duration = 720;

    els.ball.classList.add('is-drawing');
    els.btnNextBall.disabled = true;

    drawingTimer = window.setInterval(function () {
      if (Date.now() - startedAt >= duration) {
        window.clearInterval(drawingTimer);
        drawingTimer = null;
        finishDraw();
        return;
      }
      var preview = previewPool[Math.floor(Math.random() * previewPool.length)];
      els.ballLetter.textContent = Patterns.letterForNumber(preview);
      els.ballNumber.textContent = String(preview);
    }, 65);

    function finishDraw() {
      els.ball.classList.remove('is-drawing');
      drawLock.exit();
      var result = Game.drawAuto(state);
      if (!result.ok) {
        renderAll();
        return warn(result.message);
      }
      afterCall(result);
    }
  }

  function submitManualNumber() {
    var raw = els.manualNumber.value;
    if (String(raw).trim() === '') {
      return setManualError('Enter a number from 1 to 75.');
    }
    var number = Number(raw);
    if (!Number.isInteger(number)) {
      return setManualError('Enter a whole number from 1 to 75.');
    }
    var result = Game.callNumber(state, number);
    if (!result.ok) {
      setManualError(result.message);
      showToast(result.message);
      return;
    }
    els.manualNumber.value = '';
    clearManualError();
    afterCall(result);
  }

  function onBoardClick(event) {
    var button = event.target.closest('.num');
    if (!button) return;
    if (drawLock.isBusy()) return;
    if (state.mode !== 'manual') {
      return warn('Automatic mode is active — use Call Next Ball.');
    }
    var result = Game.callNumber(state, Number(button.dataset.number));
    if (!result.ok) return warn(result.message);
    afterCall(result);
  }

  function onPatternCellClick(event) {
    var cell = event.target.closest('.cell');
    if (!cell) return;
    if (state.pattern.source !== 'customManual') return;
    if (state.locked) {
      return warn('The winning pattern is locked for this game.');
    }
    var result = Game.toggleManualCell(state, Number(cell.dataset.index));
    if (!result.ok) {
      return warn(result.message || 'That cell cannot be changed.');
    }
    persist();
    renderPattern();
    renderConfig();
  }

  function afterCall(result) {
    persist();
    renderAll();
    playCallSound();
    announce(Patterns.letterForNumber(result.number) + ' ' + result.number);
    maybeAutoDeclare();
  }

  function undoCall() {
    var result = Game.undoLastCall(state);
    if (!result.ok) return warn(result.message);
    persist();
    renderAll();
    showToast('Call ' + Patterns.letterForNumber(result.number) + ' ' + result.number + ' undone.', 'ok');
  }

  function lockPattern() {
    if (state.locked) return warn('The winning pattern is already locked.');
    if (state.pattern.count < 1) return warn('Choose at least one highlighted cell.');
    Game.startGame(state);
    persist();
    renderAll();
    showToast('Game ' + state.gameNumber + ' started — winning pattern locked.', 'ok');
  }

  function generatePattern() {
    if (state.locked) return warn('The winning pattern is locked.');
    var parsed = Patterns.parseCount(els.cellCount.value);
    if (!parsed.ok) {
      setCountError(parsed.error);
      return;
    }
    clearCountError();
    var result = Game.applyCustomRandom(state, parsed.count);
    if (!result.ok) return warn(result.message);
    countDirty = false;
    persist();
    renderAll();
  }

  function stepStandard(direction) {
    var result = Game.stepStandardPattern(state, direction);
    if (!result.ok) return warn(result.message);
    persist();
    renderAll();
  }

  function resetGame() {
    askConfirm({
      title: 'Reset game ' + state.gameNumber + '?',
      body:
        'All called balls return to uncalled, the call history is cleared and the winning pattern unlocks. The game number stays the same.',
      confirmLabel: 'Reset game'
    }).then(function (confirmed) {
      if (!confirmed) return;
      Game.resetGame(state);
      persist();
      renderAll();
      showToast('Game ' + state.gameNumber + ' reset to setup.', 'ok');
    });
  }

  function newGame() {
    var next = state.gameNumber + 1;
    askConfirm({
      title: 'Start a new game?',
      body:
        'Game ' + state.gameNumber + ' will be finished: all called balls, the lock and the call history are cleared, and game ' +
        next +
        ' starts in Setup with a fresh winning pattern.',
      confirmLabel: 'Start game ' + next
    }).then(function (confirmed) {
      if (!confirmed) return;
      Game.newGame(state);
      persist();
      publishAllPlayers();
      renderAll();
      showToast('Game ' + state.gameNumber + ' ready.', 'ok');
    });
  }

  /* ---------------------------------------------------------------- render */

  function renderAll() {
    renderHeader();
    renderPattern();
    renderBall();
    renderStats();
    renderRecent();
    renderBoard();
    renderConfig();
    renderPlayers();
    renderShortcutsIfIdle();
  }

  function renderHeader() {
    els.gameNumber.textContent = String(state.gameNumber);

    var label = 'Setup';
    var key = 'setup';
    if (Game.isComplete(state)) {
      label = 'All balls called';
      key = 'complete';
    } else if (state.status === Game.STATUS_PLAYING) {
      label = 'Game in progress';
      key = 'playing';
    }
    els.statusText.textContent = label;
    els.statusPill.dataset.status = key;
  }

  function renderPattern() {
    var mask = state.pattern.mask;
    var freeCenterOn = state.freeCenter && !!mask[FREE_INDEX];
    var editable = state.pattern.source === 'customManual' && !state.locked;
    var cells = els.patternGrid.querySelectorAll('.cell');

    Array.prototype.forEach.call(cells, function (cell) {
      var index = Number(cell.dataset.index);
      var on = !!mask[index];
      var isFree = index === FREE_INDEX && freeCenterOn;
      // Only an unlocked Custom Manual setup allows clicking pattern cells.
      cell.disabled = !editable;
      cell.classList.toggle('is-on', on);
      cell.classList.toggle('is-free', isFree);
      cell.setAttribute('aria-pressed', on ? 'true' : 'false');

      var rowNumber = Math.floor(index / 5) + 1;
      var letter = LETTERS[Math.floor(index / 5)];
      var labelText = 'Row ' + rowNumber + ' column ' + letter + ', ' + (on ? 'highlighted' : 'not highlighted');
      if (isFree) labelText += ', free centre';
      cell.setAttribute('aria-label', labelText);
    });

    els.patternGrid.classList.toggle('is-editable', editable);

    els.patternName.textContent = state.pattern.name;
    els.patternCount.textContent = String(state.pattern.count);

    var required = Game.requiredNumberedCells(state).length;
    var requirementText = required + (required === 1 ? ' numbered match' : ' numbered matches');
    if (freeCenterOn) requirementText += ' + free centre';
    els.patternRequirement.textContent = requirementText;

    els.lockBadge.textContent = state.locked ? 'Pattern locked' : 'Setup open';
    els.lockBadge.dataset.locked = String(!!state.locked);

    if (state.locked) {
      els.patternHint.textContent = 'Winning conditions are locked. Start a new game to change them.';
    } else if (state.pattern.source === 'customManual') {
      els.patternHint.textContent = 'Custom manual: click any cell to toggle it.';
    } else if (state.pattern.source === 'standard') {
      els.patternHint.textContent = 'Standard shape — predefined cells cannot be edited.';
    } else {
      els.patternHint.textContent = 'Set the highlighted cell count, then generate a new pattern.';
    }
  }

  function renderBall() {
    var latest = Game.latestNumber(state);
    if (latest === null) {
      els.ballLetter.textContent = '–';
      els.ballNumber.textContent = '–';
      els.ball.setAttribute('aria-label', 'No ball called yet');
      return;
    }
    els.ballLetter.textContent = Patterns.letterForNumber(latest);
    els.ballNumber.textContent = String(latest);
    els.ball.setAttribute(
      'aria-label',
      'Latest call: ' + Patterns.letterForNumber(latest) + ' ' + latest
    );
  }

  function renderStats() {
    var called = Game.totalCalled(state);
    var remaining = Game.remainingCount(state);
    els.statCalled.textContent = String(called);
    els.statRemaining.textContent = String(remaining);

    var percent = Math.round((called / Game.MAX_NUMBER) * 100);
    els.progressFill.style.width = percent + '%';
    els.progressBar.setAttribute('aria-valuenow', String(called));
    els.progressBar.setAttribute(
      'aria-valuetext',
      called + ' of ' + Game.MAX_NUMBER + ' balls called, ' + percent + '%'
    );
    els.progressLabel.textContent = called + ' of ' + Game.MAX_NUMBER + ' balls called (' + percent + '%)';

    els.modeBadge.textContent = state.mode === 'auto' ? 'Automatic' : 'Manual';
  }

  function renderRecent() {
    var recent = Game.recentNumbers(state, 5);
    els.recentList.textContent = '';

    if (!recent.length) {
      var empty = document.createElement('span');
      empty.className = 'recent__empty';
      empty.textContent = 'No balls called yet.';
      els.recentList.appendChild(empty);
      return;
    }

    recent.forEach(function (number, index) {
      var chip = document.createElement('span');
      chip.className = 'mini-ball' + (index === recent.length - 1 ? ' is-latest' : '');

      var letter = document.createElement('span');
      letter.className = 'mini-ball__letter';
      letter.textContent = Patterns.letterForNumber(number);

      var value = document.createElement('span');
      value.textContent = String(number);

      chip.appendChild(letter);
      chip.appendChild(value);
      els.recentList.appendChild(chip);
    });
  }

  function renderBoard() {
    var calledSet = Object.create(null);
    state.called.forEach(function (number) {
      calledSet[number] = true;
    });
    var latest = Game.latestNumber(state);
    var manualEnabled = state.mode === 'manual' && !drawLock.isBusy();
    var buttons = els.board.querySelectorAll('.num');

    Array.prototype.forEach.call(buttons, function (button) {
      var number = Number(button.dataset.number);
      var isCalled = !!calledSet[number];
      var isLatest = number === latest && isCalled;
      button.classList.toggle('is-called', isCalled);
      button.classList.toggle('is-latest', isLatest);
      button.disabled = isCalled || !manualEnabled;
      button.setAttribute(
        'aria-label',
        Patterns.letterForNumber(number) + ' ' + number + ', ' + (isCalled ? 'called' : 'uncalled')
      );
    });
  }

  function renderConfig() {
    var locked = !!state.locked;
    var source = state.pattern.source;

    els.sourceButtons.forEach(function (button) {
      var active = button.dataset.source === source;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.disabled = locked;
    });

    els.conditionalFields.forEach(function (field) {
      field.hidden = field.dataset.when !== source;
    });

    els.modeButtons.forEach(function (button) {
      var active = button.dataset.mode === state.mode;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.disabled = locked;
    });

    els.autoControls.hidden = state.mode !== 'auto';
    els.manualForm.hidden = state.mode !== 'manual';

    var countValid = Patterns.parseCount(els.cellCount.value);
    els.btnGenerate.disabled = locked || !countValid.ok;
    els.cellCount.disabled = locked;
    els.cellCountRange.disabled = locked;
    if (!countDirty) {
      if (els.cellCount.value !== String(state.customCount)) {
        els.cellCount.value = String(state.customCount);
      }
      els.cellCountRange.value = String(state.customCount);
    }

    buildPatternSelect();
    if (source === 'standard' && state.pattern.id) {
      els.patternSelect.value = state.pattern.id;
    }
    els.patternSelect.disabled = locked;
    els.btnPrevPattern.disabled = locked;
    els.btnNextPattern.disabled = locked;
    els.btnRandomStandard.disabled = locked;
    els.btnGallery.disabled = locked;
    els.btnSaveManualPattern.disabled = locked;

    els.freeCenter.checked = !!state.freeCenter;
    els.freeCenter.disabled = locked;
    els.btnLockPattern.disabled = locked;
    els.btnStartGame.disabled = locked;
    els.btnStartGame.textContent = locked ? 'Game in Progress' : 'Start Game';

    els.freeCenterHint.textContent = state.freeCenter
      ? 'Centre counts as free; custom random always includes it.'
      : 'All 25 positions are equal; the centre may stay unselected.';

    els.configHint.textContent = locked
      ? 'Winning conditions locked — start a new game to change them.'
      : 'Setup is open for pattern changes.';

    els.manualPatternHint.textContent = locked
      ? 'Locked — the pattern can no longer be edited.'
      : 'Click cells in the winning pattern to toggle them.';

    var manualMessage = els.manualMessage;
    manualMessage.classList.remove('is-error');
    if (state.mode === 'manual') {
      manualMessage.innerHTML =
        'Press <kbd>Enter</kbd> to confirm, or tap the number board.';
    }

    if (locked) {
      els.countMessage.textContent = 'Locked for this game.';
      els.countMessage.classList.remove('is-error');
    } else if (countValid.ok) {
      els.countMessage.textContent = 'Exactly ' + state.customCount + ' of 25 cells will highlight.';
      els.countMessage.classList.remove('is-error');
      els.cellCount.classList.remove('is-error');
    }

    els.btnUndo.disabled = state.called.length === 0;
    els.btnNextBall.disabled = state.mode !== 'auto' || Game.isComplete(state);

    els.btnPresentation.setAttribute(
      'aria-pressed',
      state.prefs.presentation ? 'true' : 'false'
    );
  }

  function renderShortcutsIfIdle() {
    if (!capturingAction) buildShortcutList();
  }

  /* ------------------------------------------------------------- count UX */

  function validateCountInput(forceGenerate) {
    var parsed = Patterns.parseCount(els.cellCount.value);
    els.cellCountRange.value = parsed.ok ? String(parsed.count) : els.cellCountRange.value;
    els.btnGenerate.disabled = !!state.locked || !parsed.ok;

    if (!parsed.ok) {
      setCountError(parsed.error);
      return false;
    }
    clearCountError();
    els.countMessage.textContent = 'Exactly ' + parsed.count + ' of 25 cells will highlight.';
    if (forceGenerate) generatePattern();
    return true;
  }

  function setCountError(message) {
    els.countMessage.textContent = message;
    els.countMessage.classList.add('is-error');
    els.cellCount.classList.add('is-error');
  }

  function clearCountError() {
    els.countMessage.classList.remove('is-error');
    els.cellCount.classList.remove('is-error');
  }

  function setManualError(message) {
    els.manualMessage.textContent = message;
    els.manualMessage.classList.add('is-error');
    els.manualNumber.classList.add('is-error');
  }

  function clearManualError() {
    els.manualNumber.classList.remove('is-error');
    els.manualMessage.classList.remove('is-error');
    els.manualMessage.innerHTML = 'Press <kbd>Enter</kbd> to confirm, or tap the number board.';
  }

  /* --------------------------------------------------------------- modals */

  function openModal(modal, focusTarget) {
    lastFocused = document.activeElement;
    modal.hidden = false;
    var target =
      focusTarget ||
      modal.querySelector('button:not([disabled]), input:not([disabled]), select:not([disabled])');
    if (target && typeof target.focus === 'function') target.focus();
  }

  function closeModal(modal) {
    if (!modal || modal.hidden) return;
    if (modal === els.modalConfirm) settleConfirm(false);
    if (modal === els.modalAnnounce && state && !SPECTATOR) {
      state.winnerAnnounced = false;
      persist();
    }
    modal.hidden = true;
    capturingAction = null;
    if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused)) {
      lastFocused.focus();
    }
    lastFocused = null;
  }

  function openModalElement() {
    return document.querySelector('.modal:not([hidden])');
  }

  function askConfirm(options) {
    return new Promise(function (resolve) {
      if (confirmResolve) {
        var previous = confirmResolve;
        confirmResolve = null;
        previous(false);
      }
      confirmResolve = resolve;
      els.confirmTitle.textContent = options.title;
      els.confirmBody.textContent = options.body;
      els.confirmAccept.textContent = options.confirmLabel || 'Confirm';
      openModal(els.modalConfirm, els.confirmAccept);
    });
  }

  function settleConfirm(value) {
    if (!confirmResolve) return;
    var resolve = confirmResolve;
    confirmResolve = null;
    resolve(value);
  }

  function openHistory() {
    renderHistory();
    openModal(els.modalHistory);
  }

  function renderHistory() {
    var called = state.called;
    els.historyTitle.textContent = 'Call History — Game ' + state.gameNumber;
    els.historySummary.textContent =
      called.length +
      ' of ' +
      Game.MAX_NUMBER +
      ' balls called, ' +
      Game.remainingCount(state) +
      ' remaining.';

    els.historyList.textContent = '';
    if (!called.length) {
      var empty = document.createElement('li');
      empty.className = 'history__empty';
      empty.textContent = 'No calls in this game yet.';
      els.historyList.appendChild(empty);
      return;
    }

    called.forEach(function (number, index) {
      var item = document.createElement('li');
      item.className = 'history__item';

      var order = document.createElement('span');
      order.className = 'history__index';
      order.textContent = 'Call ' + (index + 1);

      var ball = document.createElement('span');
      ball.className = 'history__ball';
      var letter = document.createElement('span');
      letter.textContent = Patterns.letterForNumber(number);
      ball.appendChild(letter);
      ball.appendChild(document.createTextNode(String(number)));

      item.appendChild(order);
      item.appendChild(ball);
      els.historyList.appendChild(item);
    });
  }

  function openGallery() {
    var currentId = state.pattern.source === 'standard' ? state.pattern.id : null;
    Array.prototype.forEach.call(els.galleryList.querySelectorAll('.gallery__item'), function (item) {
      item.disabled = !!state.locked;
      item.setAttribute('aria-current', item.dataset.patternId === currentId ? 'true' : 'false');
    });
    openModal(els.modalGallery);
  }

  function openWinner() {
    renderWinnerPreview();
    renderWinnerCards();
    photoMarks = new Array(Patterns.SIZE).fill(false);
    renderPhotoGrid();
    clearCard();
    els.btnAnnounceWinner.disabled = true;
    els.winnerHint.textContent = state.locked
      ? 'Type the 25 numbers, click a room card, or check a card photo. Every required position must already be called — the master board alone is never enough.'
      : 'The game has not started. Start the game first so the winning pattern is locked.';
    openModal(els.modalWinner);
  }

  function renderWinnerPreview() {
    els.winnerName.value = state.winnerName || '';
    els.prizeAmount.value = state.prizeAmount > 0 ? String(state.prizeAmount) : '';
    els.prizeAmount.classList.remove('is-error');

    var preview = els.winnerPreview;
    preview.textContent = '';
    var freeCenterOn = state.freeCenter && !!state.pattern.mask[FREE_INDEX];

    state.pattern.mask.forEach(function (on, index) {
      var cell = document.createElement('span');
      cell.className = 'cell';
      if (on) cell.classList.add('is-on');
      if (index === FREE_INDEX && freeCenterOn) cell.classList.add('is-free');
      preview.appendChild(cell);
    });

    Array.prototype.forEach.call(els.cardEntry.querySelectorAll('input'), function (input, index) {
      var required = !!state.pattern.mask[index] && !(freeCenterOn && index === FREE_INDEX);
      input.classList.toggle('is-required', required);
      input.classList.toggle('is-free', freeCenterOn && index === FREE_INDEX);
      input.placeholder = freeCenterOn && index === FREE_INDEX ? 'FREE' : '–';
    });
  }

  function clearCard() {
    Array.prototype.forEach.call(els.cardEntry.querySelectorAll('input'), function (input) {
      input.value = '';
      input.classList.remove('is-missing');
    });
    els.btnAnnounceWinner.disabled = true;
    clearCardResult();
  }

  function clearCardResult() {
    els.winnerResult.textContent = '';
    els.winnerResult.classList.remove('is-valid', 'is-invalid');
    Array.prototype.forEach.call(els.cardEntry.querySelectorAll('input'), function (input) {
      input.classList.remove('is-missing');
    });
  }

  function checkCard() {
    var inputs = els.cardEntry.querySelectorAll('input');
    var values = Array.prototype.map.call(inputs, function (input) {
      var raw = String(input.value).trim();
      return raw === '' ? null : raw;
    });

    var result = Game.verifyCard(state, values);
    els.btnAnnounceWinner.disabled = true;

    Array.prototype.forEach.call(inputs, function (input, index) {
      input.classList.toggle('is-missing', result.missing.indexOf(index) !== -1);
    });

    if (!state.locked) {
      els.winnerResult.textContent =
        'No pattern is locked yet. Start the game and finish the pattern before validating a card.';
      els.winnerResult.classList.remove('is-valid');
      els.winnerResult.classList.add('is-invalid');
      return;
    }

    if (result.ok) {
      els.btnAnnounceWinner.disabled = false;
      var freeNote = result.freeCenterUsed ? ' plus the free centre' : '';
      els.winnerResult.textContent =
        'Valid bingo — all ' +
        result.requiredCount +
        ' numbered positions' +
        freeNote +
        ' are covered by called numbers. Manual verification complete.';
      els.winnerResult.classList.add('is-valid');
      els.winnerResult.classList.remove('is-invalid');
      return;
    }

    var parts = [];
    if (result.errors.length) parts.push(result.errors.join(' '));
    if (result.missing.length) {
      var labels = result.missing.map(function (index) {
        return LETTERS[Math.floor(index / 5)] + (Math.floor(index / 5) + 1);
      });
      parts.push(
        result.missing.length +
          ' required position' +
          (result.missing.length === 1 ? '' : 's') +
          ' not covered: ' +
          labels.join(', ') +
          '.'
      );
    }
    els.winnerResult.textContent = 'Not a bingo yet — ' + parts.join(' ');
    els.winnerResult.classList.add('is-invalid');
    els.winnerResult.classList.remove('is-valid');
  }

  /* ---------------------------------------------------------- announcement */

  function formatPrize(amount) {
    var value = Number(amount) || 0;
    try {
      return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
        currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(value);
    } catch (error) {
      return '\u20b1' + value.toFixed(2);
    }
  }

  function announceWinner() {
    var nameResult = Game.setWinnerName(state, els.winnerName.value);
    var prizeResult = Game.setPrizeAmount(state, els.prizeAmount.value);
    if (!prizeResult.ok) {
      els.prizeAmount.classList.add('is-error');
      return warn(prizeResult.message);
    }
    els.winnerName.value = nameResult.name;
    els.prizeAmount.classList.remove('is-error');
    els.prizeAmount.value = prizeResult.prize > 0 ? String(prizeResult.prize) : '';
    state.winnerAnnounced = true;
    persist();
    renderAnnouncement();
    closeModal(els.modalWinner);
    openModal(els.modalAnnounce);
  }

  function renderAnnouncement() {
    var prize = Number(state.prizeAmount) || 0;
    var gameLabel = 'GAME #' + String(state.gameNumber).padStart(3, '0');

    els.announceName.textContent = state.winnerName || 'Winner';
    var metaParts = [gameLabel];
    if (state.winnerCard) metaParts.push(String(state.winnerCard).toUpperCase());
    if (prize > 0) metaParts.push('WINNING PRIZE');
    els.announceMeta.textContent = metaParts.join(' \u00b7 ');
    els.announcePrize.textContent = formatPrize(prize);
    els.announcePrize.hidden = prize <= 0;
    els.announcePatternName.textContent = 'Winning Pattern: ' + state.pattern.name;

    els.announcePattern.textContent = '';
    state.pattern.mask.forEach(function (on) {
      var cell = document.createElement('span');
      cell.className = 'cell' + (on ? ' is-on' : '');
      els.announcePattern.appendChild(cell);
    });
  }

  function openShare() {
    if (els.shareCodeInput) els.shareCodeInput.value = window.BingoLive.Sync.hostRoomCode() || '';
    if (els.shareResult) els.shareResult.hidden = !HOST_SHARING;
    updateShareUi();
    openModal(els.modalShare);
  }

  function startSharing() {
    if (HOST_SHARING) return;
    var input = els.shareCodeInput ? String(els.shareCodeInput.value || '').trim() : '';
    var code = input || window.BingoLive.Sync.createRoomCode();
    code = code.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32);
    if (!code) code = window.BingoLive.Sync.createRoomCode();
    updateLiveStatus('connecting');
    window.BingoLive.Sync.hostStart(code, function (status) {
      updateLiveStatus(status);
      if (status === 'connected') {
        HOST_SHARING = true;
        if (els.shareResult) els.shareResult.hidden = false;
        if (els.shareCodeInput) els.shareCodeInput.value = code;
        updateShareUi();
        publishState();
        window.BingoLive.Sync.hostSubscribeJoins(handleJoinRequest);
        publishAllPlayers();
        showToast('Live sharing started.', 'ok');
      } else if (status === 'error') {
        showToast('Could not connect to a live broker.');
      }
    });
  }

  function openJoin() {
    if (els.joinCode) els.joinCode.value = '';
    joinRole = 'spectator';
    if (els.joinName) els.joinName.value = '';
    if (els.joinName) els.joinName.hidden = true;
    if (els.joinNameLabel) els.joinNameLabel.hidden = true;
    if (els.joinRole) {
      Array.prototype.forEach.call(els.joinRole.querySelectorAll('[data-join-role]'), function (entry) {
        entry.setAttribute(
          'aria-pressed',
          entry.dataset.joinRole === 'spectator' ? 'true' : 'false'
        );
      });
    }
    if (els.joinHint) {
      els.joinHint.textContent = 'Ask the host for the room code, or scan their QR code.';
    }
    openModal(els.modalJoin, els.joinCode);
  }

  function submitJoin() {
    var code = els.joinCode ? String(els.joinCode.value || '').trim() : '';
    if (!code) {
      if (els.joinHint) els.joinHint.textContent = 'Enter a room code first.';
      return;
    }
    code = code.toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!code) {
      if (els.joinHint) els.joinHint.textContent = 'Room code may only contain letters, numbers and dashes.';
      return;
    }

    if (joinRole === 'player') {
      var name = Cards.normaliseName(els.joinName.value);
      if (!name) {
        els.joinHint.textContent = 'Enter your name to join as a player.';
        els.joinName.focus();
        return;
      }
      try {
        window.localStorage.setItem('bingo-live:player-name', name);
      } catch (error) {
        /* The player screen asks again when storage is blocked. */
      }
      window.location.href = window.location.pathname + '?player=' + encodeURIComponent(code);
      return;
    }

    window.location.href = window.location.pathname + '?spectate=' + encodeURIComponent(code);
  }

  function updateShareUi() {
    var code = window.BingoLive.Sync.hostRoomCode();
    if (code) {
      els.shareCode.textContent = code;
      var link = window.location.origin + window.location.pathname + '?spectate=' + code;
      els.shareLink.value = link;
      if (els.playerLink) {
        els.playerLink.value =
          window.location.origin + window.location.pathname + '?player=' + code;
      }
      renderShareQr(link);
      els.shareStatus.textContent = HOST_SHARING
        ? 'Broadcasting live. Spectators can open the link above.'
        : 'Connecting to live broker…';
      els.btnStopShare.disabled = !HOST_SHARING;
    } else {
      els.shareCode.textContent = '—';
      els.shareLink.value = '';
      renderShareQr('');
      els.shareStatus.textContent = 'Generate a link for spectators to watch this game in real time.';
      els.btnStopShare.disabled = true;
    }
  }

  function renderShareQr(text) {
    var container = els.shareQr;
    if (!container) return;
    container.textContent = '';
    if (!text) return;
    try {
      var qr = window.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      container.innerHTML = qr.createSvgTag(4, 0);
    } catch (error) {
      /* QR is optional; the link above still works. */
    }
  }

  function copyShareLink() {
    var value = els.shareLink.value;
    if (!value) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(function () {
        showToast('Link copied.', 'ok');
      }).catch(function () {
        fallbackCopy(value);
      });
    } else {
      fallbackCopy(value);
    }
  }

  function fallbackCopy(value) {
    try {
      els.shareLink.select();
      document.execCommand('copy');
      showToast('Link copied.', 'ok');
    } catch (error) {
      warn('Copy failed — select the link and copy it manually.');
    }
  }

  function stopSharing() {
    window.BingoLive.Sync.hostStop();
    HOST_SHARING = false;
    if (els.shareResult) els.shareResult.hidden = true;
    updateShareUi();
    if (els.liveStatus) els.liveStatus.hidden = true;
    showToast('Live sharing stopped.', 'ok');
  }

  function updateLiveStatus(status) {
    var el = els.liveStatus;
    if (!el) return;
    var label = 'Live';
    var state = 'connecting';
    if (status === 'connected' || status === 'subscribed') { state = 'connected'; label = 'Live'; }
    else if (status === 'connecting') { state = 'connecting'; label = 'Connecting'; }
    else if (status === 'reconnecting') { state = 'reconnecting'; label = 'Reconnecting'; }
    else if (status === 'disconnected') { state = 'disconnected'; label = 'Disconnected'; }
    else if (status === 'error') { state = 'error'; label = 'Error'; }
    else if (status === 'stopped') { state = 'stopped'; label = 'Stopped'; }
    el.dataset.state = state;
    el.textContent = label;
    el.hidden = false;
  }

  function publishState() {
    if (!HOST_SHARING) return;
    window.BingoLive.Sync.hostPublish(Game.publicState(state));
  }

  function publishPlayer(player) {
    if (!HOST_SHARING || !player || !player.id) return;
    window.BingoLive.Sync.hostPublishPlayer(player.id, {
      type: 'player',
      name: player.name,
      status: player.status,
      cards: player.cards || [],
      gameNumber: state.gameNumber,
      cardMode: Game.normaliseCardMode(state.cardMode),
      cardSource: Game.normaliseCardMode(state.cardMode).source,
      cardsPerPlayer: Game.normaliseCardMode(state.cardMode).cardsPerPlayer
    });
  }

  function publishAllPlayers() {
    (state.players || []).forEach(function (player) {
      publishPlayer(player);
      if (HOST_SHARING && player.status === 'accepted') {
        window.BingoLive.Sync.hostSubscribePlayer(player.id, handleCardSubmission);
      }
    });
  }

  /**
   * A player typed the numbers of their physical card. Validate them, keep
   * them on the host, and send the accepted cards back to that player only.
   */
  function handleCardSubmission(playerId, message) {
    if (!HOST_SHARING) return;
    var player = Game.findPlayer(state, playerId);
    if (!player || player.status !== 'accepted') return;
    var mode = Game.normaliseCardMode(state.cardMode);
    if (mode.source !== 'manual') return;

    var parsed = Game.parsePlayerCards(message && message.cards, {
      freeCenter: !!state.freeCenter,
      cardMode: mode
    });
    if (!parsed.ok) {
      showToast(player.name + ': ' + parsed.errors[0]);
      return;
    }

    Game.setPlayerCards(state, playerId, parsed.cards);
    persist();
    publishPlayer(player);
    renderPlayers();
    renderWinnerCards();
    maybeAutoDeclare();
    showToast(player.name + ' sent ' + parsed.cards.length + ' card(s).', 'ok');
  }

  function clearPlayerChannel(playerId) {
    if (!HOST_SHARING) return;
    window.BingoLive.Sync.hostClearPlayer(playerId);
  }

  /* -------------------------------------------------------------- players */

  function openPlayers() {
    syncCardModeControls();
    renderPlayers();
    var hint = HOST_SHARING
      ? 'Share Live is on. Players join with the player link, then you accept them here.'
      : 'Share Live first, so players can send a join request.';
    els.playersHint.textContent = hint;
    openModal(els.modalPlayers);
  }

  function syncCardModeControls() {
    var mode = Game.normaliseCardMode(state.cardMode);
    els.cardModeToggle.checked = mode.enabled;
    els.cardSource.value = mode.source;
    els.cardsPerPlayer.value = String(mode.cardsPerPlayer);
    els.autoDeclareToggle.checked = mode.autoDeclare;
  }

  function renderPlayers() {
    if (!els.playersList) return;
    var players = state.players || [];
    var pending = players.filter(function (player) {
      return player.status === 'pending' || player.status === 'rejected';
    });
    var accepted = players.filter(function (player) {
      return player.status === 'accepted';
    });

    if (els.playerCount) els.playerCount.textContent = String(players.length);
    els.pendingCount.textContent = String(pending.length);
    els.acceptedCount.textContent = String(accepted.length);

    els.playersPending.textContent = '';
    if (!pending.length) {
      els.playersPending.appendChild(emptyRow('No join requests yet.'));
    }
    pending.forEach(function (player) {
      var row = document.createElement('div');
      row.className = 'player-row';

      var name = document.createElement('span');
      name.className = 'player-row__name';
      name.textContent = player.name;
      if (player.status === 'rejected') {
        var tag = document.createElement('span');
        tag.className = 'player-row__tag';
        tag.textContent = 'rejected';
        name.appendChild(document.createTextNode(' '));
        name.appendChild(tag);
      }

      var actions = document.createElement('span');
      actions.className = 'player-row__actions';

      var accept = document.createElement('button');
      accept.type = 'button';
      accept.className = 'btn btn--accent btn--sm';
      accept.dataset.acceptPlayer = player.id;
      accept.textContent = 'Accept';
      actions.appendChild(accept);

      if (player.status !== 'rejected') {
        var reject = document.createElement('button');
        reject.type = 'button';
        reject.className = 'btn btn--sm';
        reject.dataset.rejectPlayer = player.id;
        reject.textContent = 'Reject';
        actions.appendChild(reject);
      }

      row.appendChild(name);
      row.appendChild(actions);
      els.playersPending.appendChild(row);
    });

    els.playersList.textContent = '';
    if (!accepted.length) {
      els.playersList.appendChild(emptyRow('No accepted players yet.'));
    }
    accepted.forEach(function (player) {
      var wrap = document.createElement('div');
      wrap.className = 'player-block';

      var head = document.createElement('div');
      head.className = 'player-block__head';

      var name = document.createElement('span');
      name.className = 'player-row__name';
      name.textContent = player.name;

      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn--sm';
      remove.dataset.removePlayer = player.id;
      remove.textContent = 'Remove';

      head.appendChild(name);
      head.appendChild(remove);
      wrap.appendChild(head);

      var cards = Game.playerProgress(state, player);
      if (!cards.length) {
        var waiting = document.createElement('div');
        waiting.className = 'player-card-line';
        waiting.textContent = Game.manualCards(state)
          ? 'Waiting for the player to type their card numbers.'
          : 'No cards yet.';
        wrap.appendChild(waiting);
      }
      cards.forEach(function (entry) {
        var line = document.createElement('div');
        line.className = 'player-card-line';
        line.textContent =
          entry.card.label +
          ' \u00b7 ' +
          entry.status.matched +
          '/' +
          entry.status.required +
          (entry.status.complete ? ' \u00b7 BINGO' : '');
        if (entry.status.complete) line.classList.add('is-complete');
        wrap.appendChild(line);
      });

      els.playersList.appendChild(wrap);
    });
  }

  function emptyRow(text) {
    var empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = text;
    return empty;
  }

  function onPlayersClick(event) {
    var accept = event.target.closest('[data-accept-player]');
    var reject = event.target.closest('[data-reject-player]');
    var remove = event.target.closest('[data-remove-player]');

    if (accept) {
      var accepted = Game.acceptPlayer(state, accept.dataset.acceptPlayer);
      if (!accepted.ok) return warn(accepted.message);
      persist();
      publishPlayer(accepted.player);
      window.BingoLive.Sync.hostSubscribePlayer(accepted.player.id, handleCardSubmission);
      renderPlayers();
      renderWinnerCards();
      showToast(
        Game.manualCards(state)
          ? accepted.player.name + ' can play now. Ask them to type their card numbers.'
          : accepted.player.name + ' can play now.',
        'ok'
      );
      return;
    }
    if (reject) {
      var rejected = Game.rejectPlayer(state, reject.dataset.rejectPlayer);
      persist();
      if (rejected.ok) publishPlayer(rejected.player);
      renderPlayers();
      showToast('Request rejected.', 'ok');
      return;
    }
    if (remove) {
      clearPlayerChannel(remove.dataset.removePlayer);
      Game.removePlayer(state, remove.dataset.removePlayer);
      persist();
      renderPlayers();
      renderWinnerCards();
    }
  }

  function resetPlayers() {
    if (!(state.players || []).length) return warn('There are no players to remove.');
    askConfirm({
      title: 'Remove all players?',
      body: 'Every pending request and accepted card is removed. The called balls stay as they are.',
      confirmLabel: 'Remove players'
    }).then(function (confirmed) {
      if (!confirmed) return;
      (state.players || []).forEach(function (player) {
        clearPlayerChannel(player.id);
      });
      Game.resetPlayers(state);
      persist();
      renderPlayers();
      renderWinnerCards();
      showToast('All players removed.', 'ok');
    });
  }

  function handleJoinRequest(request) {
    var result = Game.addJoinRequest(state, request);
    if (!result.ok || result.repeated) return;
    persist();
    renderPlayers();
    showToast(result.player.name + ' wants to join. Open Players to accept.');
  }

  function maybeAutoDeclare() {
    var mode = Game.normaliseCardMode(state.cardMode);
    if (!mode.enabled || !mode.autoDeclare || state.winnerAnnounced) return;
    var winner = Game.winningPlayerCard(state);
    if (!winner) return;
    // A closed announcement keeps the last name and card, so the same card is
    // never declared twice in one game.
    if (state.winnerName === winner.playerName && state.winnerCard === winner.card.label) return;

    state.winnerName = winner.playerName;
    state.winnerCard = winner.card.label;
    state.winnerAnnounced = true;
    persist();
    renderPlayers();
    renderAnnouncement();
    openModal(els.modalAnnounce);
    showToast('BINGO! ' + winner.playerName + ' on ' + winner.card.label + '.', 'ok');
  }

  /* --------------------------------------------------------- winner cards */

  function renderWinnerCards() {
    if (!els.winnerCards) return;
    var accepted = (state.players || []).filter(function (player) {
      return player.status === 'accepted';
    });

    els.winnerCards.textContent = '';
    if (!accepted.length) {
      els.winnerCards.appendChild(
        emptyRow('No players have cards yet. Open Players, switch Card Mode on and accept a player.')
      );
      return;
    }

    accepted.forEach(function (player) {
      Game.playerProgress(state, player).forEach(function (entry) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'winner-card';
        button.dataset.playerId = player.id;
        button.dataset.cardId = entry.card.id;

        var head = document.createElement('span');
        head.className = 'winner-card__head';
        head.textContent =
          player.name +
          ' \u00b7 ' +
          entry.card.label +
          ' \u00b7 ' +
          entry.status.matched +
          '/' +
          entry.status.required;

        var grid = document.createElement('span');
        grid.className = 'winner-card__grid';
        var calledSet = Object.create(null);
        state.called.forEach(function (number) {
          calledSet[number] = true;
        });
        entry.card.numbers.forEach(function (number) {
          var cell = document.createElement('span');
          cell.className = 'winner-card__cell';
          cell.textContent = number ? String(number) : 'FREE';
          if (number && calledSet[number]) cell.classList.add('is-called');
          grid.appendChild(cell);
        });

        button.appendChild(head);
        button.appendChild(grid);
        if (entry.status.complete) button.classList.add('is-complete');
        els.winnerCards.appendChild(button);
      });
    });
  }

  function onWinnerCardsClick(event) {
    var button = event.target.closest('.winner-card');
    if (!button) return;
    checkRoomCard(button.dataset.playerId, button.dataset.cardId);
  }

  function checkRoomCard(playerId, cardId) {
    var player = (state.players || []).filter(function (entry) {
      return entry.id === playerId;
    })[0];
    if (!player) return;
    var card = (player.cards || []).filter(function (entry) {
      return entry.id === cardId;
    })[0];
    if (!card) return;

    els.btnAnnounceWinner.disabled = true;
    if (!state.locked) {
      els.winnerResult.textContent =
        'No pattern is locked yet. Start the game before validating a card.';
      els.winnerResult.classList.remove('is-valid');
      els.winnerResult.classList.add('is-invalid');
      return;
    }

    var status = Cards.cardStatus(card, state.called, state.pattern.mask, !!state.freeCenter);
    if (!status.complete) {
      var labels = status.missing.map(function (index) {
        return LETTERS[Math.floor(index / 5)] + (Math.floor(index / 5) + 1);
      });
      els.winnerResult.textContent =
        'Not a bingo yet \u2014 ' +
        status.missing.length +
        ' required position' +
        (status.missing.length === 1 ? '' : 's') +
        ' not called: ' +
        labels.join(', ') +
        '.';
      els.winnerResult.classList.add('is-invalid');
      els.winnerResult.classList.remove('is-valid');
      return;
    }

    els.winnerName.value = player.name;
    Game.setWinnerName(state, player.name);
    state.winnerCard = card.label;
    persist();
    els.btnAnnounceWinner.disabled = false;
    els.winnerResult.textContent =
      'Valid bingo \u2014 ' +
      player.name +
      ', ' +
      card.label +
      ': all ' +
      status.required +
      ' numbered positions are called.';
    els.winnerResult.classList.add('is-valid');
    els.winnerResult.classList.remove('is-invalid');
  }

  /* --------------------------------------------------------- photo check */

  function onCardPhotoChosen() {
    var file = els.cardPhotoInput.files && els.cardPhotoInput.files[0];
    if (!file) return;
    try {
      var url = URL.createObjectURL(file);
      els.cardPhoto.src = url;
      els.photoStage.hidden = false;
      photoMarks = new Array(Patterns.SIZE).fill(false);
      renderPhotoGrid();
      els.btnCheckPhoto.disabled = false;
      els.photoHint.textContent = 'Tap the daubed cells, then press Check photo.';
    } catch (error) {
      warn('The photo could not be opened.');
    }
  }

  function renderPhotoGrid() {
    if (!els.photoGrid) return;
    els.photoGrid.textContent = '';
    for (var index = 0; index < Patterns.SIZE; index++) {
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'photo-grid__cell';
      cell.dataset.index = String(index);
      cell.setAttribute('aria-pressed', 'false');
      cell.setAttribute(
        'aria-label',
        'Row ' + (Math.floor(index / 5) + 1) + ' column ' + LETTERS[Math.floor(index / 5)]
      );
      if (photoMarks[index]) {
        cell.classList.add('is-marked');
        cell.setAttribute('aria-pressed', 'true');
      }
      els.photoGrid.appendChild(cell);
    }
  }

  function onPhotoGridClick(event) {
    var cell = event.target.closest('.photo-grid__cell');
    if (!cell) return;
    var index = Number(cell.dataset.index);
    photoMarks[index] = !photoMarks[index];
    cell.classList.toggle('is-marked', photoMarks[index]);
    cell.setAttribute('aria-pressed', photoMarks[index] ? 'true' : 'false');
  }

  function checkPhoto() {
    var marked = photoMarks.filter(Boolean).length;
    if (!marked) {
      els.photoHint.textContent = 'Tap the daubed cells on the photo first.';
      return;
    }
    if (!state.locked) {
      els.winnerResult.textContent =
        'No pattern is locked yet. Start the game before checking a photo.';
      els.winnerResult.classList.remove('is-valid');
      els.winnerResult.classList.add('is-invalid');
      return;
    }

    var required = Game.requiredNumberedCells(state);
    var missing = required.filter(function (index) {
      return !photoMarks[index];
    });
    var extra = marked - (required.length - missing.length);

    if (missing.length) {
      els.winnerResult.textContent =
        'Photo check failed \u2014 ' +
        missing.length +
        ' required cell' +
        (missing.length === 1 ? '' : 's') +
        ' not daubed. Check the card again.';
      els.winnerResult.classList.add('is-invalid');
      els.winnerResult.classList.remove('is-valid');
      els.photoHint.textContent = missing.length + ' required cell(s) still missing.';
      return;
    }

    els.winnerResult.textContent =
      'Photo check passed \u2014 the daubed cells match the pattern shape. ' +
      (extra > 0 ? extra + ' extra daubed cell(s). ' : '') +
      'Enter the card numbers for a full number check.';
    els.winnerResult.classList.add('is-valid');
    els.winnerResult.classList.remove('is-invalid');
    els.photoHint.textContent = 'Shape matches. Numbers are checked by the typed card.';
  }

  function copyPlayerLink() {
    var value = els.playerLink.value;
    if (!value) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(function () {
        showToast('Player link copied.', 'ok');
      }).catch(function () {
        els.playerLink.select();
      });
    } else {
      els.playerLink.select();
    }
  }

  function onJoinRoleClick(event) {
    var button = event.target.closest('[data-join-role]');
    if (!button) return;
    joinRole = button.dataset.joinRole;
    Array.prototype.forEach.call(els.joinRole.querySelectorAll('[data-join-role]'), function (entry) {
      entry.setAttribute('aria-pressed', entry.dataset.joinRole === joinRole ? 'true' : 'false');
    });
    var isPlayer = joinRole === 'player';
    els.joinName.hidden = !isPlayer;
    els.joinNameLabel.hidden = !isPlayer;
    els.joinHint.textContent = isPlayer
      ? 'The host must accept you before your cards appear.'
      : 'Ask the host for the room code, or scan their QR code.';
  }

  function handleSpectatorAnnouncement() {
    if (!state) return;
    var announced = !!state.winnerAnnounced;
    if (announced && !lastAnnouncedState) {
      renderAnnouncement();
      openModal(els.modalAnnounce);
    } else if (!announced && lastAnnouncedState) {
      closeModal(els.modalAnnounce);
    }
    lastAnnouncedState = announced;
  }

  function syncSettingsControls() {
    els.soundToggle.checked = !!state.prefs.sound;
    els.speechToggle.checked = !!state.prefs.speech;
    if (!('speechSynthesis' in window)) els.speechToggle.disabled = true;
  }

  /* ------------------------------------------------------- presentation UX */

  function applyPresentation(on) {
    state.prefs.presentation = !!on;
    document.body.classList.toggle('is-presentation', !!on);
    els.btnPresentation.textContent = on ? 'Operator Mode' : 'Presentation Mode';
    els.btnPresentation.setAttribute('aria-pressed', on ? 'true' : 'false');
    window.setTimeout(renderBoard, 0);
  }

  function toggleFullscreen() {
    var root = document.documentElement;
    if (!root.requestFullscreen || !document.exitFullscreen) {
      return warn('Fullscreen is not available in this browser. The dashboard still works.');
    }
    var action = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen();
    Promise.resolve(action)
      .then(applyFullscreenState)
      .catch(function () {
        warn('Fullscreen was blocked by the browser. Use F11 or the browser menu instead.');
      });
  }

  function applyFullscreenState() {
    var active = !!document.fullscreenElement;
    els.btnFullscreen.setAttribute('aria-pressed', active ? 'true' : 'false');
    els.btnFullscreen.textContent = active ? 'Exit Fullscreen' : 'Fullscreen';
  }

  /* -------------------------------------------------------------- shortcuts */

  function comboFromEvent(event) {
    if (['Control', 'Shift', 'Alt', 'Meta'].indexOf(event.key) !== -1) return null;
    var parts = [];
    if (event.ctrlKey || event.metaKey) parts.push('ctrl');
    if (event.altKey) parts.push('alt');
    if (event.shiftKey) parts.push('shift');

    var key = event.key;
    var base;
    if (key === ' ' || key === 'Spacebar') base = 'space';
    else if (key === 'Enter') base = 'enter';
    else if (key === 'Escape') base = 'escape';
    else if (key === 'Tab') base = 'tab';
    else if (key === 'Backspace') base = 'backspace';
    else if (key === 'Delete') base = 'delete';
    else base = String(key).toLowerCase();

    parts.push(base);
    return parts.join('+');
  }

  function formatCombo(combo) {
    if (!combo) return '—';
    return combo
      .split('+')
      .map(function (part) {
        if (part === 'ctrl') return 'Ctrl';
        if (part === 'alt') return 'Alt';
        if (part === 'shift') return 'Shift';
        if (KEY_LABELS[part]) return KEY_LABELS[part];
        return part.toUpperCase();
      })
      .join(' + ');
  }

  function isTypingTarget(target) {
    if (!target || !target.tagName) return false;
    var tag = target.tagName;
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target.isContentEditable === true
    );
  }

  function onKeydown(event) {
    if (capturingAction) {
      event.preventDefault();
      if (event.key === 'Escape') {
        capturingAction = null;
        buildShortcutList();
        return;
      }
      var captured = comboFromEvent(event);
      if (!captured) return;
      var conflict = null;
      Object.keys(state.prefs.shortcuts).forEach(function (actionId) {
        if (actionId !== capturingAction && state.prefs.shortcuts[actionId] === captured) {
          conflict = actionId;
        }
      });
      if (conflict) {
        var conflictLabel = Game.SHORTCUT_ACTIONS.filter(function (action) {
          return action.id === conflict;
        })[0];
        warn(formatCombo(captured) + ' is already used for ' + (conflictLabel ? conflictLabel.label : conflict) + '.');
        return;
      }
      state.prefs.shortcuts[capturingAction] = captured;
      capturingAction = null;
      persist();
      buildShortcutList();
      showToast('Shortcut set to ' + formatCombo(captured) + '.', 'ok');
      return;
    }

    var modal = openModalElement();
    if (modal) {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (modal === els.modalConfirm) settleConfirm(false);
        closeModal(modal);
        return;
      }
      if (event.key === 'Tab') {
        trapFocus(event, modal);
        return;
      }
      return;
    }

    if (isTypingTarget(event.target)) return;

    if (SPECTATOR) {
      var specCombo = comboFromEvent(event);
      if (!specCombo) return;
      var specShortcuts = state.prefs.shortcuts;
      if (specCombo === specShortcuts.fullscreen) {
        event.preventDefault();
        toggleFullscreen();
      } else if (specCombo === specShortcuts.presentation) {
        event.preventDefault();
        applyPresentation(!state.prefs.presentation);
      }
      return;
    }

    var combo = comboFromEvent(event);
    if (!combo) return;
    var shortcuts = state.prefs.shortcuts;

    // A focused button keeps its native Enter activation so a manual call never fires twice.
    // Space is different: drawing always wins, even from a focused dashboard button, and the
    // native click is suppressed below. Typing targets and open dialogs already returned above.
    if (
      event.target &&
      event.target.tagName === 'BUTTON' &&
      combo === shortcuts.manualCall
    ) {
      return;
    }

    if (combo === shortcuts.nextBall) {
      // Always take Space, even when a dashboard button has focus.
      event.preventDefault();
      if (state.mode !== 'auto') return;
      drawNextBall();
    } else if (combo === shortcuts.manualCall) {
      if (state.mode !== 'manual') return;
      if (els.manualNumber.value.trim() === '') {
        els.manualNumber.focus();
        return;
      }
      event.preventDefault();
      submitManualNumber();
    } else if (combo === shortcuts.undo) {
      event.preventDefault();
      undoCall();
    } else if (combo === shortcuts.fullscreen) {
      event.preventDefault();
      toggleFullscreen();
    } else if (combo === shortcuts.presentation) {
      event.preventDefault();
      applyPresentation(!state.prefs.presentation);
      persist();
    }
  }

  function trapFocus(event, modal) {
    var focusable = Array.prototype.slice
      .call(
        modal.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), [href]'
        )
      )
      .filter(function (element) {
        return element.offsetParent !== null;
      });
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------------------------------------- utilities */

  function persist() {
    if (SPECTATOR) return;
    var result = Storage.save(state);
    if (!result.ok && result.warning) showBanner(result.warning);
    publishState();
  }

  function showBanner(message) {
    if (!message) return;
    els.storageBanner.textContent = message;
    els.storageBanner.hidden = false;
    document.body.classList.add('has-banner');
  }

  function showToast(message, tone) {
    if (!message) return;
    els.toast.textContent = message;
    els.toast.dataset.tone = tone === 'ok' ? 'ok' : 'error';
    els.toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.hidden = true;
    }, 3400);
  }

  function warn(message) {
    showToast(message);
  }

  function playCallSound() {
    if (!state.prefs.sound) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioContext = audioContext || new Ctx();
      if (audioContext.state === 'suspended') audioContext.resume();
      var now = audioContext.currentTime;
      var osc = audioContext.createOscillator();
      var gain = audioContext.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.14);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(gain);
      gain.connect(audioContext.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch (error) {
      /* Sound is optional. */
    }
  }

  function announce(text) {
    if (!state.prefs.speech) return;
    if (!('speechSynthesis' in window)) return;
    try {
      var utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95;
      utterance.pitch = 1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      /* Speech is optional. */
    }
  }

  function download(filename, content, type) {
    try {
      var blob = new Blob([content], { type: type });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1200);
      showToast('Downloaded ' + filename, 'ok');
    } catch (error) {
      warn('The browser blocked the download.');
    }
  }

  function exportJson() {
    var payload = {
      app: 'BINGO LIVE',
      schemaVersion: state.version,
      exportedAt: new Date().toISOString(),
      game: Game.summary(state),
      history: state.called.map(function (number, index) {
        return {
          call: index + 1,
          letter: Patterns.letterForNumber(number),
          number: number
        };
      })
    };
    download(
      'bingo-live-game-' + state.gameNumber + '.json',
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  }

  function exportCsv() {
    var lines = ['call,letter,number'];
    state.called.forEach(function (number, index) {
      lines.push(index + 1 + ',' + Patterns.letterForNumber(number) + ',' + number);
    });
    download('bingo-live-game-' + state.gameNumber + '.csv', lines.join('\n'), 'text/csv');
  }

  var api = {
    getState: function () {
      return state;
    },
    renderAll: renderAll
  };
  Live.app = api;
})();
