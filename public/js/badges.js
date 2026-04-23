'use strict';

var Badges = (function () {
  function formatTemperature(s) {
    var unit = (s.attributes && s.attributes.unit_of_measurement) || '°F';
    var cleanUnit = unit.replace('°', '');
    var val = s.state;
    if (val === 'unknown' || val === 'unavailable' || val == null) return '--';
    var num = parseFloat(val);
    if (!isNaN(num)) val = Math.round(num).toString();
    return val + ' °' + cleanUnit;
  }

  function formatDoor(s) {
    if (s.state === 'on') return 'Open';
    if (s.state === 'off') return 'Closed';
    return '--';
  }

  function formatPercentish(s) {
    var unit = (s.attributes && s.attributes.unit_of_measurement) || '%';
    var val = s.state;
    if (val === 'unknown' || val === 'unavailable' || val == null) return '--';
    var num = parseFloat(val);
    if (!isNaN(num)) val = Math.round(num).toString();
    return val + unit;
  }

  var ENTITIES = {
    'sensor.fridge_sensor_temperature': { format: formatTemperature },
    'sensor.freezer_sensor_temperature_2': { format: formatTemperature },
    'binary_sensor.family_hub_cooler_door': { format: formatDoor, door: true },
    'binary_sensor.family_hub_freezer_door': { format: formatDoor, door: true },
    'sensor.family_hub_water_filter_remaining': { format: formatPercentish },
  };

  function _renderStaticIcons() {
    var iconHosts = document.querySelectorAll('[data-icon]');
    for (var i = 0; i < iconHosts.length; i++) {
      var host = iconHosts[i];
      Icons.renderIcon(host.getAttribute('data-icon'), host, 'badge-static-svg');
    }
  }

  function _renderDoorIcon(entityId, state) {
    var slot = document.querySelector('.badge-icon-slot[data-door-for="' + entityId + '"]');
    if (!slot) return;
    var iconName = state && state.state === 'on' ? 'mdi:door-open' : 'mdi:door-closed';
    Icons.renderIcon(iconName, slot, 'badge-door-svg');
    var badge = slot.parentElement;
    if (badge) {
      if (state && state.state === 'on') badge.classList.add('door-open');
      else badge.classList.remove('door-open');
    }
  }

  function init() {
    _renderStaticIcons();

    var doorEntities = Object.keys(ENTITIES).filter(function (id) {
      return ENTITIES[id].door;
    });
    for (var i = 0; i < doorEntities.length; i++) {
      _renderDoorIcon(doorEntities[i], null);
    }

    HAWebSocket.onStateChange(function (entityId, state) {
      var cfg = ENTITIES[entityId];
      if (!cfg) return;
      var valEls = document.querySelectorAll('.badge-value[data-entity="' + entityId + '"]');
      for (var i = 0; i < valEls.length; i++) {
        valEls[i].textContent = cfg.format(state);
      }
      if (cfg.door) _renderDoorIcon(entityId, state);
    });
  }

  function getEntities() {
    return Object.keys(ENTITIES);
  }

  return { init: init, getEntities: getEntities };
})();
