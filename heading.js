/* 方位は北から時計回り。左90°の実機報告に基づく取付方向の補正。 */
'use strict';
window.PIBALHeading = (() => {
  const norm = x => (x % 360 + 360) % 360;
  const difference = (a, b) => norm(a - b + 180) - 180;
  function modeCorrection(mode, width, height) {
    return mode === 'landscape-left' && Number.isFinite(width) && Number.isFinite(height) && height >= width ? 90 : 0;
  }
  function correct(raw, mode, offset = 0) {
    return Number.isFinite(raw) ? norm(raw + mode + (Number.isFinite(offset) ? offset : 0)) : null;
  }
  function createFilter() {
    let estimate = null, previousTime = null, previousSource = null;
    function reset() { estimate = previousTime = previousSource = null; }
    function push(raw, time, source) {
      if (!Number.isFinite(raw) || !Number.isFinite(time)) { reset(); return null; }
      raw = norm(raw);
      const dt = previousTime === null ? 0 : time - previousTime;
      if (estimate === null || source !== previousSource || dt < 0 || dt > 1000 || Math.abs(difference(raw, estimate)) > 20) estimate = raw;
      else {
        estimate = norm(estimate + difference(raw, estimate) * (1 - Math.exp(-dt / 180)));
        // 追従遅れによるrawとの差を最大1°に制限する。
        estimate = norm(raw + Math.max(-1, Math.min(1, difference(estimate, raw))));
      }
      previousTime = time; previousSource = source;
      return estimate;
    }
    return { push, reset };
  }
  return { norm, difference, modeCorrection, correct, createFilter };
})();
