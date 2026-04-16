'use strict';

var Icons = (function () {
  var _cache = {};
  var _pendingRequests = {};

  var MDI_CDN = 'https://cdn.jsdelivr.net/npm/@mdi/svg@latest/svg/';

  var DOMAIN_DEFAULT_ICONS = {
    'light': 'lightbulb',
    'cover': 'window-shutter',
    'switch': 'toggle-switch',
    'fan': 'fan',
    'climate': 'thermostat',
  };

  function _mdiNameToPath(icon) {
    if (!icon || !icon.startsWith('mdi:')) return null;
    return icon.substring(4);
  }

  function renderIcon(iconName, container, cssClass, entityId) {
    if (!iconName && !entityId) return;

    var mdiName = _mdiNameToPath(iconName);
    if (!mdiName) {
      var domain = entityId ? entityId.split('.')[0] : null;
      if (domain && DOMAIN_DEFAULT_ICONS[domain]) {
        mdiName = DOMAIN_DEFAULT_ICONS[domain];
      } else {
        return;
      }
    }

    if (_cache[mdiName]) {
      _setIcon(container, _cache[mdiName], cssClass);
      return;
    }

    if (_pendingRequests[mdiName]) {
      _pendingRequests[mdiName].push({ container: container, cssClass: cssClass });
      return;
    }

    _pendingRequests[mdiName] = [{ container: container, cssClass: cssClass }];

    var url = MDI_CDN + mdiName + '.svg';
    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error('Icon not found: ' + mdiName);
        return res.text();
      })
      .then(function (svgText) {
        var match = svgText.match(/<path\s+d="([^"]+)"/);
        if (match) {
          _cache[mdiName] = match[1];
          var pending = _pendingRequests[mdiName] || [];
          for (var i = 0; i < pending.length; i++) {
            _setIcon(pending[i].container, match[1], pending[i].cssClass);
          }
        }
        delete _pendingRequests[mdiName];
      })
      .catch(function () {
        delete _pendingRequests[mdiName];
      });
  }

  function _setIcon(container, pathD, cssClass) {
    container.innerHTML = '<svg class="' + (cssClass || 'tile-icon') + '" viewBox="0 0 24 24"><path d="' + pathD + '"/></svg>';
  }

  return { renderIcon: renderIcon };
})();
