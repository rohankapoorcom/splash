'use strict';

var Shades = (function () {
  var _entitySet = {};

  // Mirrors HA frontend's coverIcon: device-class + open-state pair to MDI icon.
  // Source: home-assistant/frontend src/data/cover.ts
  var COVER_ICONS = {
    'shade':   { open: 'mdi:roller-shade',       closed: 'mdi:roller-shade-closed' },
    'blind':   { open: 'mdi:blinds-open',        closed: 'mdi:blinds' },
    'shutter': { open: 'mdi:window-shutter-open', closed: 'mdi:window-shutter' },
    'garage':  { open: 'mdi:garage-open',        closed: 'mdi:garage' },
    'window':  { open: 'mdi:window-open',        closed: 'mdi:window-closed' },
    'awning':  { open: 'mdi:awning',             closed: 'mdi:awning-outline' },
    'curtain': { open: 'mdi:curtains',           closed: 'mdi:curtains-closed' },
    'door':    { open: 'mdi:door-open',          closed: 'mdi:door-closed' },
    'gate':    { open: 'mdi:gate-open',          closed: 'mdi:gate' },
    'damper':  { open: 'mdi:circle',             closed: 'mdi:circle-slice-8' },
  };
  var COVER_DEFAULT = { open: 'mdi:window-shutter-open', closed: 'mdi:window-shutter' };

  function _coverIcon(state) {
    var attrs = state.attributes || {};
    var deviceClass = attrs.device_class;
    var isOpen = state.state === 'open' || state.state === 'opening';
    var key = isOpen ? 'open' : 'closed';
    var entry = (deviceClass && COVER_ICONS[deviceClass]) || COVER_DEFAULT;
    return entry[key];
  }

  function _discoverTiles() {
    var tiles = document.querySelectorAll('.tile.tile-cover[data-entity]');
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
      var buttons = tile.querySelectorAll('.cover-btn');
      buttons.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var action = btn.getAttribute('data-action');
          if (action) {
            HAWebSocket.callService('cover', action, null, { entity_id: entityId });
          }
        });
      });
    });

    HAWebSocket.onStateChange(function (entityId, state) {
      if (!_entitySet[entityId]) return;
      _update(entityId, state);
    });
  }

  function _update(entityId, state) {
    var tile = document.querySelector('.tile.tile-cover[data-entity="' + entityId + '"]');
    if (!tile) return;

    var stateEl = tile.querySelector('.tile-state');
    var buttons = tile.querySelectorAll('.cover-btn');
    var isUnavailable = state.state === 'unavailable';

    tile.classList.toggle('unavailable', isUnavailable);
    tile.classList.toggle('active', state.state === 'open');

    var stateText = state.state.charAt(0).toUpperCase() + state.state.slice(1);
    if (stateEl) stateEl.textContent = stateText;

    // HA reports state === 'open' for any current_position > 0, so prefer the
    // numeric position when present to distinguish fully-open from partially-open.
    var attrs = state.attributes || {};
    var pos = attrs.current_position;
    var hasPos = typeof pos === 'number';
    var isFullyOpen = hasPos ? pos >= 100 : state.state === 'open';
    var isFullyClosed = hasPos ? pos <= 0 : state.state === 'closed';

    buttons.forEach(function (btn) {
      if (isUnavailable) {
        btn.disabled = true;
        return;
      }
      var action = btn.getAttribute('data-action');
      if (action === 'open_cover') {
        btn.disabled = isFullyOpen;
      } else if (action === 'close_cover') {
        btn.disabled = isFullyClosed;
      } else {
        btn.disabled = false;
      }
    });

    var iconWrap = tile.querySelector('.tile-icon-wrap');
    var customIcon = state.attributes && state.attributes.icon;
    var icon = customIcon || _coverIcon(state);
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
