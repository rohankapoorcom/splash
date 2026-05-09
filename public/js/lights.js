'use strict';

var Lights = (function () {
  var _entitySet = {};
  var _debounceTimers = {};

  function _discoverTiles() {
    var tiles = document.querySelectorAll('.tile.tile-light[data-entity]');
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
      var slider = tile.querySelector('.brightness-slider');
      if (!body) return;

      body.addEventListener('click', function () {
        HAWebSocket.callService('light', 'toggle', null, { entity_id: entityId });
      });

      if (slider) {
        slider.addEventListener('input', function () {
          var val = parseInt(slider.value, 10);
          _updateSliderFill(tile, val);
          _debounce(entityId, function () {
            if (val === 0) {
              HAWebSocket.callService('light', 'turn_off', null, { entity_id: entityId });
            } else {
              HAWebSocket.callService('light', 'turn_on', { brightness: val }, { entity_id: entityId });
            }
          }, 100);
        });
      }
    });

    HAWebSocket.onStateChange(function (entityId, state) {
      if (!_entitySet[entityId]) return;
      _updateTile(entityId, state);
    });
  }

  function _updateTile(entityId, state) {
    var tile = document.querySelector('.tile.tile-light[data-entity="' + entityId + '"]');
    if (!tile) return;

    var stateEl = tile.querySelector('.tile-state');
    var slider = tile.querySelector('.brightness-slider');
    var isOn = state.state === 'on';
    var brightness = (state.attributes && state.attributes.brightness) || 0;

    tile.classList.toggle('active', isOn);
    tile.classList.toggle('unavailable', state.state === 'unavailable');

    if (state.state === 'unavailable') {
      stateEl.textContent = 'Unavailable';
    } else if (isOn) {
      var pct = Math.round((brightness / 255) * 100);
      stateEl.textContent = pct + '%';
    } else {
      stateEl.textContent = 'Off';
    }

    if (slider && slider !== document.activeElement) {
      slider.value = isOn ? brightness : 0;
    }

    _updateSliderFill(tile, isOn ? brightness : 0);

    var iconWrap = tile.querySelector('.tile-icon-wrap');
    var icon = state.attributes && state.attributes.icon;
    if (iconWrap) Icons.renderIcon(icon, iconWrap, 'tile-icon', entityId);
  }

  function _updateSliderFill(tile, val) {
    var fill = tile.querySelector('.tile-slider-fill');
    if (!fill) return;
    var max = 255;
    var pct = Math.round((val / max) * 100);
    fill.style.width = pct + '%';
  }

  function _debounce(key, fn, delay) {
    if (_debounceTimers[key]) clearTimeout(_debounceTimers[key]);
    _debounceTimers[key] = setTimeout(fn, delay);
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
