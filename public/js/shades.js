'use strict';

var Shades = (function () {
  var ENTITY = 'cover.kitchen_shades';

  function init() {
    var tile = document.getElementById('tile-shades');
    if (!tile) return;

    var buttons = tile.querySelectorAll('.cover-btn');
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var action = btn.getAttribute('data-action');
        if (action) {
          HAWebSocket.callService('cover', action, null, { entity_id: ENTITY });
        }
      });
    });

    HAWebSocket.onStateChange(function (entityId, state) {
      if (entityId !== ENTITY) return;
      _update(state);
    });
  }

  function _update(state) {
    var tile = document.getElementById('tile-shades');
    if (!tile) return;

    var stateEl = tile.querySelector('.tile-state');
    var buttons = tile.querySelectorAll('.cover-btn');
    var isUnavailable = state.state === 'unavailable';

    tile.classList.toggle('unavailable', isUnavailable);
    tile.classList.toggle('active', state.state === 'open');

    var stateText = state.state.charAt(0).toUpperCase() + state.state.slice(1);
    stateEl.textContent = stateText;

    buttons.forEach(function (btn) {
      btn.disabled = isUnavailable;
    });

    var iconWrap = tile.querySelector('.tile-icon-wrap');
    var icon = state.attributes && state.attributes.icon;
    Icons.renderIcon(icon, iconWrap, 'tile-icon', ENTITY);
  }

  function getEntities() {
    return [ENTITY];
  }

  return { init: init, getEntities: getEntities };
})();
