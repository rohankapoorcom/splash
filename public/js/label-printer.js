'use strict';

var LabelPrinter = (function () {
  var TEXT_ENTITIES = [
    'input_text.label_text_first',
    'input_text.label_text_second',
    'input_text.label_text_third',
  ];
  var COPIES_ENTITY = 'input_number.label_copies';
  var DATE_ENTITY = 'input_datetime.label_date';
  var TOGGLE_ENTITY = 'input_boolean.print_date';
  var PRINT_ENTITY = 'input_button.print_main_label';

  var _debounceTimers = {};

  function init() {
    TEXT_ENTITIES.forEach(function (entityId) {
      var input = document.querySelector('.label-input[data-entity="' + entityId + '"]');
      if (!input) return;
      input.addEventListener('input', function () {
        _debounce(entityId, function () {
          HAWebSocket.callService('input_text', 'set_value', { value: input.value }, { entity_id: entityId });
        }, 500);
      });
    });

    var copiesSlider = document.querySelector('.copies-slider[data-entity="' + COPIES_ENTITY + '"]');
    if (copiesSlider) {
      copiesSlider.addEventListener('input', function () {
        var val = parseFloat(copiesSlider.value);
        var display = document.querySelector('.copies-value[data-entity="' + COPIES_ENTITY + '"]');
        if (display) display.textContent = val;
        _debounce(COPIES_ENTITY, function () {
          HAWebSocket.callService('input_number', 'set_value', { value: val }, { entity_id: COPIES_ENTITY });
        }, 300);
      });
    }

    var dateInput = document.querySelector('.date-input[data-entity="' + DATE_ENTITY + '"]');
    if (dateInput) {
      dateInput.addEventListener('change', function () {
        HAWebSocket.callService('input_datetime', 'set_datetime', { date: dateInput.value }, { entity_id: DATE_ENTITY });
      });
      var dateTrigger = document.getElementById('date-picker-trigger');
      if (dateTrigger) {
        dateTrigger.addEventListener('click', function () {
          try { dateInput.showPicker(); } catch (e) { dateInput.focus(); }
        });
      }
    }

    var toggleInput = document.querySelector('.toggle-switch input[data-entity="' + TOGGLE_ENTITY + '"]');
    if (toggleInput) {
      toggleInput.addEventListener('change', function () {
        HAWebSocket.callService('input_boolean', 'toggle', null, { entity_id: TOGGLE_ENTITY });
      });
    }

    var printBtn = document.querySelector('[data-action="print"]');
    if (printBtn) {
      printBtn.addEventListener('click', function () {
        HAWebSocket.callService('input_button', 'press', null, { entity_id: PRINT_ENTITY });
      });
    }

    HAWebSocket.onStateChange(function (entityId, state) {
      _handleState(entityId, state);
    });
  }

  function _handleState(entityId, state) {
    if (TEXT_ENTITIES.indexOf(entityId) !== -1) {
      var input = document.querySelector('.label-input[data-entity="' + entityId + '"]');
      if (input && input !== document.activeElement) {
        input.value = state.state || '';
      }
    } else if (entityId === COPIES_ENTITY) {
      var slider = document.querySelector('.copies-slider[data-entity="' + entityId + '"]');
      var display = document.querySelector('.copies-value[data-entity="' + entityId + '"]');
      var val = parseFloat(state.state) || 1;
      if (slider && slider !== document.activeElement) {
        var attrs = state.attributes || {};
        if (attrs.min != null) slider.min = attrs.min;
        if (attrs.max != null) slider.max = attrs.max;
        if (attrs.step != null) slider.step = attrs.step;
        slider.value = val;
      }
      if (display) display.textContent = val;
    } else if (entityId === DATE_ENTITY) {
      var dateInput = document.querySelector('.date-input[data-entity="' + entityId + '"]');
      if (dateInput && dateInput !== document.activeElement) {
        dateInput.value = state.state || '';
      }
    } else if (entityId === TOGGLE_ENTITY) {
      var toggle = document.querySelector('.toggle-switch input[data-entity="' + entityId + '"]');
      if (toggle) {
        toggle.checked = state.state === 'on';
      }
    }
  }

  function _debounce(key, fn, delay) {
    if (_debounceTimers[key]) clearTimeout(_debounceTimers[key]);
    _debounceTimers[key] = setTimeout(fn, delay);
  }

  function getEntities() {
    return TEXT_ENTITIES.concat([COPIES_ENTITY, DATE_ENTITY, TOGGLE_ENTITY]);
  }

  return { init: init, getEntities: getEntities };
})();
