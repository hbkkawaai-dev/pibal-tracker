/* 実際のcapabilities/settingsに基づくピント制御。非対応時は成功扱いしない。 */
'use strict';
window.PIBALFocus = (() => {
  function create({ onChange = () => {} } = {}) {
    let track = null, generation = 0, queue = Promise.resolve(), busy = 0;
    let message = 'カメラ開始後にピント操作の対応状況を確認します。';
    const read = method => { try { return track?.[method]?.() || {}; } catch (_) { return {}; } };
    function snapshot() {
      const active = !!track && track.readyState !== 'ended', cap = active ? read('getCapabilities') : {}, settings = active ? read('getSettings') : {};
      const modes = Array.isArray(cap.focusMode) ? cap.focusMode : [];
      const manual = active && modes.includes('manual') && typeof track.applyConstraints === 'function';
      const autoMode = modes.includes('continuous') ? 'continuous' : modes.includes('single-shot') ? 'single-shot' : null;
      const r = cap.focusDistance;
      const range = manual && r && Number.isFinite(r.min) && Number.isFinite(r.max) && r.max > r.min
        ? { min: r.min, max: r.max, step: Number.isFinite(r.step) && r.step > 0 ? r.step : (r.max - r.min) / 100 } : null;
      return { active, manual, autoMode, range, mode: settings.focusMode || null, zoom: Number.isFinite(settings.zoom) ? settings.zoom : null, distance: Number.isFinite(settings.focusDistance) ? settings.focusDistance : null, busy: busy > 0, message };
    }
    function emit() { onChange(snapshot()); }
    function attach(value) {
      track = value || null; generation++; queue = Promise.resolve(); busy = 0;
      const state = snapshot();
      message = !state.active ? 'カメラ未開始。' : !state.manual
        ? 'このカメラ／Safariは手動ピント・固定を公開していません。Webアプリから強制変更はできません。'
        : state.mode === 'manual' ? 'ピントは手動モードです。位置を調整できます。'
        : 'ピントが合ったところで固定するか、スライダーで調節してください。';
      emit();
    }
    function baseConstraints() {
      const base = { ...read('getConstraints') };
      const actual = read('getSettings'), cap = read('getCapabilities');
      if (Array.isArray(base.advanced)) base.advanced = base.advanced.map(value => ({ ...value }));
      if (cap.zoom && Number.isFinite(actual.zoom) && !('zoom' in base) && !base.advanced?.some(value => 'zoom' in value)) base.advanced = [...(base.advanced || []), { zoom: actual.zoom }];
      return base;
    }
    function run(action) {
      if (!track || track.readyState === 'ended') return Promise.resolve(false);
      const token = generation, target = track; busy++; emit();
      const task = queue.catch(() => {}).then(async () => {
        if (token !== generation) return false;
        try {
          await action(target);
          return token === generation;
        } catch (e) {
          if (token === generation) message = 'ピント操作を反映できません: ' + e.message;
          return false;
        } finally {
          if (token === generation) { busy--; emit(); }
        }
      });
      queue = task; return task;
    }
    function manual(distance = null) {
      return run(async target => {
        const state = snapshot();
        if (!state.manual) throw Error('手動フォーカス非対応です');
        const constraints = { ...baseConstraints(), focusMode: { exact: 'manual' } };
        let wanted = distance;
        if (wanted !== null) {
          if (!state.range || !Number.isFinite(wanted)) throw Error('ピント位置を指定できません');
          const r = state.range;
          wanted = Math.min(r.max, Math.max(r.min, r.min + Math.round((wanted - r.min) / r.step) * r.step));
        } else if (state.range && state.distance !== null) wanted = Math.min(state.range.max, Math.max(state.range.min, state.distance));
        delete constraints.focusDistance;
        if (wanted !== null) constraints.focusDistance = { exact: wanted };
        await target.applyConstraints(constraints);
        if (target !== track) return;
        const actual = read('getSettings');
        if (actual.focusMode !== 'manual') throw Error('手動への切替をカメラ側で確認できません。自動のままの可能性があります');
        if (wanted !== null && (!Number.isFinite(actual.focusDistance) || Math.abs(actual.focusDistance - wanted) > Math.max(state.range?.step / 2 || 0, 0.000001))) throw Error('指定したピント位置をカメラ側で確認できません');
        message = 'ピント固定（手動）。自動追従を停止しました。映像を見ながら調整してください。';
      });
    }
    function auto() {
      return run(async target => {
        const state = snapshot();
        if (!state.autoMode) throw Error('自動フォーカスの切替は非対応です');
        const constraints = { ...baseConstraints(), focusMode: { exact: state.autoMode } };
        delete constraints.focusDistance;
        await target.applyConstraints(constraints);
        if (target !== track) return;
        if (read('getSettings').focusMode !== state.autoMode) throw Error('自動フォーカスへの切替を確認できません');
        message = state.autoMode === 'continuous' ? '自動フォーカスに戻しました。' : '1回のAFを要求しました。合焦は映像で確認してください。';
      });
    }
    function zoom(value) {
      return run(async target => {
        if (!Number.isFinite(value)) throw Error('ズーム値が不正です');
        const before = snapshot(), constraints = baseConstraints();
        constraints.advanced = [...(constraints.advanced || []).map(({ zoom, ...rest }) => rest).filter(item => Object.keys(item).length), { zoom: value }];
        delete constraints.zoom;
        if (before.mode === 'manual') {
          constraints.focusMode = { exact: 'manual' };
          if (before.distance !== null) constraints.focusDistance = { exact: before.distance };
        }
        await target.applyConstraints(constraints);
        if (target !== track) return;
        if (before.mode === 'manual' && read('getSettings').focusMode !== 'manual') throw Error('ズーム後にピント固定が解除されました。再確認してください');
      });
    }
    return { attach, snapshot, manual, auto, zoom };
  }
  return { create };
})();
