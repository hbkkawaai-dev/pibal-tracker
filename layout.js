/* 縦横表示、回転ロック時の映像補正、計測中のカメラ大画面。 */
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const select = $('layoutMode'), hint = $('layoutHint'), camera = document.querySelector('.camera');
  const storageKey = 'pibal-layout-mode-v1';
  let recording = false, focus = false;
  try { if (localStorage.getItem(storageKey) === 'landscape-left') select.value = 'landscape-left'; }
  catch (_) {}
  function resizeVideo() {
    // transform後の見た目の寸法ではなく、カメラ枠のローカル寸法を使う。
    camera.style.setProperty('--camera-width', camera.clientWidth + 'px');
    camera.style.setProperty('--camera-height', camera.clientHeight + 'px');
  }
  function updateLayout() {
    const left = select.value === 'landscape-left';
    const manual = left && window.innerHeight >= window.innerWidth;
    const landscape = manual || window.innerWidth > window.innerHeight;
    document.body.classList.toggle('manual-landscape', manual);
    document.body.classList.toggle('landscape-layout', landscape);
    document.body.style.setProperty('--view-height', (manual ? window.innerWidth : window.innerHeight) + 'px');
    hint.textContent = left ? '↶ 端末の上部が左に来るよう、反時計回りに90°回して使ってください。'
      : landscape ? '横向き表示中。カメラと操作欄を左右に表示しています。' : '横向きにも対応しています。回転ロック中は「横・左90°」を選んでください。';
    resizeVideo(); window.PIBALHeadingUI?.refresh();
  }
  function refreshHud() {
    for (const [target, source] of [['focusHeading','heading'],['focusElev','elev'],['focusElapsed','elapsed'],['focusCount','count'],['focusCue','soundCue'],['focusCompassStatus','compassStatus']]) $(target).textContent = $(source).textContent;
    $('focusCameraToggle').textContent = $('cameraBtn').textContent;
    $('focusCameraStatus').textContent = $('cameraStatus').textContent;
    const zoom = $('zoom'), focusZoom = $('focusZoom');
    for (const key of ['min','max','step','value','disabled']) focusZoom[key] = zoom[key];
    $('focusZoomLabel').textContent = $('zoomLabel').textContent;
  }
  function setFocus(value) {
    focus = !!value && recording;
    document.body.classList.toggle('recording-focus', focus);
    $('focusCamera').disabled = !recording;
    resizeVideo(); refreshHud();
  }
  window.PIBALLayout = {
    setRecording(value) { recording = !!value; setFocus(recording); },
    setFocus,
    refresh: refreshHud
  };
  $('focusCamera').onclick = () => setFocus(true);
  $('focusExit').onclick = () => setFocus(false);
  $('focusStop').onclick = () => $('stop').click();
  $('focusCameraToggle').onclick = async () => { await $('cameraBtn').onclick(); refreshHud(); };
  $('focusZoom').oninput = () => { $('zoom').value = $('focusZoom').value; $('zoom').oninput(); refreshHud(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && focus) setFocus(false); });
  const hudObserver = new MutationObserver(() => { if (focus) refreshHud(); });
  for (const id of ['heading','elev','elapsed','count','soundCue','cameraBtn','cameraStatus','zoomLabel','compassStatus']) hudObserver.observe($(id), { childList: true, subtree: true, characterData: true });
  hudObserver.observe($('zoom'), { attributes: true });
  if (window.ResizeObserver) new ResizeObserver(resizeVideo).observe(camera);
  select.addEventListener('change', () => { try { localStorage.setItem(storageKey, select.value); } catch (_) {} updateLayout(); });
  window.addEventListener('resize', updateLayout);
  window.addEventListener('orientationchange', updateLayout);
  updateLayout(); refreshHud();
})();
