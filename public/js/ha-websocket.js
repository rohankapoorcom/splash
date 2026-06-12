'use strict';

var HAWebSocket = (function () {
  var WS_PATH = '/api/ws';
  var _ws = null;
  var _msgId = 1;
  var _authenticated = false;
  var _resultCallbacks = {};
  var _subscriptionCallbacks = {};
  var _stateListeners = [];
  var _connectionListeners = [];
  var _reconnectDelay = 1000;
  var _reconnectTimer = null;
  var _pingTimer = null;
  var _entityFilter = null;
  var _lastRxAt = 0;
  var _PING_INTERVAL_MS = 30000;
  var _STALE_MS = 90000;

  function _nextId() {
    return _msgId++;
  }

  function _send(msg) {
    if (_ws && _ws.readyState === WebSocket.OPEN) {
      _ws.send(JSON.stringify(msg));
    }
  }

  function _notifyConnection(state) {
    for (var i = 0; i < _connectionListeners.length; i++) {
      try { _connectionListeners[i](state); } catch (e) { /* ignore */ }
    }
  }

  function _notifyState(entityId, newState) {
    for (var i = 0; i < _stateListeners.length; i++) {
      try { _stateListeners[i](entityId, newState); } catch (e) { /* ignore */ }
    }
  }

  function _touchRx() {
    _lastRxAt = Date.now();
  }

  function _isStale() {
    return _authenticated && _lastRxAt && (Date.now() - _lastRxAt > _STALE_MS);
  }

  function _dropSocket() {
    if (!_ws) return;
    try { _ws.close(); } catch (e) { /* ignore */ }
  }

  function _resumeConnectionCheck() {
    if (_isStale()) {
      _dropSocket();
      return;
    }
    if (!_authenticated || !_ws || _ws.readyState !== WebSocket.OPEN) {
      if (_reconnectTimer) {
        clearTimeout(_reconnectTimer);
        _reconnectTimer = null;
      }
      _reconnectDelay = 1000;
      _connect();
    }
  }

  function _startPing() {
    _stopPing();
    _pingTimer = setInterval(function () {
      if (!_ws || _ws.readyState !== WebSocket.OPEN) return;
      if (_isStale()) {
        _dropSocket();
        return;
      }
      _send({ id: _nextId(), type: 'ping' });
    }, _PING_INTERVAL_MS);
  }

  function _stopPing() {
    if (_pingTimer) {
      clearInterval(_pingTimer);
      _pingTimer = null;
    }
  }

  function _scheduleReconnect() {
    _stopPing();
    if (_reconnectTimer) return;
    _notifyConnection('reconnecting');
    _reconnectTimer = setTimeout(function () {
      _reconnectTimer = null;
      _connect();
    }, _reconnectDelay);
    _reconnectDelay = Math.min(_reconnectDelay * 2, 30000);
  }

  function _handleMessage(event) {
    _touchRx();
    var msg;
    try { msg = JSON.parse(event.data); } catch (e) { return; }

    switch (msg.type) {
      case 'auth_required':
        // Token is rewritten server-side by the proxy; frontend sends a
        // placeholder so the HA WS state machine still advances.
        _send({ type: 'auth', access_token: '' });
        break;

      case 'auth_ok':
        _authenticated = true;
        _reconnectDelay = 1000;
        _touchRx();
        _notifyConnection('connected');
        _startPing();
        _onConnected();
        break;

      case 'auth_invalid':
        console.error('HA auth failed:', msg.message);
        _notifyConnection('auth_failed');
        break;

      case 'result':
        if (_resultCallbacks[msg.id]) {
          _resultCallbacks[msg.id](msg);
          delete _resultCallbacks[msg.id];
        }
        break;

      case 'event':
        if (_subscriptionCallbacks[msg.id]) {
          _subscriptionCallbacks[msg.id](msg);
        }
        break;

      case 'pong':
        break;
    }
  }

  function _onConnected() {
    getStates(function (states) {
      if (!states) return;
      for (var i = 0; i < states.length; i++) {
        var s = states[i];
        if (!_entityFilter || _entityFilter[s.entity_id]) {
          _notifyState(s.entity_id, s);
        }
      }
    });

    subscribeStateChanges();
  }

  function _connect() {
    if (_ws) {
      try { _ws.close(); } catch (e) { /* ignore */ }
    }

    _authenticated = false;
    _notifyConnection('connecting');

    try {
      var wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      _ws = new WebSocket(wsProto + '//' + location.host + WS_PATH);
    } catch (e) {
      console.error('WebSocket creation failed:', e);
      _scheduleReconnect();
      return;
    }

    _ws.onmessage = _handleMessage;

    _ws.onclose = function () {
      _authenticated = false;
      _scheduleReconnect();
    };

    _ws.onerror = function () {
      // onclose will fire after this
    };
  }

  function init(entityList) {
    if (entityList) {
      _entityFilter = {};
      for (var i = 0; i < entityList.length; i++) {
        _entityFilter[entityList[i]] = true;
      }
    }

    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') _resumeConnectionCheck();
      });
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('online', _resumeConnectionCheck);
    }

    _connect();
  }

  function getStates(callback) {
    var id = _nextId();
    _resultCallbacks[id] = function (msg) {
      if (msg.success) {
        callback(msg.result);
      } else {
        console.error('get_states failed:', msg);
        callback(null);
      }
    };
    _send({ id: id, type: 'get_states' });
  }

  function subscribeStateChanges() {
    var id = _nextId();
    _subscriptionCallbacks[id] = function (msg) {
      if (msg.event && msg.event.data) {
        var data = msg.event.data;
        var entityId = data.entity_id;
        if (!_entityFilter || _entityFilter[entityId]) {
          _notifyState(entityId, data.new_state);
        }
      }
    };
    _send({ id: id, type: 'subscribe_events', event_type: 'state_changed' });
  }

  function subscribeForecast(entityId, forecastType, callback) {
    var id = _nextId();
    _subscriptionCallbacks[id] = function (msg) {
      if (msg.event) {
        callback(msg.event);
      }
    };
    _send({
      id: id,
      type: 'weather/subscribe_forecast',
      entity_id: entityId,
      forecast_type: forecastType || 'daily',
    });
  }

  function callService(domain, service, data, target) {
    var id = _nextId();
    var msg = { id: id, type: 'call_service', domain: domain, service: service };
    if (data) msg.service_data = data;
    if (target) msg.target = target;
    _send(msg);
  }

  function onStateChange(callback) {
    _stateListeners.push(callback);
  }

  function onConnection(callback) {
    _connectionListeners.push(callback);
  }

  function isConnected() {
    return _authenticated && _ws && _ws.readyState === WebSocket.OPEN;
  }

  return {
    init: init,
    getStates: getStates,
    subscribeForecast: subscribeForecast,
    callService: callService,
    onStateChange: onStateChange,
    onConnection: onConnection,
    isConnected: isConnected,
  };
})();
