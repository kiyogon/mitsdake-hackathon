# プロトタイプ開発ナレッジ

> プロトタイプ作成時に発生した問題と解決策

## 問題1: PCブラウザでスワイプできない

**現象**: CSS `scroll-snap` を使った横スクロールが、PCブラウザのマウスでは動作しない

**原因**: `scroll-snap` はタッチデバイス向け。PCのマウスホイールは縦スクロールのみ

**解決策**: JavaScriptでマウスドラッグイベントを実装
```js
// mousedown → mousemove → mouseup でドラッグ処理
// touchstart → touchmove → touchend でタッチ処理
```

## 問題2: スマホサイズにならない

**現象**: `body { width: 375px }` にしても、子要素がはみ出て見える

**原因**: bodyの外側にコンテンツが見える。bodyの幅制限だけでは不十分

**解決策**: コンテナ要素でラップして `overflow: hidden`
```css
.phone-frame {
  width: 375px;
  height: 100vh;
  max-height: 812px;
  margin: 0 auto;
  overflow: hidden;
  position: relative;  /* 子要素のabsolute基準 */
}
```

## 問題3: モーダルがフレーム外に表示される

**現象**: `position: fixed` のモーダルがphone-frameの外に配置される

**原因**: `fixed` はビューポート基準。phone-frame内に収まらない

**解決策**: `position: absolute` + phone-frameに `position: relative`
```css
.modal {
  position: absolute;  /* fixed ではなく absolute */
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
}
```

## 問題4: スライダー構造

**正しい構造**:
```html
<div class="phone-frame">
  <div class="slider">           <!-- overflow: hidden -->
    <div class="slider-inner">   <!-- display: flex, transform で移動 -->
      <div class="screen">...</div>
      <div class="screen">...</div>
    </div>
  </div>
  <!-- モーダル類はここ（phone-frame内、slider外） -->
</div>
```

**ポイント**:
- `slider`: 表示領域を制限（overflow: hidden）
- `slider-inner`: 全画面を横並び（flex）、transformで移動
- `screen`: 各画面（flex: 0 0 375px）
- モーダル: slider外、phone-frame内に配置

## チェックリスト

プロトタイプ作成時に確認すること：

- [ ] phone-frameでラップしているか
- [ ] phone-frameに `position: relative` があるか
- [ ] モーダル/パネルは `position: absolute` か
- [ ] スワイプはJSで実装しているか（CSS scroll-snapは避ける）
- [ ] slider-innerにtransformアニメーションがあるか
