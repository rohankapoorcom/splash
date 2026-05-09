'use strict';

var MediaPlayer = (function () {
  var ENTITY = null;
  var _container;
  var _proxyBase = '';
  var _debounceTimer = null;
  var _progressTimer = null;
  var _lastState = null;

  function _discoverEntity() {
    var root = document.getElementById('media-player');
    if (!root) return null;
    return root.getAttribute('data-entity') || null;
  }

  function init(proxyBase) {
    _proxyBase = proxyBase || '';
    ENTITY = _discoverEntity();
    if (!ENTITY) return;
    _container = document.querySelector('#media-player .media-content');
    if (!_container) return;

    HAWebSocket.onStateChange(function (entityId, state) {
      if (entityId !== ENTITY) return;
      _lastState = state;
      _render(state);
      _startProgressTimer(state);
    });

    _container.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-media-action]');
      if (!btn) return;

      var action = btn.getAttribute('data-media-action');
      switch (action) {
        case 'play_pause':
          HAWebSocket.callService('media_player', 'media_play_pause', null, { entity_id: ENTITY });
          break;
        case 'previous':
          HAWebSocket.callService('media_player', 'media_previous_track', null, { entity_id: ENTITY });
          break;
        case 'next':
          HAWebSocket.callService('media_player', 'media_next_track', null, { entity_id: ENTITY });
          break;
        case 'shuffle':
          var isShuffled = btn.classList.contains('active');
          HAWebSocket.callService('media_player', 'shuffle_set', { shuffle: !isShuffled }, { entity_id: ENTITY });
          break;
        case 'repeat':
          var current = btn.getAttribute('data-repeat-mode') || 'off';
          var next = current === 'off' ? 'all' : current === 'all' ? 'one' : 'off';
          HAWebSocket.callService('media_player', 'repeat_set', { repeat: next }, { entity_id: ENTITY });
          break;
        case 'mute':
          var isMuted = btn.classList.contains('active');
          HAWebSocket.callService('media_player', 'volume_mute', { is_volume_muted: !isMuted }, { entity_id: ENTITY });
          break;
        case 'turn_on':
          HAWebSocket.callService('media_player', 'turn_on', null, { entity_id: ENTITY });
          break;
      }
    });

    _container.addEventListener('input', function (e) {
      if (e.target.classList.contains('volume-slider')) {
        var vol = parseInt(e.target.value, 10) / 100;
        var fill = _container.querySelector('.volume-fill');
        var thumb = _container.querySelector('.volume-thumb');
        if (fill) fill.style.width = e.target.value + '%';
        if (thumb) thumb.style.left = e.target.value + '%';
        if (_debounceTimer) clearTimeout(_debounceTimer);
        _debounceTimer = setTimeout(function () {
          HAWebSocket.callService('media_player', 'volume_set', { volume_level: vol }, { entity_id: ENTITY });
        }, 150);
      }
      if (e.target.classList.contains('seek-slider')) {
        var seekPct = parseInt(e.target.value, 10);
        var attrs = _lastState && _lastState.attributes || {};
        var duration = attrs.media_duration || 0;
        if (duration > 0) {
          var seekPos = (seekPct / 100) * duration;
          var fill = _container.querySelector('.media-progress-fill');
          var timeEl = _container.querySelector('.media-progress-pos');
          if (fill) fill.style.width = seekPct + '%';
          if (timeEl) timeEl.textContent = _formatTime(seekPos);
        }
      }
    });

    _container.addEventListener('change', function (e) {
      if (e.target.classList.contains('seek-slider')) {
        var seekPct = parseInt(e.target.value, 10);
        var attrs = _lastState && _lastState.attributes || {};
        var duration = attrs.media_duration || 0;
        if (duration > 0) {
          var seekPos = (seekPct / 100) * duration;
          HAWebSocket.callService('media_player', 'media_seek', { seek_position: seekPos }, { entity_id: ENTITY });
        }
      }
    });
  }

  function _startProgressTimer(state) {
    if (_progressTimer) {
      clearInterval(_progressTimer);
      _progressTimer = null;
    }
    if (state.state !== 'playing') return;

    _progressTimer = setInterval(function () {
      _updateProgress();
    }, 1000);
  }

  function _getCurrentProgress() {
    if (!_lastState) return 0;
    var attrs = _lastState.attributes || {};
    var position = attrs.media_position || 0;
    if (_lastState.state !== 'playing') return position;
    var updatedAt = attrs.media_position_updated_at;
    if (!updatedAt) return position;
    var elapsed = (Date.now() - new Date(updatedAt).getTime()) / 1000;
    var result = position + elapsed;
    return result < 0 ? 0 : result;
  }

  function _updateProgress() {
    if (!_lastState || _lastState.state !== 'playing') {
      if (_progressTimer) clearInterval(_progressTimer);
      return;
    }

    var attrs = _lastState.attributes || {};
    var duration = attrs.media_duration || 0;
    if (duration <= 0) return;

    var currentPos = Math.min(_getCurrentProgress(), duration);

    var fill = _container.querySelector('.media-progress-fill');
    var timeEl = _container.querySelector('.media-progress-pos');
    if (fill) {
      fill.style.width = ((currentPos / duration) * 100) + '%';
    }
    if (timeEl) {
      timeEl.textContent = _formatTime(currentPos);
    }
  }

  function _render(state) {
    var attrs = state.attributes || {};
    var isPlaying = state.state === 'playing';
    var isIdle = state.state === 'idle' || state.state === 'off' || state.state === 'standby';

    var artUrl = '';
    if (attrs.entity_picture) {
      artUrl = attrs.entity_picture.startsWith('http')
        ? attrs.entity_picture
        : _proxyBase + attrs.entity_picture;
    }

    var title = attrs.media_title || '';
    var artist = attrs.media_artist || '';
    var volume = Math.round((attrs.volume_level || 0) * 100);
    var isMuted = attrs.is_volume_muted || false;
    var isShuffle = attrs.shuffle || false;
    var repeatMode = attrs.repeat || 'off';
    var duration = attrs.media_duration || 0;
    var position = _getCurrentProgress();

    var html = '';

    if (isIdle && !title) {
      html += '<div class="media-idle">';
      html += '<div class="media-title">Media Player</div>';
      html += '<div class="media-idle-text">Nothing is currently active!</div>';
      html += '<button class="media-power-btn" data-media-action="turn_on" title="Turn On">';
      html += '<svg viewBox="0 0 24 24"><path d="M13,3H11V13H13V3M17.83,5.17L16.41,6.59C18.05,7.91 19,9.9 19,12A7,7 0 0,1 12,19A7,7 0 0,1 5,12C5,9.9 5.95,7.91 7.59,6.59L6.17,5.17C4.23,6.82 3,9.26 3,12A9,9 0 0,0 12,21A9,9 0 0,0 21,12C21,9.26 19.77,6.82 17.83,5.17Z"/></svg>';
      html += '</button>';
      html += '</div>';
    } else {
      html += '<div class="media-now-playing">';
      if (artUrl) {
        html += '<div class="media-art-wrap"><img class="media-art" src="' + _escHtml(artUrl) + '" alt="Album Art"></div>';
      }
      html += '<div class="media-right-col">';

      html += '<div class="media-info-half">';
      html += '<div class="media-info">';
      if (title) html += '<div class="media-title">' + _escHtml(title) + '</div>';
      if (artist) html += '<div class="media-artist">' + _escHtml(artist) + '</div>';
      html += '</div>';
      if (duration > 0) {
        var progressPct = duration > 0 ? Math.min((position / duration) * 100, 100) : 0;
        html += '<div class="media-progress">';
        html += '<div class="media-progress-bar">';
        html += '<div class="media-progress-fill" style="width:' + progressPct + '%"></div>';
        html += '<input type="range" class="seek-slider" min="0" max="100" step="0.1" value="' + progressPct + '">';
        html += '</div>';
        html += '<div class="media-progress-times">';
        html += '<span class="media-progress-pos">' + _formatTime(position) + '</span>';
        html += '<span>' + _formatTime(duration) + '</span>';
        html += '</div>';
        html += '</div>';
      }
      html += '</div>';

      html += '<div class="media-controls-half">';
      html += '<div class="media-controls">';
      html += '<button class="media-btn' + (isShuffle ? ' active' : '') + '" data-media-action="shuffle" title="Shuffle">';
      html += '<svg viewBox="0 0 24 24"><path d="M10.59 9.17 5.41 4 4 5.41l5.17 5.17zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4zm.98 11.17-1.42 1.42L16.59 19H14.5v2H20v-5.5h-2l-2.52 2.67z"/></svg>';
      html += '</button>';
      html += '<button class="media-btn media-btn-lg" data-media-action="previous" title="Previous">';
      html += '<svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg>';
      html += '</button>';
      html += '<button class="media-btn media-btn-xl" data-media-action="play_pause" title="Play/Pause">';
      if (isPlaying) {
        html += '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6zm8-14v14h4V5z"/></svg>';
      } else {
        html += '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
      }
      html += '</button>';
      html += '<button class="media-btn media-btn-lg" data-media-action="next" title="Next">';
      html += '<svg viewBox="0 0 24 24"><path d="m6 18 8.5-6L6 6zm2-8.14L11.03 12 8 14.14zM16 6h2v12h-2z"/></svg>';
      html += '</button>';
      html += '<button class="media-btn' + (repeatMode !== 'off' ? ' active' : '') + '" data-media-action="repeat" data-repeat-mode="' + repeatMode + '" title="Repeat">';
      html += '<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z"/></svg>';
      if (repeatMode === 'one') html += '<span class="repeat-badge">1</span>';
      html += '</button>';
      html += '</div>';
      html += '</div>';

      html += '</div>';
      html += '</div>';
    }

    if (!isIdle || title) {
      html += '<div class="media-volume-bar">';
      html += '<div class="volume-bar-wrap">';
      html += '<div class="volume-fill" style="width:' + volume + '%"></div>';
      html += '<div class="volume-thumb" style="left:' + volume + '%"></div>';
      html += '<input type="range" class="volume-slider" min="0" max="100" step="1" value="' + volume + '">';
      html += '</div>';
      html += '<button class="media-btn media-btn-sm' + (isMuted ? ' active' : '') + '" data-media-action="mute" title="Mute">';
      if (isMuted || volume === 0) {
        html += '<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63m2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71M4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9zM12 4 9.91 6.09 12 8.18z"/></svg>';
      } else {
        html += '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02M14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77"/></svg>';
      }
      html += '</button>';
      html += '</div>';
    }

    _container.innerHTML = html;
  }

  function _formatTime(seconds) {
    var m = Math.floor(seconds / 60);
    var s = Math.floor(seconds % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function _escHtml(str) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  function getEntities() {
    var entityId = ENTITY || _discoverEntity();
    return entityId ? [entityId] : [];
  }

  return { init: init, getEntities: getEntities };
})();
