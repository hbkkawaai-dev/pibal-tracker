/* 外部音源を使わず、Web Audioで観測用の合図を生成する。 */
'use strict';
window.PIBALAudio = (() => {
  const presets = {
    clear: { name: 'A はっきり', type: 'sine', chime: [880, 660], beep: 1046.5, end: 1318.5 },
    soft: { name: 'B やわらか', type: 'sine', chime: [659.25, 523.25], beep: 783.99, end: 1046.5 },
    bright: { name: 'C 明るい', type: 'triangle', chime: [1174.66, 880], beep: 1318.5, end: 1567.98 }
  };
  function create({ status, cue, isVisible = () => !document.hidden }) {
    let context = null, voices = new Set(), generation = 0;
    let enabled = true, preset = 'clear', volume = 0.4, lastSecond = 0;
    function cancel() {
      generation++;
      for (const voice of [...voices]) { try { voice.stop(); } catch (_) {} }
      voices.clear();
    }
    async function arm() {
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) throw Error('このブラウザは音通知に対応していません');
        if (!context || context.state === 'closed') context = new Audio();
        // ボタン操作の中でresumeを呼ぶ。記録開始を音の許可待ちで遅らせない。
        await context.resume();
        if (context.state !== 'running') throw Error('音を再開できません。試聴を押してください');
        status('音を準備しました。端末の音量を確認してください。');
        return true;
      } catch (e) { status('音通知: ' + e.message); return false; }
    }
    function tone(frequency, offset, duration, level = 1) {
      const start = context.currentTime + offset;
      const oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.type = presets[preset].type;
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume * 0.28 * level, start + 0.012);
      gain.gain.setValueAtTime(volume * 0.28 * level, start + Math.max(0.015, duration - 0.06));
      gain.gain.linearRampToValueAtTime(0, start + duration);
      oscillator.connect(gain); gain.connect(context.destination);
      voices.add(oscillator);
      oscillator.onended = () => { voices.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start); oscillator.stop(start + duration + 0.01);
    }
    function play(kind, offset = 0) {
      if (!context || context.state !== 'running' || !isVisible()) return false;
      try {
        const p = presets[preset];
        if (kind === 'chime') { tone(p.chime[0], offset, 0.28); tone(p.chime[1], offset + 0.3, 0.5); }
        else tone(kind === 'end' ? p.end : p.beep, offset, kind === 'end' ? 0.65 : 0.13);
        return true;
      } catch (e) { cancel(); status('音通知を再生できません: ' + e.message); return false; }
    }
    function configure(options) {
      if (options.preset && presets[options.preset]) preset = options.preset;
      if (Number.isFinite(options.volume)) volume = Math.min(1, Math.max(0, options.volume));
      if (typeof options.enabled === 'boolean') enabled = options.enabled;
      cancel();
    }
    function begin(elapsed) { cancel(); lastSecond = Math.floor(elapsed); }
    function tick(elapsed) {
      const second = Math.floor(elapsed);
      if (second <= lastSecond) return;
      // 復帰後に過去の合図をまとめて鳴らさない。現在の境界だけを通知する。
      lastSecond = second;
      if (!enabled || !isVisible() || elapsed - second > 0.35) return;
      const phase = second % 60;
      const kind = phase === 50 ? 'chime' : phase >= 57 ? 'beep' : phase === 0 && second > 0 ? 'end' : null;
      if (!kind) return;
      cue(phase === 50 ? '10秒前' : phase === 0 ? '0秒' : (60 - phase) + '秒前');
      if (!play(kind)) status('音が停止しています。停止後に試聴して再開してください。');
    }
    async function preview(key) {
      configure({ preset: key });
      const token = generation;
      if (!await arm() || token !== generation) return;
      if (play('chime')) {
        [1.2, 2.2, 3.2].forEach(t => play('beep', t)); play('end', 4.2);
        status(presets[preset].name + 'を試聴中（約5秒）。10秒前からの待ち時間を短縮しています。');
      }
    }
    return { arm, configure, begin, tick, preview, cancel };
  }
  return { create, presets };
})();
