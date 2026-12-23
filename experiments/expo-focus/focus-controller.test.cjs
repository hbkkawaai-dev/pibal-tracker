const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createFocusController, normalizeLenses } = require('./focus-controller');

function fixture() {
  const events = [];
  const callbacks = [];
  const cancelled = [];
  const control = createFocusController(event => events.push(event), callback => {
    callbacks.push(callback); return callbacks.length;
  }, id => cancelled.push(id));
  return { events, callbacks, cancelled, control };
}

test('1回AFを続けて要求しても一度連続AFに戻して再要求する', () => {
  const { events, callbacks, control } = fixture();
  control.once(); callbacks[0]();
  control.once(); callbacks[1]();
  assert.deepEqual(events.map(event => event.autofocus), ['off', 'on', 'off', 'on']);
});

test('レンズ切替・非表示・連続AFへの復帰で予約済みの1回AFを取り消す', () => {
  const { events, callbacks, cancelled, control } = fixture();
  control.once(); control.continuous();
  // Simulate a callback already queued before clearTimeout.
  callbacks[0]();
  assert.deepEqual(cancelled, [1]);
  assert.deepEqual(events.at(-1), { autofocus: 'off', busy: false });
  assert.equal(events.length, 2);
});

test('新しい要求を古いタイマーやアンマウント後の通知で上書きしない', () => {
  const { events, callbacks, control } = fixture();
  control.once(); control.once(); callbacks[0]();
  assert.equal(events.length, 2);
  control.dispose(); callbacks[1](); control.once(); control.continuous();
  assert.equal(events.length, 2);
});

test('SDK58はdeviceTypeで選択し、表示名を識別子にせず、古い文字列形式も扱う', () => {
  assert.deepEqual(normalizeLenses([
    { deviceType: 'telephoto-id', localizedName: '望遠' },
    { deviceType: 'wide-id', localizedName: '広角' },
    { deviceType: 'telephoto-id', localizedName: '望遠' },
    null, {}, '旧形式のレンズ名',
  ]), [
    { id: 'telephoto-id', label: '望遠' },
    { id: 'wide-id', label: '広角' },
    { id: '旧形式のレンズ名', label: '旧形式のレンズ名' },
  ]);
  assert.deepEqual(normalizeLenses(undefined), []);
});
