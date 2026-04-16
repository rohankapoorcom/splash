'use strict';

(function () {
  var statusEl = document.getElementById('connection-status');
  var _statusTimer = null;

  function showStatus(text, cssClass) {
    statusEl.textContent = text;
    statusEl.className = cssClass || '';
    if (_statusTimer) clearTimeout(_statusTimer);
    if (cssClass === 'connected') {
      _statusTimer = setTimeout(function () {
        statusEl.classList.add('hidden');
      }, 2000);
    }
  }

  function collectEntities() {
    var entities = [];
    var modules = [Badges, Weather, Lights, Shades, LabelPrinter, MediaPlayer, Timer];
    for (var i = 0; i < modules.length; i++) {
      if (modules[i].getEntities) {
        entities = entities.concat(modules[i].getEntities());
      }
    }
    return entities;
  }

  function boot(config) {
    var entities = collectEntities();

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

    Clock.init();
    Badges.init();
    Weather.init();
    Lights.init();
    Shades.init();
    LabelPrinter.init();
    MediaPlayer.init(config.haUrl);
    Timer.init();

    HAWebSocket.init(config, entities);
  }

  fetch('/api/config')
    .then(function (res) { return res.json(); })
    .then(function (config) { boot(config); })
    .catch(function (err) {
      console.error('Failed to load config:', err);
      showStatus('Failed to load configuration', '');
    });
})();
