'use strict';

var Fan = (function () {
  var _entitySet = {};

  function _discoverTiles() {
    var tiles = document.querySelectorAll('.tile.tile-fan[data-entity]');
    var out = [];
    for (var i = 0; i < tiles.length; i++) {
      var tile = tiles[i];
      var entityId = tile.getAttribute('data-entity');
      if (!entityId) continue;
      out.push({ tile: tile, entityId: entityId });
      _entitySet[entityId] = true;
    }
    return out;
  }

  function init() {
    var tiles = _discoverTiles();

    tiles.forEach(function (t) {
      var tile = t.tile;
      var entityId = t.entityId;
      var body = tile.querySelector('.tile-body');
      var toggle = tile.querySelector('.tile-toggle-wrap');

      function fire(e) {
        if (tile.classList.contains('unavailable')) return;
        if (e) e.stopPropagation();
        HAWebSocket.callService('fan', 'toggle', null, { entity_id: entityId });
      }

      if (body) body.addEventListener('click', fire);
      if (toggle) toggle.addEventListener('click', fire);
    });

    HAWebSocket.onStateChange(function (entityId, state) {
      if (!_entitySet[entityId]) return;
      _update(entityId, state);
    });
  }

  function _update(entityId, state) {
    var tile = document.querySelector('.tile.tile-fan[data-entity="' + entityId + '"]');
    if (!tile) return;

    var stateEl = tile.querySelector('.tile-state');
    var attrs = state.attributes || {};
    var isOn = state.state === 'on';
    var isUnavailable = state.state === 'unavailable';

    tile.classList.toggle('active', isOn);
    tile.classList.toggle('unavailable', isUnavailable);

    if (stateEl) {
      if (isUnavailable) {
        stateEl.textContent = 'Unavailable';
      } else if (isOn) {
        if (typeof attrs.percentage === 'number') {
          stateEl.textContent = Math.round(attrs.percentage) + '%';
        } else {
          stateEl.textContent = 'On';
        }
      } else {
        stateEl.textContent = 'Off';
      }
    }

    var iconWrap = tile.querySelector('.tile-icon-wrap');
    var icon = attrs.icon;
    if (iconWrap) Icons.renderIcon(icon, iconWrap, 'tile-icon', entityId);
  }

  function getEntities() {
    var ids = [];
    for (var id in _entitySet) {
      if (Object.prototype.hasOwnProperty.call(_entitySet, id)) ids.push(id);
    }
    return ids;
  }

  return { init: init, getEntities: getEntities };
})();
