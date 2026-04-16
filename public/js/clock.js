'use strict';

var Clock = (function () {
  var _timeEl, _dateEl;
  var _timerId = null;

  function init() {
    _timeEl = document.getElementById('clock-time');
    _dateEl = document.getElementById('clock-date');
    _update();
    _timerId = setInterval(_update, 1000);
  }

  function _update() {
    var now = new Date();

    var hours = now.getHours();
    var ampm = hours >= 12 ? 'PM' : 'AM';
    var h = hours % 12 || 12;
    var m = now.getMinutes().toString().padStart(2, '0');
    _timeEl.textContent = h.toString().padStart(2, '0') + ':' + m + ' ' + ampm;

    var days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    _dateEl.textContent = days[now.getDay()] + ', ' +
      months[now.getMonth()] + ' ' + now.getDate() + ', ' + now.getFullYear();
  }

  return { init: init };
})();
