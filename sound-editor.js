/* 下書きは端末内に保存し、確定用の依頼文はテキストで持ち出す。 */
'use strict';
window.PIBALSoundEditor = {
  create({ audio, isRecording }) {
    const $ = id => document.getElementById(id), storageKey = 'pibal-piano-draft-v1';
    const parts = [['pin', '10秒前・前「ピン」'], ['pon', '10秒前・後「ポーン」'], ['count', '3・2・1秒前（共通）'], ['zero', '0秒']];
    const names = ['ド', 'ド♯', 'レ', 'レ♯', 'ミ', 'ファ', 'ファ♯', 'ソ', 'ソ♯', 'ラ', 'ラ♯', 'シ'];
    const letters = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
    let custom = window.PIBALAudio.normalizeCustom();
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved?.version === 1) {
        custom = window.PIBALAudio.normalizeCustom(saved.custom);
        if (Number.isFinite(saved.volume)) $('soundVolume').value = String(Math.min(100, Math.max(0, saved.volume * 100)));
      }
    } catch (_) { /* 保存を拒否された環境でも調整・コピーは使える。 */ }
    const noteOptions = Array.from({ length: 49 }, (_, i) => {
      const midi = i + 48;
      return `<option value="${midi}">${letters[midi % 12]}${Math.floor(midi / 12) - 1}（${names[midi % 12]}）</option>`;
    }).join('');
    $('pianoNotes').innerHTML = parts.map(([key, name]) => `<div class="piano-note"><strong>${name}</strong>
      <div class="note-fields"><label for="${key}Pitch">音程<select id="${key}Pitch">${noteOptions}</select></label>
      <label for="${key}Duration">長さ（秒）<input id="${key}Duration" type="number" min="0.08" max="2" step="0.01" inputmode="decimal"></label>
      <label for="${key}Gain">強さ（%）<input id="${key}Gain" type="number" min="0" max="100" step="1" inputmode="numeric"></label></div>
      <button type="button" data-piano-part="${key}">${name}を試聴</button></div>`).join('');
    function paint() {
      for (const [key] of parts) {
        $(key + 'Pitch').value = custom[key].midi;
        $(key + 'Duration').value = custom[key].duration_s;
        $(key + 'Gain').value = Math.round(custom[key].gain * 100);
      }
      $('chimeGap').value = custom.chimeGap_s;
    }
    function refresh() {
      const volume = Number($('soundVolume').value) / 100;
      $('soundVolumeLabel').textContent = Math.round(volume * 100) + '%';
      const spec = window.PIBALAudio.makeSpec(custom, volume);
      $('soundSpec').value = 'PIBAL Trackerの通知音を、以下のJSONの設定で既定音として確定してください。\n'
        + '音色はBを基にしたピアノ風の合成音です。piano-soft-v1の倍音・減衰を維持し、音程はMIDI番号、強さは0〜1、長さと間隔は秒です。\n'
        + 'この設定を初期値にして、既存の音調整・試聴機能は維持してください。検証後、GitHub Pagesの公開版まで反映してください。\n\n'
        + JSON.stringify(spec, null, 2);
      try { localStorage.setItem(storageKey, JSON.stringify({ version: 1, custom, volume })); }
      catch (_) { /* 失敗しても書き出しを妨げない。 */ }
    }
    function changed() {
      const next = { chimeGap_s: Number($('chimeGap').value) };
      for (const [key] of parts) next[key] = { midi: Number($(key + 'Pitch').value), duration_s: Number($(key + 'Duration').value), gain: Number($(key + 'Gain').value) / 100 };
      custom = window.PIBALAudio.normalizeCustom(next); paint();
      $('soundPreset').value = 'custom';
      audio?.configure({ preset: 'custom', custom }); refresh();
    }
    $('pianoEditor').addEventListener('change', changed);
    for (const button of document.querySelectorAll('[data-piano-part]')) button.onclick = () => {
      if (isRecording()) return;
      $('soundPreset').value = 'custom'; audio?.configure({ custom, volume: Number($('soundVolume').value) / 100 });
      audio?.preview('custom', button.dataset.pianoPart);
    };
    $('pianoPreview').onclick = () => {
      if (isRecording()) return;
      $('soundPreset').value = 'custom'; audio?.configure({ custom, volume: Number($('soundVolume').value) / 100 }); audio?.preview('custom');
    };
    $('pianoReset').onclick = () => {
      if (isRecording()) return;
      custom = window.PIBALAudio.normalizeCustom(); paint(); $('soundPreset').value = 'custom'; audio?.configure({ preset: 'custom', custom }); refresh();
      $('soundStatus').textContent = '4種類の音をBベースの初期値に戻しました。';
    };
    $('copySoundSpec').onclick = async () => {
      refresh();
      try {
        if (!navigator.clipboard?.writeText) throw Error('手動コピー');
        await navigator.clipboard.writeText($('soundSpec').value);
        $('copySoundStatus').textContent = 'コピーしました。Codexにそのまま貼り付けて送ってください。';
      } catch (_) {
        $('soundSpec').focus(); $('soundSpec').select(); $('soundSpec').setSelectionRange(0, $('soundSpec').value.length);
        $('copySoundStatus').textContent = '下の文章を選択しました。長押しなどでコピーして、Codexに貼り付けてください。';
      }
    };
    paint(); refresh();
    return { settings: () => window.PIBALAudio.normalizeCustom(custom), refresh, lock: locked => { $('pianoEditor').disabled = locked; } };
  }
};
