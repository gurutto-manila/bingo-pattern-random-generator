/*!
 * BINGO LIVE — real-time spectator sync.
 * Uses a vendored MQTT client over public WebSocket brokers. No backend,
 * no account, no API keys. Host publishes state; spectators subscribe.
 * Works in the browser and (for its pure helpers) in Node tests.
 */
(function (global) {
  'use strict';

  var BROKERS = [
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://broker.emqx.io:8084/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];

  var Live = global.BingoLive = global.BingoLive || {};
  var mqttFactory = null;
  var mqttLoading = null;

  function loadMqtt() {
    if (mqttFactory) return Promise.resolve(mqttFactory);
    if (mqttLoading) return mqttLoading;
    mqttLoading = import('../vendor/mqtt.esm.js')
      .then(function (mod) {
        mqttFactory = (mod && (mod.default || mod)) || null;
        if (!mqttFactory || typeof mqttFactory.connect !== 'function') {
          throw new Error('MQTT client unavailable');
        }
        return mqttFactory;
      })
      .catch(function (error) {
        mqttLoading = null;
        throw error;
      });
    return mqttLoading;
  }

  function createRoomCode() {
    var bytes = new Uint8Array(6);
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      global.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    var code = '';
    for (var j = 0; j < bytes.length; j++) {
      code += bytes[j].toString(16).padStart(2, '0');
    }
    return code;
  }

  function topicFor(roomCode) {
    return 'bingo-live/' + String(roomCode) + '/state';
  }

  function joinTopicFor(roomCode) {
    return 'bingo-live/' + String(roomCode) + '/join';
  }

  function playerTopicFor(roomCode, playerId) {
    return 'bingo-live/' + String(roomCode) + '/player/' + String(playerId);
  }

  function isPlayerSearch(search) {
    search = search || (global.location ? global.location.search : '');
    try {
      return !!new URLSearchParams(search).get('player');
    } catch (error) {
      return false;
    }
  }

  function playerRoomCode(search) {
    search = search || (global.location ? global.location.search : '');
    try {
      return new URLSearchParams(search).get('player') || '';
    } catch (error) {
      return '';
    }
  }

  function isSpectatorSearch(search) {
    search = search || (global.location ? global.location.search : '');
    try {
      var params = new URLSearchParams(search);
      return !!(params.get('spectate') || params.get('room') || params.get('live'));
    } catch (error) {
      return false;
    }
  }

  function spectatorRoomCode(search) {
    search = search || (global.location ? global.location.search : '');
    try {
      var params = new URLSearchParams(search);
      return params.get('spectate') || params.get('room') || params.get('live') || '';
    } catch (error) {
      return '';
    }
  }

  function connectBroker(onReady, onError) {
    loadMqtt()
      .then(function (mqtt) {
        var index = 0;
        var settled = false;
        function tryNext() {
          if (settled) return;
          if (index >= BROKERS.length) {
            if (typeof onError === 'function') onError(new Error('No broker available'));
            return;
          }
          var url = BROKERS[index++];
          var client = null;
          try {
            client = mqtt.connect(url, {
              connectTimeout: 8000,
              reconnectPeriod: 3000,
              keepalive: 30
            });
          } catch (error) {
            tryNext();
            return;
          }
          var timer = setTimeout(function () {
            if (settled) return;
            settled = true;
            try { client.end(true); } catch (e) { /* ignore */ }
            tryNext();
          }, 9000);
          client.on('connect', function () {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (typeof onReady === 'function') onReady(client, url);
          });
          client.on('error', function () {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try { client.end(true); } catch (e) { /* ignore */ }
            tryNext();
          });
        }
        tryNext();
      })
      .catch(function (error) {
        if (typeof onError === 'function') onError(error);
      });
  }

  function safeParse(payload) {
    try {
      var text = typeof payload === 'string' ? payload : (payload && payload.toString ? payload.toString() : '');
      return JSON.parse(text);
    } catch (error) {
      return null;
    }
  }

  var hostClient = null;
  var hostRoom = null;
  var hostStatusCallback = null;

  function hostStart(roomCode, onStatus) {
    hostRoom = roomCode;
    hostStatusCallback = typeof onStatus === 'function' ? onStatus : null;
    connectBroker(function (client) {
      hostClient = client;
      client.on('close', function () {
        if (hostStatusCallback) hostStatusCallback('disconnected');
      });
      client.on('reconnect', function () {
        if (hostStatusCallback) hostStatusCallback('reconnecting');
      });
      if (hostStatusCallback) hostStatusCallback('connected');
    }, function (error) {
      hostClient = null;
      if (hostStatusCallback) hostStatusCallback('error');
    });
  }

  function hostPublish(state) {
    if (!hostClient || !hostRoom) return false;
    try {
      hostClient.publish(topicFor(hostRoom), JSON.stringify(state), {
        retain: true,
        qos: 1
      });
      return true;
    } catch (error) {
      return false;
    }
  }

  var hostJoinsBound = false;

  function hostPublishPlayer(playerId, payload) {
    if (!hostClient || !hostRoom || !playerId) return false;
    try {
      hostClient.publish(playerTopicFor(hostRoom, playerId), JSON.stringify(payload), {
        retain: true,
        qos: 1
      });
      return true;
    } catch (error) {
      return false;
    }
  }

  function hostClearPlayer(playerId) {
    if (!hostClient || !hostRoom || !playerId) return false;
    try {
      hostClient.publish(playerTopicFor(hostRoom, playerId), '', {
        retain: true,
        qos: 1
      });
      return true;
    } catch (error) {
      return false;
    }
  }

  function hostSubscribeJoins(onJoin) {
    if (!hostClient || !hostRoom || typeof onJoin !== 'function') return false;
    var topic = joinTopicFor(hostRoom);
    try {
      hostClient.subscribe(topic, { qos: 0 });
      if (hostJoinsBound) return true;
      hostJoinsBound = true;
      hostClient.on('message', function (messageTopic, payload) {
        if (messageTopic !== topic) return;
        var request = safeParse(payload);
        if (request && request.type === 'join') onJoin(request);
      });
      return true;
    } catch (error) {
      return false;
    }
  }

  var hostPlayerTopics = Object.create(null);

  /**
   * Listen for the physical card numbers a player types. The host already
   * publishes on this topic, so only messages with type "card" are used.
   */
  function hostSubscribePlayer(playerId, onCard) {
    if (!hostClient || !hostRoom || !playerId) return false;
    var topic = playerTopicFor(hostRoom, playerId);
    if (hostPlayerTopics[topic]) return true;
    try {
      hostPlayerTopics[topic] = true;
      hostClient.subscribe(topic, { qos: 0 });
      hostClient.on('message', function (messageTopic, payload) {
        if (messageTopic !== topic) return;
        var parsed = safeParse(payload);
        if (parsed && parsed.type === 'card' && typeof onCard === 'function') {
          onCard(playerId, parsed);
        }
      });
      return true;
    } catch (error) {
      delete hostPlayerTopics[topic];
      return false;
    }
  }

  function hostStop() {
    hostPlayerTopics = Object.create(null);
    if (hostClient) {
      try { hostClient.end(true); } catch (error) { /* ignore */ }
    }
    hostClient = null;
    hostRoom = null;
    hostJoinsBound = false;
    if (hostStatusCallback) hostStatusCallback('stopped');
    hostStatusCallback = null;
  }

  function hostIsSharing() {
    return !!hostClient && !!hostRoom;
  }

  function hostRoomCode() {
    return hostRoom;
  }

  var spectatorClient = null;

  function spectate(roomCode, onState, onStatus) {
    var status = typeof onStatus === 'function' ? onStatus : function () {};
    connectBroker(function (client) {
      spectatorClient = client;
      client.subscribe(topicFor(roomCode), { qos: 1 }, function (error) {
        if (error) status('error');
        else status('subscribed');
      });
      client.on('message', function (topic, payload) {
        var parsed = safeParse(payload);
        if (parsed && typeof onState === 'function') onState(parsed);
      });
      client.on('close', function () { status('disconnected'); });
      client.on('reconnect', function () { status('reconnecting'); });
      status('connected');
    }, function (error) {
      spectatorClient = null;
      status('error');
    });
  }

  function spectateStop() {
    if (spectatorClient) {
      try { spectatorClient.end(true); } catch (error) { /* ignore */ }
    }
    spectatorClient = null;
  }

  /* ------------------------------------------------------------- players */

  var playerClient = null;
  var playerRoom = null;
  var playerProfile = null;
  var playerTimer = null;

  function playerSendJoin() {
    if (!playerClient || !playerRoom || !playerProfile) return false;
    try {
      playerClient.publish(
        joinTopicFor(playerRoom),
        JSON.stringify({ type: 'join', id: playerProfile.id, name: playerProfile.name }),
        { qos: 0, retain: false }
      );
      return true;
    } catch (error) {
      return false;
    }
  }

  function playerStart(roomCode, profile, onState, onOwn, onStatus) {
    playerRoom = roomCode;
    playerProfile = profile;
    var status = typeof onStatus === 'function' ? onStatus : function () {};
    var stateTopic = topicFor(roomCode);
    var ownTopic = playerTopicFor(roomCode, profile ? profile.id : '');
    connectBroker(function (client) {
      playerClient = client;
      client.subscribe(stateTopic, { qos: 1 });
      client.subscribe(ownTopic, { qos: 1 }, function (error) {
        status(error ? 'error' : 'subscribed');
      });
      client.on('message', function (topic, payload) {
        var parsed = safeParse(payload);
        if (!parsed) return;
        if (topic === ownTopic) {
          if (typeof onOwn === 'function') onOwn(parsed);
          return;
        }
        if (topic !== stateTopic) return;
        if (typeof onState === 'function') onState(parsed);
      });
      client.on('close', function () { status('disconnected'); });
      client.on('reconnect', function () { status('reconnecting'); });
      status('connected');
      playerSendJoin();
      clearInterval(playerTimer);
      playerTimer = setInterval(playerSendJoin, 5000);
    }, function () {
      status('error');
    });
  }

  function playerPublishCard(cards) {
    if (!playerClient || !playerRoom || !playerProfile) return false;
    try {
      playerClient.publish(
        playerTopicFor(playerRoom, playerProfile.id),
        JSON.stringify({ type: 'card', cards: Array.isArray(cards) ? cards : [] }),
        { qos: 1, retain: true }
      );
      return true;
    } catch (error) {
      return false;
    }
  }

  function playerStop() {
    clearInterval(playerTimer);
    playerTimer = null;
    if (playerClient) {
      try { playerClient.end(true); } catch (error) { /* ignore */ }
    }
    playerClient = null;
    playerRoom = null;
    playerProfile = null;
  }

  var api = {
    BROKERS: BROKERS,
    createRoomCode: createRoomCode,
    topicFor: topicFor,
    joinTopicFor: joinTopicFor,
    playerTopicFor: playerTopicFor,
    isSpectatorSearch: isSpectatorSearch,
    spectatorRoomCode: spectatorRoomCode,
    isPlayerSearch: isPlayerSearch,
    playerRoomCode: playerRoomCode,
    loadMqtt: loadMqtt,
    connectBroker: connectBroker,
    safeParse: safeParse,
    hostStart: hostStart,
    hostPublish: hostPublish,
    hostSubscribeJoins: hostSubscribeJoins,
    hostSubscribePlayer: hostSubscribePlayer,
    hostPublishPlayer: hostPublishPlayer,
    hostClearPlayer: hostClearPlayer,
    hostStop: hostStop,
    hostIsSharing: hostIsSharing,
    hostRoomCode: hostRoomCode,
    spectate: spectate,
    spectateStop: spectateStop,
    playerStart: playerStart,
    playerSendJoin: playerSendJoin,
    playerPublishCard: playerPublishCard,
    playerStop: playerStop
  };

  Live.Sync = api;

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
