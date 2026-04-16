'use strict';

var Timer = (function () {
  var SENSOR_ENTITY = 'sensor.simple_timer_store';
  var MQTT_TOPIC = 'simple_timer_card/timers';
  var MQTT_STATE_TOPIC = 'simple_timer_card/timers/state';
  var MQTT_EVENTS_TOPIC = 'simple_timer_card/events';
  var TIME_PRESETS = [5, 15, 30];
  var NAME_PRESETS = ['Oven Timer', 'Stove Timer'];
  var MINUTE_BUTTONS = [1, 5, 10];
  var EXPIRE_KEEP_FOR = 3600;

  var _containerEl = null;
  var _timers = [];
  var _ringingTimers = {};
  var _tickInterval = null;

  var _expanded = false;
  var _customDurationMs = 15 * 60 * 1000;
  var _customLabel = '';
  var _nameMode = 'presets';
  var _selectedNamePreset = '';

  var TIMER_ICON_PATH = 'M15 1H9v2h6zm-4 13h2V8h-2zm8.03-6.61 1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42A8.962 8.962 0 0 0 12 4c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-2.12-.74-4.07-1.97-5.61M12 20c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7';

  function _generateId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
  }

  function _remainingMs(timer) {
    if (timer.paused) return Math.max(0, timer.remaining_ms || 0);
    return Math.max(0, (timer.end_ts || 0) - Date.now());
  }

  function _formatTime(ms) {
    var totalSec = Math.ceil(ms / 1000);
    var h = Math.floor(totalSec / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    if (h > 0) return h + ':' + pad(m) + ':' + pad(s);
    return pad(m) + ':' + pad(s);
  }

  function _saveTimers() {
    var now = Date.now();
    var timersToSave = _timers.map(function (t) {
      var obj = {
        id: t.id,
        label: t.label,
        name: t.label,
        duration: t.duration,
        paused: t.paused || false,
        state: t.state || 'active',
        source: 'mqtt',
        source_entity: SENSOR_ENTITY
      };
      if (t.start_ts) obj.start_ts = t.start_ts;
      if (t.end_ts) obj.end_ts = t.end_ts;
      if (t.paused && t.remaining_ms != null) obj.remaining_ms = t.remaining_ms;
      if (t.expiredAt) obj.expiredAt = t.expiredAt;
      return obj;
    });

    HAWebSocket.callService('mqtt', 'publish', {
      topic: MQTT_TOPIC,
      payload: JSON.stringify({ timers: timersToSave, version: 1, lastUpdated: now }),
      retain: true
    });
    HAWebSocket.callService('mqtt', 'publish', {
      topic: MQTT_STATE_TOPIC,
      payload: JSON.stringify({ version: 1, t: now }),
      retain: true
    });
  }

  function _publishEvent(eventName, timer) {
    var remaining = _remainingMs(timer);
    HAWebSocket.callService('mqtt', 'publish', {
      topic: MQTT_EVENTS_TOPIC + '/' + eventName,
      payload: JSON.stringify({
        id: timer.id,
        label: timer.label,
        name: timer.label,
        timestamp: Date.now(),
        event: eventName,
        duration: timer.duration,
        remaining: remaining
      }),
      retain: false
    });
  }

  function _createTimer(durationMs, label) {
    var now = Date.now();
    var timer = {
      id: _generateId(),
      label: label || 'Timer',
      duration: durationMs,
      start_ts: now,
      end_ts: now + durationMs,
      paused: false,
      state: 'active',
      source: 'mqtt',
      source_entity: SENSOR_ENTITY
    };
    _timers.push(timer);
    _saveTimers();
    _publishEvent('created', timer);
    _publishEvent('started', timer);
    _expanded = false;
    _resetCreateState();
    _render();
  }

  function _cancelTimer(id) {
    var idx = -1;
    var timer = null;
    for (var i = 0; i < _timers.length; i++) {
      if (_timers[i].id === id) { idx = i; timer = _timers[i]; break; }
    }
    if (idx === -1) return;
    _timers.splice(idx, 1);
    delete _ringingTimers[id];
    _saveTimers();
    _publishEvent('cancelled', timer);
    _render();
  }

  function _pauseTimer(id) {
    for (var i = 0; i < _timers.length; i++) {
      if (_timers[i].id === id) {
        var t = _timers[i];
        var remaining = _remainingMs(t);
        t.paused = true;
        t.remaining_ms = remaining;
        t.end_ts = null;
        t.state = 'paused';
        _saveTimers();
        _publishEvent('paused', t);
        _render();
        return;
      }
    }
  }

  function _resumeTimer(id) {
    for (var i = 0; i < _timers.length; i++) {
      if (_timers[i].id === id) {
        var t = _timers[i];
        var now = Date.now();
        var remaining = t.remaining_ms || 0;
        var elapsed = t.duration > 0 ? Math.max(0, t.duration - remaining) : 0;
        t.start_ts = now - elapsed;
        t.end_ts = now + remaining;
        t.paused = false;
        t.remaining_ms = undefined;
        t.state = 'active';
        _saveTimers();
        _publishEvent('resumed', t);
        _render();
        return;
      }
    }
  }

  function _togglePause(id) {
    for (var i = 0; i < _timers.length; i++) {
      if (_timers[i].id === id) {
        if (_timers[i].paused) {
          _resumeTimer(id);
        } else {
          _pauseTimer(id);
        }
        return;
      }
    }
  }

  function _dismissTimer(id) {
    for (var i = 0; i < _timers.length; i++) {
      if (_timers[i].id === id) {
        _timers.splice(i, 1);
        delete _ringingTimers[id];
        break;
      }
    }
    _saveTimers();
    _render();
  }

  function _resetCreateState() {
    _customDurationMs = 15 * 60 * 1000;
    _customLabel = '';
    _nameMode = 'presets';
    _selectedNamePreset = '';
  }

  // --- Tick loop ---
  function _tick() {
    var now = Date.now();
    var needsRender = false;

    for (var i = _timers.length - 1; i >= 0; i--) {
      var t = _timers[i];
      if (t.paused) continue;

      var remaining = _remainingMs(t);

      if (remaining <= 0 && !_ringingTimers[t.id]) {
        _ringingTimers[t.id] = true;
        t.state = 'expired';
        t.expiredAt = t.expiredAt || now;
        _publishEvent('expired', t);
        _saveTimers();
        needsRender = true;
      }

      if (remaining <= 0 && t.expiredAt) {
        var elapsed = (now - t.expiredAt) / 1000;
        if (elapsed >= EXPIRE_KEEP_FOR) {
          _timers.splice(i, 1);
          delete _ringingTimers[t.id];
          _saveTimers();
          needsRender = true;
          continue;
        }
      }

      _updateTimerDOM(t, remaining);
    }

    if (needsRender) _render();
  }

  function _updateTimerDOM(timer, remaining) {
    var itemEl = _containerEl.querySelector('[data-timer-id="' + timer.id + '"]');
    if (!itemEl) return;

    var timeEl = itemEl.querySelector('.timer-item-time');
    if (timeEl) {
      timeEl.textContent = remaining <= 0 ? 'DONE' : _formatTime(remaining);
    }

    var progressEl = itemEl.querySelector('.timer-circle-progress');
    if (progressEl && timer.duration > 0) {
      var elapsed = timer.duration - remaining;
      var pct = Math.min(100, (elapsed / timer.duration) * 100);
      var radius = 28;
      var circumference = radius * 2 * Math.PI;
      var offset = (pct / 100) * circumference;
      progressEl.setAttribute('stroke-dashoffset', offset);
    }

    var isExpired = remaining <= 0;
    if (isExpired) {
      itemEl.classList.add('expired');
    }
  }

  // --- Sensor update from HA ---
  function _onSensorUpdate(state) {
    if (!state || !state.attributes) return;

    var rawTimers = state.attributes.timers;
    if (!rawTimers) {
      _timers = [];
      _render();
      return;
    }

    var parsed = rawTimers;
    if (typeof rawTimers === 'string') {
      try { parsed = JSON.parse(rawTimers); } catch (e) { return; }
    }

    if (parsed && parsed.timers && Array.isArray(parsed.timers)) {
      parsed = parsed.timers;
    }

    if (!Array.isArray(parsed)) return;

    var oldRinging = _ringingTimers;
    _ringingTimers = {};

    _timers = parsed.map(function (t) {
      var timer = {
        id: t.id,
        label: t.label || t.name || 'Timer',
        duration: t.duration || 0,
        start_ts: t.start_ts,
        end_ts: t.end_ts,
        paused: t.paused || false,
        remaining_ms: t.remaining_ms,
        state: t.state || 'active',
        source: t.source || 'mqtt',
        source_entity: t.source_entity || SENSOR_ENTITY,
        expiredAt: t.expiredAt
      };

      var remaining = _remainingMs(timer);
      if (remaining <= 0 && !timer.paused) {
        if (oldRinging[timer.id]) {
          _ringingTimers[timer.id] = true;
        } else {
          _ringingTimers[timer.id] = true;
          timer.state = 'expired';
          timer.expiredAt = timer.expiredAt || Date.now();
        }
      }

      return timer;
    });

    _render();
  }

  // --- DOM Rendering ---
  function _render() {
    if (!_containerEl) return;
    _containerEl.innerHTML = '';

    var header = _renderHeader();
    _containerEl.appendChild(header);

    if (_expanded) {
      var form = _renderCreateForm();
      _containerEl.appendChild(form);
    }

    var activeTimers = _timers.filter(function (t) {
      return !t.paused || _remainingMs(t) > 0 || _ringingTimers[t.id];
    });

    if (activeTimers.length > 0 || _timers.length > 0) {
      var list = _renderTimerList();
      _containerEl.appendChild(list);
    }
  }

  function _renderHeader() {
    var header = document.createElement('div');
    header.className = 'timer-header';

    var title = document.createElement('div');
    title.className = 'timer-title';
    title.textContent = _timers.length > 0 ? 'Active Timers' : 'No Active Timers';
    header.appendChild(title);

    var presets = document.createElement('div');
    presets.className = 'timer-presets';
    for (var i = 0; i < TIME_PRESETS.length; i++) {
      (function (mins) {
        var chip = document.createElement('button');
        chip.className = 'timer-chip';
        chip.textContent = mins + 'm';
        chip.addEventListener('click', function () {
          _createTimer(mins * 60 * 1000, mins + 'm Timer');
        });
        presets.appendChild(chip);
      })(TIME_PRESETS[i]);
    }

    var customChip = document.createElement('button');
    customChip.className = 'timer-chip' + (_expanded ? ' selected' : '');
    customChip.textContent = 'Custom';
    customChip.addEventListener('click', function () {
      _expanded = !_expanded;
      if (!_expanded) _resetCreateState();
      _render();
    });
    presets.appendChild(customChip);

    header.appendChild(presets);
    return header;
  }

  function _renderCreateForm() {
    var form = document.createElement('div');
    form.className = 'timer-create';

    var addRow = document.createElement('div');
    addRow.className = 'timer-adjust-row';
    for (var i = 0; i < MINUTE_BUTTONS.length; i++) {
      (function (mins) {
        var btn = document.createElement('button');
        btn.className = 'timer-chip';
        btn.textContent = '+' + mins + 'm';
        btn.addEventListener('click', function () {
          _customDurationMs = Math.max(60000, _customDurationMs + mins * 60 * 1000);
          _updateDisplayEl();
        });
        addRow.appendChild(btn);
      })(MINUTE_BUTTONS[i]);
    }
    form.appendChild(addRow);

    var display = document.createElement('div');
    display.className = 'timer-display';
    display.id = 'timer-custom-display';
    display.textContent = _formatTime(_customDurationMs);
    form.appendChild(display);

    var subRow = document.createElement('div');
    subRow.className = 'timer-adjust-row';
    for (var j = 0; j < MINUTE_BUTTONS.length; j++) {
      (function (mins) {
        var btn = document.createElement('button');
        btn.className = 'timer-chip';
        btn.textContent = '-' + mins + 'm';
        btn.addEventListener('click', function () {
          _customDurationMs = Math.max(60000, _customDurationMs - mins * 60 * 1000);
          _updateDisplayEl();
        });
        subRow.appendChild(btn);
      })(MINUTE_BUTTONS[j]);
    }
    form.appendChild(subRow);

    var nameSection = document.createElement('div');
    nameSection.className = 'timer-name-section';

    if (_nameMode === 'presets') {
      for (var k = 0; k < NAME_PRESETS.length; k++) {
        (function (name) {
          var chip = document.createElement('button');
          chip.className = 'timer-chip' + (_selectedNamePreset === name ? ' selected' : '');
          chip.textContent = name;
          chip.addEventListener('click', function () {
            _selectedNamePreset = name;
            _customLabel = name;
            _render();
          });
          nameSection.appendChild(chip);
        })(NAME_PRESETS[k]);
      }

      var customNameChip = document.createElement('button');
      customNameChip.className = 'timer-chip' + (_nameMode === 'custom' ? ' selected' : '');
      customNameChip.textContent = 'Custom';
      customNameChip.addEventListener('click', function () {
        _nameMode = 'custom';
        _selectedNamePreset = '';
        _customLabel = '';
        _render();
      });
      nameSection.appendChild(customNameChip);
    } else {
      var input = document.createElement('input');
      input.type = 'text';
      input.className = 'timer-name-input';
      input.placeholder = 'Timer Name (Optional)';
      input.value = _customLabel;
      input.addEventListener('input', function () {
        _customLabel = input.value;
      });
      nameSection.appendChild(input);
    }

    form.appendChild(nameSection);

    var actions = document.createElement('div');
    actions.className = 'timer-form-actions';

    var cancelBtn = document.createElement('button');
    cancelBtn.className = 'timer-btn-cancel';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', function () {
      _expanded = false;
      _resetCreateState();
      _render();
    });
    actions.appendChild(cancelBtn);

    var startBtn = document.createElement('button');
    startBtn.className = 'timer-btn-start';
    startBtn.textContent = 'Start';
    startBtn.addEventListener('click', function () {
      var label = _customLabel || (_formatTime(_customDurationMs).replace(/^0/, '') + ' Timer');
      _createTimer(_customDurationMs, label);
    });
    actions.appendChild(startBtn);

    form.appendChild(actions);
    return form;
  }

  function _updateDisplayEl() {
    var el = document.getElementById('timer-custom-display');
    if (el) el.textContent = _formatTime(_customDurationMs);
  }

  function _renderTimerList() {
    var list = document.createElement('div');
    list.className = 'timer-list';

    var sorted = _timers.slice().sort(function (a, b) {
      var ra = _remainingMs(a);
      var rb = _remainingMs(b);
      var expA = ra <= 0 && !a.paused;
      var expB = rb <= 0 && !b.paused;
      if (expA !== expB) return expA ? -1 : 1;
      return ra - rb;
    });

    for (var i = 0; i < sorted.length; i++) {
      var item = _renderTimerItem(sorted[i]);
      list.appendChild(item);
    }

    return list;
  }

  function _renderTimerItem(timer) {
    var remaining = _remainingMs(timer);
    var isExpired = remaining <= 0 && !timer.paused;
    var percent = 0;
    if (timer.duration > 0) {
      var elapsed = timer.duration - remaining;
      percent = Math.min(100, (elapsed / timer.duration) * 100);
    }

    var item = document.createElement('div');
    item.className = 'timer-item' + (isExpired ? ' expired' : '');
    item.setAttribute('data-timer-id', timer.id);

    if (isExpired) {
      var iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      iconSvg.setAttribute('class', 'timer-expired-icon');
      iconSvg.setAttribute('viewBox', '0 0 24 24');
      var iconPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      iconPath.setAttribute('d', TIMER_ICON_PATH);
      iconSvg.appendChild(iconPath);
      item.appendChild(iconSvg);

      var label = document.createElement('div');
      label.className = 'timer-item-label';
      label.textContent = timer.label || 'Timer';
      item.appendChild(label);

      var status = document.createElement('div');
      status.className = 'timer-expired-status';
      status.textContent = "Time's up!";
      item.appendChild(status);

      var dismissBtn = document.createElement('button');
      dismissBtn.className = 'timer-dismiss-btn';
      dismissBtn.textContent = 'Dismiss';
      dismissBtn.addEventListener('click', function () {
        _dismissTimer(timer.id);
      });
      item.appendChild(dismissBtn);
    } else {
      var isPaused = timer.paused;

      if (isPaused) {
        item.classList.add('paused');
      }

      var cancelX = document.createElement('button');
      cancelX.className = 'timer-item-cancel';
      cancelX.innerHTML = '&times;';
      cancelX.addEventListener('click', function () {
        _cancelTimer(timer.id);
      });
      item.appendChild(cancelX);

      var circleWrap = document.createElement('div');
      circleWrap.className = 'timer-circle-wrap';
      circleWrap.style.cursor = 'pointer';
      circleWrap.addEventListener('click', function () {
        _togglePause(timer.id);
      });

      var svg = _renderCircle(percent, false, isPaused);
      circleWrap.appendChild(svg);

      var circleIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      circleIcon.setAttribute('class', 'timer-circle-icon');
      circleIcon.setAttribute('viewBox', '0 0 24 24');
      var circlePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      circlePath.setAttribute('d', TIMER_ICON_PATH);
      circleIcon.appendChild(circlePath);
      circleWrap.appendChild(circleIcon);

      item.appendChild(circleWrap);

      var activeLabel = document.createElement('div');
      activeLabel.className = 'timer-item-label';
      activeLabel.textContent = timer.label || 'Timer';
      item.appendChild(activeLabel);

      var time = document.createElement('div');
      time.className = 'timer-item-time';
      if (isPaused) {
        time.textContent = 'Paused';
      } else {
        time.textContent = _formatTime(remaining);
      }
      item.appendChild(time);
    }

    return item;
  }

  function _renderCircle(percent, isExpired, isPaused) {
    var size = 64;
    var radius = 28;
    var circumference = radius * 2 * Math.PI;
    var offset = (percent / 100) * circumference;

    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'timer-circle-svg');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);

    var bg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    bg.setAttribute('class', 'timer-circle-bg');
    bg.setAttribute('cx', size / 2);
    bg.setAttribute('cy', size / 2);
    bg.setAttribute('r', radius);
    bg.setAttribute('fill', 'none');
    bg.setAttribute('stroke-width', '4');
    svg.appendChild(bg);

    var progressClass = 'timer-circle-progress';
    if (isPaused) progressClass += ' paused-stroke';
    var progress = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    progress.setAttribute('class', progressClass);
    progress.setAttribute('cx', size / 2);
    progress.setAttribute('cy', size / 2);
    progress.setAttribute('r', radius);
    progress.setAttribute('fill', 'none');
    progress.setAttribute('stroke-width', '4');
    progress.setAttribute('stroke-dasharray', circumference + ' ' + circumference);
    progress.setAttribute('stroke-dashoffset', offset);
    svg.appendChild(progress);

    return svg;
  }

  // --- Init ---
  function init() {
    _containerEl = document.getElementById('timer-container');
    if (!_containerEl) return;

    HAWebSocket.onStateChange(function (entityId, state) {
      if (entityId === SENSOR_ENTITY) {
        _onSensorUpdate(state);
      }
    });

    _render();

    _tickInterval = setInterval(_tick, 1000);
  }

  function getEntities() {
    return [SENSOR_ENTITY];
  }

  return { init: init, getEntities: getEntities };
})();
