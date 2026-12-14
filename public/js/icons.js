'use strict';

var Icons = (function () {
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

  function _resolveMdiName(iconName, entityId) {
    var mdiName = _mdiNameToPath(iconName);
    if (mdiName) return mdiName;

    var domain = entityId ? entityId.split('.')[0] : null;
    if (domain && DOMAIN_DEFAULT_ICONS[domain]) {
      return DOMAIN_DEFAULT_ICONS[domain];
    }
    return null;
  }

  function _lookupPath(mdiName) {
    if (!mdiName) return null;
    if (typeof MdiPaths === 'undefined' || !MdiPaths) return null;
    return MdiPaths[mdiName] || null;
  }

  function renderIcon(iconName, container, cssClass, entityId) {
    if (!iconName && !entityId) return;

    var mdiName = _resolveMdiName(iconName, entityId);
    var pathD = _lookupPath(mdiName);

    // Unknown / brand / missing icons: fall back to domain default path data.
    if (!pathD && entityId) {
      var domain = entityId.split('.')[0];
      var fallbackName = DOMAIN_DEFAULT_ICONS[domain];
      if (fallbackName && fallbackName !== mdiName) {
        pathD = _lookupPath(fallbackName);
      }
    }

    if (!pathD || !container) return;
    _setIcon(container, pathD, cssClass);
  }

  function _setIcon(container, pathD, cssClass) {
    container.innerHTML = '<svg class="' + (cssClass || 'tile-icon') + '" viewBox="0 0 24 24"><path d="' + pathD + '"/></svg>';
  }

  return { renderIcon: renderIcon };
})();
