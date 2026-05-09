'use strict';

var Badges = (function () {
  var FORMATTERS = {
    temperature: function (s) {
      var unit = (s.attributes && s.attributes.unit_of_measurement) || '°F';
      var cleanUnit = unit.replace('°', '');
      var val = s.state;
      if (val === 'unknown' || val === 'unavailable' || val == null) return '--';
      var num = parseFloat(val);
      if (!isNaN(num)) val = Math.round(num).toString();
      return val + ' °' + cleanUnit;
    },
    humidity: function (s) {
      var unit = (s.attributes && s.attributes.unit_of_measurement) || '%';
      var val = s.state;
      if (val === 'unknown' || val === 'unavailable' || val == null) return '--';
      var num = parseFloat(val);
      if (!isNaN(num)) val = Math.round(num).toString();
      return val + unit;
    },
    filter: function (s) {
      var unit = (s.attributes && s.attributes.unit_of_measurement) || '%';
      var val = s.state;
      if (val === 'unknown' || val === 'unavailable' || val == null) return '--';
      var num = parseFloat(val);
      if (!isNaN(num)) val = Math.round(num).toString();
      return val + unit;
    },
    door: function (s) {
      if (s.state === 'on') return 'Open';
      if (s.state === 'off') return 'Closed';
      return '--';
    },
  };

  var _entitySet = {};

  function _renderStaticIcons() {
    var iconHosts = document.querySelectorAll('[data-icon]');
    for (var i = 0; i < iconHosts.length; i++) {
      var host = iconHosts[i];
      Icons.renderIcon(host.getAttribute('data-icon'), host, 'badge-static-svg');
    }
  }

  function _renderDoorIcon(entityId, state) {
    var slots = document.querySelectorAll('.badge-icon-slot[data-door-for="' + entityId + '"]');
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      var iconName = state && state.state === 'on' ? 'mdi:door-open' : 'mdi:door-closed';
      Icons.renderIcon(iconName, slot, 'badge-door-svg');
      var badge = slot.parentElement;
      if (badge) {
        if (state && state.state === 'on') badge.classList.add('door-open');
        else badge.classList.remove('door-open');
      }
    }
  }

  function _discoverEntities() {
    _entitySet = {};
    var valueEls = document.querySelectorAll('.badge-value[data-entity][data-format]');
    for (var i = 0; i < valueEls.length; i++) {
      var entityId = valueEls[i].getAttribute('data-entity');
      if (entityId) _entitySet[entityId] = true;
    }
    var doorSlots = document.querySelectorAll('.badge-icon-slot[data-door-for]');
    for (var j = 0; j < doorSlots.length; j++) {
      var doorId = doorSlots[j].getAttribute('data-door-for');
      if (doorId) _entitySet[doorId] = true;
    }
  }

  function init() {
    _discoverEntities();
    _renderStaticIcons();

    var doorSlots = document.querySelectorAll('.badge-icon-slot[data-door-for]');
    for (var i = 0; i < doorSlots.length; i++) {
      _renderDoorIcon(doorSlots[i].getAttribute('data-door-for'), null);
    }

    HAWebSocket.onStateChange(function (entityId, state) {
      if (!_entitySet[entityId]) return;
      var valEls = document.querySelectorAll('.badge-value[data-entity="' + entityId + '"]');
      for (var k = 0; k < valEls.length; k++) {
        var fmt = valEls[k].getAttribute('data-format');
        var formatter = FORMATTERS[fmt];
        if (formatter) valEls[k].textContent = formatter(state);
      }
      _renderDoorIcon(entityId, state);
    });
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
