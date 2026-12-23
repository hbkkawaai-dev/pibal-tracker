# iPhoneのピント保持検証（既存Web版から独立）

Expo Go + expo-camera の最小試作。計測・音・コンパス・CSVは含まない。ルートのPIBAL Trackerやそのショートカットは変更しない。

## iPhoneで開く

1. App Storeで無料の **Expo Go** を入れる。
2. [検証用の入口](https://hbkkawaai-dev.github.io/pibal-tracker/experiments/expo-focus/) をSafariで開き、「Expo Goでカメラ検証を開く」を押す。
3. カメラを許可する。マイク・写真への許可は不要。
4. 遠景を映して「1回AF → 保持を試す」。鮮明になるのを待ち、近い物を画面に入れても遠景のピントが変わらないか確認する。「連続AFに戻す」と比較する。
5. 取得されたレンズ候補で同じ試験を行い、実際の風船でも確認する。望遠が候補に出るか、画角が変わるかは実機で確認する。3倍のデジタルズームを望遠選択として扱わない。
6. 目視の結果を選び、「検証結果をテキストで共有」からコピーして開発チャットへ貼る。機種名・遠景での合焦・風船での挙動も追記する。

起動できない場合は [Snack](https://snack.expo.dev/MCYXJ-qIJMOh9sGKWNXPr) の「My device」で表示されるQRを、別画面からiPhoneカメラで読み取る。SDK非対応の案内が出る場合は、Expo Goの対応SDKを確認する。WebプレビューではiOSカメラ制御の検証にならない。

**作成時、SnackのiOS配信エンドポイントから「Monthly Updating Usersが無料枠の上限を超過」というHTTP 429応答が返った。** Snackの保存・編集画面・ZIP取得は成功しているが、リンクだけでの実機起動は確認できていない。課金せず試すには、以下のWindowsからの直接起動を使う。

## Windowsから直接起動する（Snack配信を使わない）

初回にWindowsへNode.js 24 LTS、iPhoneへ無料のExpo Goを入れる。リポジトリをダウンロード／cloneし、PowerShellでこのディレクトリへ移動する。

```powershell
cd pibal-tracker\experiments\expo-focus
npm install
npx expo login
npm start
```

Expoの無料アカウントを使い、必要に応じてExpo Goにも同じアカウントでログインする。PCとiPhoneを同じWi-Fiに接続し、ターミナルのQRをiPhoneのカメラで読み取る。Windowsファイアウォールの確認が出たら、使用中の信頼できるプライベートネットワークでNode.jsの通信を許可する。接続できない場合はゲストWi-Fiの端末間通信制限も確認する。テスト終了はPCで `Ctrl+C`。

この方法では、検証中はPCと開発サーバーの起動が必要。EAS Updateの配信枠・Mac・有料Apple登録・自前の署名は使わない。既存の公開Web版はこのサーバーと無関係に引き続き利用できる。

WindowsでのMac/Xcode、自前の署名、Apple Developer有料登録、7日ごとの再署名は不要。初回のExpo Go導入とネット接続は必要。Expo Go本体の更新や将来のSDK対応作業まで不要になるわけではない。この試作は本番用アプリではない。

## 検証できる範囲

- **連続AF** と **1回AF、その後保持** の要求。再度ボタンを押すとAFをかけ直す。
- カメラが公開するレンズ一覧と選択要求。選択した画角や保持の実状態は目視で確認する。
- **レンズ位置を直接指定する手動ピント・無限遠固定は非対応**。ピント位置のスライダーは付けていない。小さい風船へ確実に合焦する保証もない。遠景で1回AFして保持できるかをまず確認する。
- Expo Goには独自Swiftを追加できない。直接レンズ位置を制御する要件には、別途ネイティブビルドと配布方式の検討が必要。

要求を送ったことと、実際に合焦・保持したことを区別して表示する。expo-cameraから合焦完了やレンズ位置のフィードバックは得ていない。レンズ切替・バックグラウンド移行・復帰・再起動で連続AFへ戻す。撮影・録画・測風データの保存や自動送信はしない。共有操作のみ、利用者が選んだアプリに検証テキストを渡す。

## 構成と根拠

Windowsで起動する場合は `package.json`・`app.json`・`index.js` を使用する。Snack版と同じカメラのソースを使う。

- `App.js`: カメラ、権限、AF操作、レンズ一覧、目視結果と共有。
- `focus-controller.js`: 再AFのため連続AFへ戻してから300ms後に1回AFを要求。古いタイマーを世代番号で無効化する。この300msは合焦待ち時間ではない。
- `snack.json`: SDK・依存関係・保存済み匿名Snackの起動URL。公開ソースと同内容を保存したもの。ユーザーのExpoアカウントに紐付く所有物ではない。

SDK 58 / expo-camera ~58.0.15で、ネイティブ実装の `autofocus="off"` は `continuousAutoFocus`、`"on"` は `autoFocus`（1回）に対応する。通常の「on/off」という語感と異なるため逆転させない。

- [FocusModeのSwift実装](https://github.com/expo/expo/blob/sdk-58/packages/expo-camera/ios/Current/CameraEnums.swift)
- [iOSへのプロパティ反映](https://github.com/expo/expo/blob/sdk-58/packages/expo-camera/ios/CameraViewModule.swift)
- [CameraViewのAPI](https://docs.expo.dev/versions/latest/sdk/camera/)

SDK58のレンズは `{deviceType, localizedName}`。`selectedLens` には `deviceType` を渡し、`localizedName` は表示専用とする。旧形式の文字列一覧も読み取れるが、他SDKでの動作を保証するものではない。

## 再検証・更新

リポジトリルートで `node --test`。AF再要求、取り消し、古いタイマー、破棄後の通知、レンズ識別子を検証する。iOS実機での保持・合焦・望遠動作はPCテストでは検証できない。

作成時の検証結果:

- `node --test`: 既存26件 + 試作4件、計30件成功。
- JSX変換とReactの模擬カメラで、AF切替、再AF、deviceTypeによるレンズ選択、非表示中の要求取り消し、復帰、結果共有、カメラエラーと再起動、権限拒否、Webでの起動案内を確認。
- Snack側の依存解決を確認し、保存後のダウンロードZIPの2ソースがリポジトリのソースと同一であることを確認。
- ローカル起動用の依存関係をインストールし、`npx expo export --platform ios` で602モジュールを含むiOS向けHermes JavaScriptバンドルの生成に成功。ネイティブアプリのビルドや実機動作確認を意味しない。
- 入口ページの320/393/852px幅での配置と、保存済みExpo Go URLとの一致を確認。
- **iPhone実機での起動・合焦・ピント保持・望遠の画角は未検証**。この試作を使って確認する。

ソース更新時はSnackに `App.js` と `focus-controller.js` を同時に保存し、SDKとexpo-cameraの互換性を確認する。`snack.json` と入口・この文書のリンクも更新する。既存Web版のファイルは編集しない。
