'use strict';

var Weather = (function () {
  var ENTITY = 'weather.local_weather';
  var SUN_ENTITY = 'sun.sun';
  var _container;
  var _forecastData = null;
  var _currentState = null;
  var _sunState = null;

  var ICONS_DAY = {
    'clear': 'day',
    'clear-night': 'night',
    'cloudy': 'cloudy',
    'fog': 'cloudy',
    'hail': 'rainy-7',
    'lightning': 'thunder',
    'lightning-rainy': 'thunder',
    'partlycloudy': 'cloudy-day-3',
    'pouring': 'rainy-6',
    'rainy': 'rainy-5',
    'snowy': 'snowy-6',
    'snowy-rainy': 'rainy-7',
    'sunny': 'day',
    'windy': 'cloudy',
    'windy-variant': 'cloudy-day-3',
    'exceptional': 'cloudy',
  };

  var ICONS_NIGHT = {
    'clear': 'night',
    'clear-night': 'night',
    'cloudy': 'cloudy',
    'fog': 'cloudy',
    'hail': 'rainy-7',
    'lightning': 'thunder',
    'lightning-rainy': 'thunder',
    'partlycloudy': 'cloudy-night-3',
    'pouring': 'rainy-6',
    'rainy': 'rainy-5',
    'snowy': 'snowy-6',
    'snowy-rainy': 'rainy-7',
    'sunny': 'night',
    'windy': 'cloudy',
    'windy-variant': 'cloudy-night-3',
    'exceptional': 'cloudy',
  };

  var DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  var SVG = {
    humidity: '<svg viewBox="0 0 24 24" class="wd-icon"><path d="M12,3.77L11.25,4.61C11.25,4.61 9.97,6.06 8.68,7.94C7.39,9.82 6,12.07 6,14.23A6,6 0 0,0 12,20.23A6,6 0 0,0 18,14.23C18,12.07 16.61,9.82 15.32,7.94C14.03,6.06 12.75,4.61 12.75,4.61L12,3.77Z"/></svg>',
    wind: '<svg viewBox="0 0 24 24" class="wd-icon"><path d="M4,10A1,1 0 0,1 3,9A1,1 0 0,1 4,8H12A2,2 0 0,0 14,6A2,2 0 0,0 12,4C11.45,4 10.95,4.22 10.59,4.59C10.2,5 9.56,5 9.17,4.59C8.78,4.2 8.78,3.56 9.17,3.17C9.9,2.45 10.9,2 12,2A4,4 0 0,1 16,6A4,4 0 0,1 12,10H4M19,12A1,1 0 0,0 20,11A1,1 0 0,0 19,10C18.72,10 18.47,10.11 18.29,10.29C17.9,10.68 17.27,10.68 16.88,10.29C16.5,9.9 16.5,9.27 16.88,8.88C17.42,8.34 18.17,8 19,8A3,3 0 0,1 22,11A3,3 0 0,1 19,14H4A1,1 0 0,1 3,13A1,1 0 0,1 4,12H19M18,18H4A1,1 0 0,1 3,17A1,1 0 0,1 4,16H18A2,2 0 0,0 20,14A2,2 0 0,0 18,12C17.45,12 16.95,12.22 16.59,12.59C16.2,13 15.56,13 15.17,12.59C14.78,12.2 14.78,11.56 15.17,11.17C15.9,10.45 16.9,10 18,10A4,4 0 0,1 22,14A4,4 0 0,1 18,18Z"/></svg>',
    pressure: '<svg viewBox="0 0 24 24" class="wd-icon"><path d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12C20,14.4 19,16.5 17.3,18C15.9,16.7 14,16 12,16C10,16 8.2,16.7 6.7,18C5,16.5 4,14.4 4,12A8,8 0 0,1 12,4M14,5.89C13.62,5.9 13.26,6.15 13.1,6.54L11.81,9.77L11.71,10C11,10.13 10.41,10.6 10.14,11.26C9.73,12.29 10.23,13.45 11.26,13.86C12.29,14.27 13.45,13.77 13.86,12.74C14.12,12.08 14,11.32 13.57,10.78L13.67,10.5L14.96,7.29L14.97,7.26C15.17,6.75 14.92,6.17 14.41,5.96C14.28,5.91 14.15,5.89 14,5.89Z"/></svg>',
    visibility: '<svg viewBox="0 0 24 24" class="wd-icon"><path d="M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5Z"/></svg>',
    sunrise: '<svg viewBox="0 0 24 24" class="wd-icon"><path d="M3,12H7A5,5 0 0,1 12,7A5,5 0 0,1 17,12H21A1,1 0 0,1 22,13A1,1 0 0,1 21,14H3A1,1 0 0,1 2,13A1,1 0 0,1 3,12M15,12A3,3 0 0,0 12,9A3,3 0 0,0 9,12H15M12,2L14.39,5.42C13.65,5.15 12.84,5 12,5C11.16,5 10.35,5.15 9.61,5.42L12,2M3.34,7L7.5,6.65C6.9,7.16 6.36,7.78 5.93,8.5C5.5,9.24 5.25,10 5.11,10.79L3.34,7M20.65,7L18.88,10.79C18.74,10 18.47,9.23 18.05,8.5C17.63,7.78 17.1,7.15 16.5,6.64L20.65,7M12.71,16.3L15.82,19.41C16.21,19.8 16.21,20.43 15.82,20.82C15.43,21.21 14.8,21.21 14.41,20.82L12,18.41L9.59,20.82C9.2,21.21 8.57,21.21 8.18,20.82C7.79,20.43 7.79,19.8 8.18,19.41L11.29,16.3C11.5,16.1 11.74,16 12,16C12.26,16 12.5,16.1 12.71,16.3Z"/></svg>',
    sunset: '<svg viewBox="0 0 24 24" class="wd-icon"><path d="M3,12H7A5,5 0 0,1 12,7A5,5 0 0,1 17,12H21A1,1 0 0,1 22,13A1,1 0 0,1 21,14H3A1,1 0 0,1 2,13A1,1 0 0,1 3,12M15,12A3,3 0 0,0 12,9A3,3 0 0,0 9,12H15M12,2L14.39,5.42C13.65,5.15 12.84,5 12,5C11.16,5 10.35,5.15 9.61,5.42L12,2M3.34,7L7.5,6.65C6.9,7.16 6.36,7.78 5.93,8.5C5.5,9.24 5.25,10 5.11,10.79L3.34,7M20.65,7L18.88,10.79C18.74,10 18.47,9.23 18.05,8.5C17.63,7.78 17.1,7.15 16.5,6.64L20.65,7M12.71,20.71L15.82,17.6C16.21,17.21 16.21,16.57 15.82,16.18C15.43,15.79 14.8,15.79 14.41,16.18L12,18.59L9.59,16.18C9.2,15.79 8.57,15.79 8.18,16.18C7.79,16.57 7.79,17.21 8.18,17.6L11.29,20.71C11.5,20.9 11.74,21 12,21C12.26,21 12.5,20.9 12.71,20.71Z"/></svg>',
  };

  function _isNight() {
    return _sunState && _sunState.state === 'below_horizon';
  }

  function _iconUrl(condition) {
    var map = _isNight() ? ICONS_NIGHT : ICONS_DAY;
    var name = map[condition] || 'cloudy';
    return '/icons/' + name + '.svg';
  }

  function _formatSunTime(isoString) {
    if (!isoString) return '--';
    var d = new Date(isoString);
    var h = d.getHours();
    var m = d.getMinutes().toString().padStart(2, '0');
    var ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h.toString().padStart(2, '0') + ':' + m + ' ' + ampm;
  }

  function init() {
    _container = document.querySelector('#weather-card .weather-content');

    HAWebSocket.onStateChange(function (entityId, state) {
      if (entityId === ENTITY) {
        _currentState = state;
        _render();
      } else if (entityId === SUN_ENTITY) {
        _sunState = state;
        _render();
      }
    });

    HAWebSocket.onConnection(function (status) {
      if (status === 'connected') {
        HAWebSocket.subscribeForecast(ENTITY, 'daily', function (event) {
          if (event && event.forecast) {
            _forecastData = event.forecast;
          }
          _render();
        });
      }
    });
  }

  function _render() {
    if (!_currentState) return;

    var s = _currentState;
    var attrs = s.attributes || {};
    var temp = Math.round(parseFloat(attrs.temperature) || 0);
    var condition = s.state;
    var humidity = attrs.humidity || '--';
    var pressure = attrs.pressure || '--';
    var windSpeed = attrs.wind_speed || '--';
    var windDir = attrs.wind_bearing != null ? _windDirection(attrs.wind_bearing) : '';
    var visibility = attrs.visibility || '--';
    var pressureUnit = attrs.pressure_unit || 'inHg';
    var speedUnit = attrs.wind_speed_unit || 'mi/h';
    var visUnit = attrs.visibility_unit || 'mi';

    var sunrise = '--';
    var sunset = '--';
    if (_sunState && _sunState.attributes) {
      sunrise = _formatSunTime(_sunState.attributes.next_rising);
      sunset = _formatSunTime(_sunState.attributes.next_setting);
    }

    var html = '<div class="weather-current">';
    html += '<div class="weather-main">';
    html += '<img class="weather-icon-large" src="' + _iconUrl(condition) + '" alt="' + condition + '">';
    html += '<div class="weather-temp">' + temp + '<span class="weather-temp-unit"> °F</span></div>';
    html += '</div>';

    html += '<div class="weather-details">';
    html += '<div class="weather-detail">' + SVG.humidity + ' ' + humidity + ' %</div>';
    html += '<div class="weather-detail right">' + windDir + ' ' + windSpeed + ' ' + speedUnit + ' ' + SVG.wind + '</div>';
    html += '<div class="weather-detail">' + SVG.pressure + ' ' + pressure + ' ' + pressureUnit + '</div>';
    html += '<div class="weather-detail right">' + visibility + ' ' + visUnit + ' ' + SVG.visibility + '</div>';
    html += '<div class="weather-detail">' + SVG.sunrise + ' ' + sunrise + '</div>';
    html += '<div class="weather-detail right">' + sunset + ' ' + SVG.sunset + '</div>';
    html += '</div></div>';

    if (_forecastData && _forecastData.length > 0) {
      html += '<div class="weather-forecast">';
      var count = Math.min(_forecastData.length, 5);
      for (var i = 0; i < count; i++) {
        var fc = _forecastData[i];
        var d = new Date(fc.datetime);
        var dayName = DAYS[d.getDay()];
        var hi = Math.round(fc.temperature || 0);
        var lo = Math.round(fc.templow || 0);
        var precip = fc.precipitation || 0;
        var precipProb = fc.precipitation_probability || 0;
        var fcCondition = fc.condition || 'cloudy';

        html += '<div class="forecast-day">';
        html += '<div class="fc-day">' + dayName + '</div>';
        html += '<img class="fc-icon" src="' + _iconUrl(fcCondition) + '" alt="' + fcCondition + '">';
        html += '<div class="fc-hi">' + hi + '°F</div>';
        html += '<div class="fc-lo">' + lo + '°F</div>';
        html += '<div class="fc-precip">' + precip + ' in</div>';
        html += '<div class="fc-prob">' + precipProb + ' %</div>';
        html += '</div>';
      }
      html += '</div>';
    }

    _container.innerHTML = html;
  }

  function _windDirection(bearing) {
    var dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
                'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    var idx = Math.round(bearing / 22.5) % 16;
    return dirs[idx];
  }

  function getEntities() {
    return [ENTITY, SUN_ENTITY];
  }

  return { init: init, getEntities: getEntities };
})();
