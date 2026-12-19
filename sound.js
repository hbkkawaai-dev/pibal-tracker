/* 確定した通知音。Bと同じサイン波・アタック/リリースを使う。 */
'use strict';
window.PIBALAudio = (() => {
  const settings = Object.freeze({
    timbre: 'soft-sine-v1', masterVolume: 0.4, period_s: 60, chimeGap_s: 0.4,
    pin: Object.freeze({ midi: 76, duration_s: 0.7, gain: 1 }),
    pon: Object.freeze({ midi: 72, duration_s: 0.7, gain: 1 }),
    count: Object.freeze({ midi: 60, duration_s: 0.2, gain: 1 }),
    zero: Object.freeze({ midi: 72, duration_s: 1.5, gain: 1 })
  });
  const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
  function create({ status, cue, isVisible = () => !document.hidden }) {
    let context = null;
    const voices = new Set();
    let enabled = true, volume = settings.masterVolume, lastSecond = 0;
    function cancel() {
      for (const voice of [...voices]) { try { voice.stop(); } catch (_) {} }
      voices.clear();
    }
    async function arm() {
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) throw Error('このブラウザは音通知に対応していません');
        if (!context || context.state === 'closed') context = new Audio();
        // 記録開始または通知ONのボタン操作内でresumeする。
        await context.resume();
        if (context.state !== 'running') throw Error('音を再開できません。通知をOFF→ONにしてください');
        status('音を準備しました。端末の音量を確認してください。');
        return true;
      } catch (e) { status('音通知: ' + e.message); return false; }
    }
    function tone(key, offset = 0) {
      const note = settings[key];
      if (volume === 0 || note.gain === 0) return;
      const start = context.currentTime + offset, duration = note.duration_s;
      const oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency(note.midi), start);
      const amplitude = volume * 0.28 * note.gain;
      // 以前のBの包絡線を維持。ピアノの倍音・指数減衰は使わない。
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(amplitude, start + 0.012);
      gain.gain.setValueAtTime(amplitude, start + Math.max(0.015, duration - 0.06));
      gain.gain.linearRampToValueAtTime(0, start + duration);
      oscillator.connect(gain); gain.connect(context.destination);
      voices.add(oscillator);
      oscillator.onended = () => { voices.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start); oscillator.stop(start + duration + 0.01);
    }
    function play(kind) {
      if (!context || context.state !== 'running' || !isVisible()) return false;
      try {
        if(kind==='chime'){tone('pin');tone('pon',settings.chimeGap_s);}
        else tone(kind === 'end' ? 'zero' : 'count');
        return true;
      } catch (e) { cancel(); status('音通知を再生できません: ' + e.message); return false; }
    }
    function configure(options) {
      if (Number.isFinite(options.volume)) volume = Math.min(1, Math.max(0, options.volume));
      if (typeof options.enabled === 'boolean') enabled = options.enabled;
      cancel();
    }
    function begin(elapsed) { cancel(); lastSecond = Math.floor(elapsed); }
    function tick(elapsed) {
      const second = Math.floor(elapsed);
      if (second <= lastSecond) return;
      // 復帰後に過去の合図をまとめて鳴らさない。
      lastSecond = second;
      if (!enabled || !isVisible() || elapsed - second > 0.35) return;
      const phase = second % settings.period_s;
      const kind = phase === 50 ? 'chime' : phase >= 57 ? 'beep' : phase === 0 && second > 0 ? 'end' : null;
      if (!kind) return;
      cue(phase === 50 ? '10秒前' : phase === 0 ? '0秒' : (60-phase)+'秒前');
      if (!play(kind)) status('音が停止しています。通知をOFF→ONにして再開してください。');
    }
    return { arm, configure, begin, tick, cancel };
  }
  return { create, settings };
})();
