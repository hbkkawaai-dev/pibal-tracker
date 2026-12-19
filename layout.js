/* 自動の縦横表示と、端末を左へ90°回して使う専用モード。 */
'use strict';
(() => {
  const select = document.getElementById('layoutMode');
  const hint = document.getElementById('layoutHint');
  const storageKey = 'pibal-layout-mode-v1';
  try { if (localStorage.getItem(storageKey) === 'landscape-left') select.value = 'landscape-left'; }
  catch (_) { /* 保存を拒否されてもモードは利用できる。 */ }
  function updateLayout() {
    const left = select.value === 'landscape-left';
    const manual = left && window.innerHeight >= window.innerWidth;
    const landscape = manual || window.innerWidth > window.innerHeight;
    document.body.classList.toggle('manual-landscape', manual);
    document.body.classList.toggle('landscape-layout', landscape);
    document.body.style.setProperty('--view-height', (manual ? window.innerWidth : window.innerHeight) + 'px');
    hint.textContent = left
      ? '↶ 端末の上部が左に来るよう、反時計回りに90°回して使ってください。'
      : landscape ? '横向き表示中。カメラと操作欄を左右に表示しています。' : '横向きにも対応しています。回転ロック中は「横・左90°」を選んでください。';
  }
  select.addEventListener('change', () => {
    try { localStorage.setItem(storageKey, select.value); } catch (_) {}
    updateLayout();
  });
  window.addEventListener('resize', updateLayout);
  window.addEventListener('orientationchange', updateLayout);
  updateLayout();
})();
