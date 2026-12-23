import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, Pressable, SafeAreaView, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { createFocusController, normalizeLenses } from './focus-controller';

const BUILD = 'focus-probe-v1 / Expo SDK 58 / expo-camera ~58.0.15';
const choices = ['未判定', '保持できた', '保持できなかった'];

function Button({ title, onPress, disabled = false, selected = false }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }}
    disabled={disabled} onPress={onPress} style={[styles.button, selected && styles.selected, disabled && styles.disabled]}>
    <Text style={styles.buttonText}>{title}</Text>
  </Pressable>;
}

export default function App() {
  const [permission, requestPermission] = useCameraPermissions();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [cameraFailed, setCameraFailed] = useState(false);
  const [lensInfo, setLensInfo] = useState('');
  const [lenses, setLenses] = useState([]);
  const [lens, setLens] = useState(undefined);
  const [focus, setFocus] = useState({ autofocus: 'off', busy: false });
  const [result, setResult] = useState(choices[0]);
  const [attempts, setAttempts] = useState(0);
  const camera = useRef(null);
  const controller = useRef(null);
  const cameraGeneration = useRef(0);

  useEffect(() => {
    const control = createFocusController(setFocus);
    controller.current = control;
    const subscription = AppState.addEventListener('change', state => {
      cameraGeneration.current += 1;
      control.continuous();
      setReady(false);
      setActive(state === 'active');
      setLens(undefined);
      setLenses([]);
      setResult(choices[0]);
    });
    return () => { cameraGeneration.current += 1; subscription.remove(); control.dispose(); };
  }, []);

  async function cameraReady() {
    const token = cameraGeneration.current;
    setReady(true);
    setError('');
    try {
      const list = await camera.current?.getAvailableLensesAsync();
      if (token !== cameraGeneration.current) return;
      setLenses(normalizeLenses(list));
      setLensInfo(list?.length ? '' : 'レンズ一覧は取得できませんでした。標準カメラで試せます。');
    } catch (e) {
      if (token === cameraGeneration.current) setLensInfo(`レンズ一覧取得不可: ${e.message}`);
    }
  }

  function changeLens(id) {
    cameraGeneration.current += 1;
    controller.current?.continuous();
    setLens(id);
    setResult(choices[0]);
    setAttempts(0);
  }

  function once() {
    if (!ready || !active || focus.busy) return;
    setResult(choices[0]);
    setAttempts(value => value + 1);
    controller.current?.once();
  }

  async function shareResult() {
    try {
      await Share.share({ message: [
        'PIBAL Tracker ピント検証結果', BUILD,
        `端末OS: ${Platform.OS} ${Platform.Version}`,
        `日時: ${new Date().toISOString()}`,
        `選択要求レンズ: ${lens || '標準（OS選択）'}`,
        `取得レンズ: ${lenses.map(item => `${item.label} [${item.id}]`).join(', ') || '未取得'}`,
        `AF要求: ${focus.autofocus === 'on' ? '1回AF後の保持' : '連続AF'} / 今回の1回AF要求数: ${attempts}`,
        `利用者の目視判定: ${result}`,
        '補足（遠景で合焦したか／近い物を入れたとき／望遠など）: ',
        '※合焦・保持・レンズ切替の実状態をアプリから検出した結果ではありません。',
      ].join('\n') });
    } catch (e) { setError(`結果の共有に失敗: ${e.message}`); }
  }

  if (Platform.OS !== 'ios') return <SafeAreaView style={styles.page}><Text style={styles.text}>
    iPhoneのExpo Goで開いてください。ブラウザではiOSのピント保持を検証できません。
  </Text></SafeAreaView>;

  return <SafeAreaView style={styles.page}><ScrollView contentContainerStyle={styles.content}>
    <Text style={styles.title}>PIBAL ピント検証</Text>
    <Text style={styles.text}>別構成のカメラ試作。遠景に向けて「1回AF」を押し、鮮明になった後もピントが動かないか確認してください。</Text>
    {!permission?.granted ? <View>
      <Text style={styles.text}>カメラのみ使用します。写真・動画・測風データの保存や送信は行いません。</Text>
      <Button title="カメラを許可する" onPress={async () => {
        try { await requestPermission(); } catch (e) { setError(e.message); }
      }} />
      {permission && !permission.canAskAgain && <Button title="iPhoneの設定を開く" onPress={() => Linking.openSettings().catch(e => setError(e.message))} />}
    </View> : <>
      <View style={styles.preview}>
        {active && !cameraFailed && <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back"
          mode="picture" autofocus={focus.autofocus} selectedLens={lens}
          onCameraReady={cameraReady}
          onAvailableLensesChanged={event => setLenses(normalizeLenses(event.lenses))}
          onMountError={event => {
            cameraGeneration.current += 1;
            controller.current?.continuous(); setReady(false); setCameraFailed(true); setError(event.message);
          }} />}
        <View pointerEvents="none" style={styles.reticle}><View style={styles.ring} /></View>
        {!active && <Text style={styles.overlay}>復帰後、カメラを再開します</Text>}
      </View>
      <Text style={styles.status}>{focus.busy ? 'AFのかけ直しを準備中…' : focus.autofocus === 'on'
        ? '1回AFを要求済み → 合焦・保持は映像で確認' : '連続AFを要求中'}</Text>
      <View style={styles.row}>
        <Button title="連続AFに戻す" selected={focus.autofocus === 'off' && !focus.busy}
          disabled={!ready || !active} onPress={() => { controller.current?.continuous(); setResult(choices[0]); }} />
        <Button title="1回AF → 保持を試す" selected={focus.autofocus === 'on'}
          disabled={!ready || !active || focus.busy} onPress={once} />
      </View>
      <Text style={styles.text}>もう一度「1回AF」で合わせ直せます。ピント位置を直接動かすスライダーは、この構成では使えません。</Text>
      <Text style={styles.heading}>レンズ選択（実機から取得した候補）</Text>
      <Text style={styles.text}>選択は要求値です。画角の変化を確認してください。「3×」のデジタルズームは加えていません。</Text>
      <Button title="標準（OS選択）" selected={!lens} disabled={!ready || !active} onPress={() => changeLens(undefined)} />
      {lenses.map(item => <Button key={item.id} title={item.label} selected={lens === item.id}
        disabled={!ready || !active} onPress={() => changeLens(item.id)} />)}
      {!!lensInfo && <Text style={styles.text}>{lensInfo}</Text>}
      <Text style={styles.heading}>確認手順・結果</Text>
      <Text style={styles.text}>① 連続AFで遠景を映す。② 1回AFを押して鮮明になるのを待つ。③ 手など近い物を画面に入れ、遠景のピントが動くか比較する。④ 実際の風船でも確認する。レンズ切替・アプリ復帰後は連続AFに戻ります。</Text>
      {choices.map(value => <Button key={value} title={value} selected={result === value} onPress={() => setResult(value)} />)}
      <Button title="検証結果をテキストで共有" onPress={shareResult} />
    </>}
    {!!error && <><Text accessibilityRole="alert" style={styles.error}>{error}</Text>
      <Button title="カメラを再起動する" onPress={() => {
        cameraGeneration.current += 1; controller.current?.continuous(); setReady(false);
        setLens(undefined); setLenses([]); setResult(choices[0]); setCameraFailed(false); setError('');
      }} /></>}
    <Text style={styles.small}>{BUILD}。実際の合焦状態・レンズ位置は取得していません。映像で確認してください。</Text>
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#101925' },
  content: { padding: 16, paddingBottom: 36 },
  title: { color: '#fff', fontSize: 24, fontWeight: '700', marginBottom: 10 },
  heading: { color: '#fff', fontSize: 17, fontWeight: '600', marginTop: 18, marginBottom: 8 },
  text: { color: '#dbe7f5', fontSize: 15, lineHeight: 23, marginVertical: 8 },
  small: { color: '#acbdd1', fontSize: 12, lineHeight: 18, marginTop: 20 },
  status: { color: '#99ddff', fontSize: 15, marginVertical: 12 },
  preview: { width: '100%', height: 360, backgroundColor: '#000', overflow: 'hidden', borderRadius: 12 },
  reticle: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 28, height: 28, borderRadius: 14, borderColor: '#fff', borderWidth: 2 },
  overlay: { color: '#fff', padding: 16 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { backgroundColor: '#263c55', padding: 14, borderRadius: 8, marginVertical: 4, borderWidth: 1, borderColor: '#526980' },
  selected: { backgroundColor: '#174e68', borderColor: '#80dbff' },
  disabled: { opacity: 0.4 },
  buttonText: { color: '#fff', fontSize: 15 },
  error: { color: '#ffb9b9', marginVertical: 12 },
});
