'use strict';

(function () {
  var statusEl = document.getElementById('connection-status');
  var _statusTimer = null;

  function showStatus(text, cssClass) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.className = cssClass || '';
    if (_statusTimer) clearTimeout(_statusTimer);
    if (cssClass === 'connected') {
      _statusTimer = setTimeout(function () {
        statusEl.classList.add('hidden');
      }, 2000);
    }
  }

  function _has(selector) {
    return !!document.querySelector(selector);
  }

  function _initIfPresent(module, selector, arg) {
    if (!module || !module.init) return false;
    if (!_has(selector)) return false;
    if (arg !== undefined) module.init(arg);
    else module.init();
    return true;
  }

  function _collectEntities(activeModules) {
    var entities = [];
    for (var i = 0; i < activeModules.length; i++) {
      if (activeModules[i].getEntities) {
        entities = entities.concat(activeModules[i].getEntities());
      }
    }
    return entities;
  }

  function boot() {
    if (typeof Clock !== 'undefined' && _has('#clock-time')) Clock.init();

    var activeModules = [];

    if (typeof Badges !== 'undefined' && _has('.badge-value[data-entity], .badge-icon-slot[data-door-for]')) {
      Badges.init();
      activeModules.push(Badges);
    }
    if (typeof Weather !== 'undefined' && _has('#weather-card .weather-content')) {
      Weather.init();
      activeModules.push(Weather);
    }
    if (typeof Lights !== 'undefined' && _has('.tile.tile-light[data-entity]')) {
      Lights.init();
      activeModules.push(Lights);
    }
    if (typeof Shades !== 'undefined' && _has('.tile.tile-cover[data-entity]')) {
      Shades.init();
      activeModules.push(Shades);
    }
    if (typeof Fan !== 'undefined' && _has('.tile.tile-fan[data-entity]')) {
      Fan.init();
      activeModules.push(Fan);
    }
    if (typeof LabelPrinter !== 'undefined' && _has('#label-printer')) {
      LabelPrinter.init();
      activeModules.push(LabelPrinter);
    }
    if (typeof MediaPlayer !== 'undefined' && _has('#media-player .media-content')) {
      MediaPlayer.init('/api/ha-proxy');
      activeModules.push(MediaPlayer);
    }
    if (typeof Timer !== 'undefined' && _has('#timer-container')) {
      Timer.init();
      activeModules.push(Timer);
    }

    if (activeModules.length === 0) return;

    HAWebSocket.onConnection(function (state) {
      switch (state) {
        case 'connecting':
          showStatus('Connecting to Home Assistant...', '');
          break;
        case 'connected':
          showStatus('Connected', 'connected');
          break;
        case 'reconnecting':
          showStatus('Connection lost. Reconnecting...', '');
          break;
        case 'auth_failed':
          showStatus('Authentication failed. Check your token.', '');
          break;
      }
    });

    var entities = _collectEntities(activeModules);
    HAWebSocket.init(entities);
  }

  boot();
})();
