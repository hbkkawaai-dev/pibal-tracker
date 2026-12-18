/* 外部音源を使わず、Web Audioで観測用の合図を生成する。 */
'use strict';
window.PIBALAudio = (() => {
  const presets = {
    clear: { name: 'A はっきり', type: 'sine', chime: [880, 660], beep: 1046.5, end: 1318.5 },
    soft: { name: 'B やわらか', type: 'sine', chime: [659.25, 523.25], beep: 783.99, end: 1046.5 },
    bright: { name: 'C 明るい', type: 'triangle', chime: [1174.66, 880], beep: 1318.5, end: 1567.98 }
  };
  // Bの音高を引き継ぎ、短い打鍵と倍音の減衰でピアノ風にする。
  const pianoProfile = { id: 'piano-soft-v1', waveform: 'sine', amplitude: 0.28, normalizeHarmonics: true, tuning_A4_Hz: 440, harmonics: [1, 0.2, 0.08, 0.03], attack_s: 0.006, release_s: 0.025, tail_ratio: 0.001 };
  const defaultCustom = {
    pin: { midi: 76, duration_s: 0.28, gain: 1 },
    pon: { midi: 72, duration_s: 0.5, gain: 1 },
    count: { midi: 79, duration_s: 0.13, gain: 1 },
    zero: { midi: 84, duration_s: 0.65, gain: 1 },
    chimeGap_s: 0.3
  };
  function normalizeCustom(value = {}) {
    const limited = (v, fallback, min, max) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
    const result = { chimeGap_s: limited(value?.chimeGap_s, defaultCustom.chimeGap_s, 0.1, 1.5) };
    for (const key of ['pin', 'pon', 'count', 'zero']) {
      const n = value?.[key] || {}, d = defaultCustom[key];
      result[key] = { midi: Math.round(limited(n.midi, d.midi, 48, 96)), duration_s: limited(n.duration_s, d.duration_s, 0.08, 2), gain: limited(n.gain, d.gain, 0, 1) };
    }
    return result;
  }
  const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
  function makeSpec(custom, volume) {
    return { schema: 'pibal-audio-v1', referencePreset: 'B / soft', timbre: { ...pianoProfile, harmonics: [...pianoProfile.harmonics] },
      masterVolume: Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0.4,
      timing: { period_s: 60, chimeBefore_s: 10, countdownBefore_s: [3, 2, 1], finalBefore_s: 0 },
      notes: normalizeCustom(custom) };
  }
  function create({ status, cue, isVisible = () => !document.hidden }) {
    let context = null, voices = new Set(), generation = 0;
    let enabled = true, preset = 'custom', custom = normalizeCustom(), volume = 0.4, lastSecond = 0;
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
    function tone(frequency, offset, duration, level = 1, piano = false) {
      const start = context.currentTime + offset;
      const oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.type = piano ? 'sine' : presets[preset].type;
      oscillator.frequency.setValueAtTime(frequency, start);
      const amplitude = volume * (piano ? pianoProfile.amplitude : 0.28) * level;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(amplitude, start + (piano ? pianoProfile.attack_s : 0.012));
      if (piano) gain.gain.exponentialRampToValueAtTime(Math.max(0.000001, amplitude * pianoProfile.tail_ratio), start + duration - pianoProfile.release_s);
      else gain.gain.setValueAtTime(amplitude, start + Math.max(0.015, duration - 0.06));
      gain.gain.linearRampToValueAtTime(0, start + duration);
      oscillator.connect(gain); gain.connect(context.destination);
      voices.add(oscillator);
      oscillator.onended = () => { voices.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start); oscillator.stop(start + duration + 0.01);
    }
    function pianoNote(key, offset) {
      const n = custom[key], total = pianoProfile.harmonics.reduce((a, b) => a + b, 0);
      if (n.gain === 0 || volume === 0) return;
      pianoProfile.harmonics.forEach((gain, i) => tone(frequency(n.midi) * (i + 1), offset, n.duration_s, n.gain * gain / total, true));
    }
    function play(kind, offset = 0) {
      if (!context || context.state !== 'running' || !isVisible()) return false;
      try {
        if (preset === 'custom') {
          if (kind === 'chime') { pianoNote('pin', offset); pianoNote('pon', offset + custom.chimeGap_s); }
          else pianoNote(kind === 'end' ? 'zero' : kind === 'beep' ? 'count' : kind, offset);
          return true;
        }
        const p = presets[preset];
        if (kind === 'chime') { tone(p.chime[0], offset, 0.28); tone(p.chime[1], offset + 0.3, 0.5); }
        else tone(kind === 'end' ? p.end : p.beep, offset, kind === 'end' ? 0.65 : 0.13);
        return true;
      } catch (e) { cancel(); status('音通知を再生できません: ' + e.message); return false; }
    }
    function configure(options) {
      if (options.preset && (presets[options.preset] || options.preset === 'custom')) preset = options.preset;
      if (options.custom) custom = normalizeCustom(options.custom);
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
    async function preview(key, part = null) {
      configure({ preset: key });
      const token = generation;
      if (!await arm() || token !== generation) return;
      if (part && preset === 'custom' && ['pin', 'pon', 'count', 'zero'].includes(part)) {
        if (play(part)) status('選択した音を試聴中です。');
      } else if (play('chime')) {
        const firstCount = preset === 'custom' ? Math.max(1.2, custom.pin.duration_s + 0.15, custom.chimeGap_s + custom.pon.duration_s + 0.15) : 1.2;
        [firstCount, firstCount + 1, firstCount + 2].forEach(t => play('beep', t)); play('end', firstCount + 3);
        status((preset === 'custom' ? 'Bベース・ピアノ風' : presets[preset].name) + 'を試聴中。10秒前からの待ち時間を短縮しています。');
      }
    }
    return { arm, configure, begin, tick, preview, cancel };
  }
  return { create, presets, normalizeCustom, defaultCustom: normalizeCustom(), makeSpec, frequency };
})();
