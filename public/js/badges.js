'use strict';

var Badges = (function () {
  var ENTITIES = {
    'sensor.weather_station_indoor_temperature': {
      format: function (s) {
        return s.state + ' °' + (s.attributes.unit_of_measurement || 'F').replace('°', '');
      },
    },
    'sensor.weather_station_indoor_humidity': {
      format: function (s) {
        return s.state + '%';
      },
    },
    'binary_sensor.kitchen_window_window_door_is_open': {
      format: function (s) {
        return s.state === 'on' ? 'Open' : 'Closed';
      },
    },
  };

  function init() {
    HAWebSocket.onStateChange(function (entityId, state) {
      if (!ENTITIES[entityId]) return;
      var el = document.querySelector('.badge-value[data-entity="' + entityId + '"]');
      if (el) {
        el.textContent = ENTITIES[entityId].format(state);
      }
    });
  }

  function getEntities() {
    return Object.keys(ENTITIES);
  }

  return { init: init, getEntities: getEntities };
})();
