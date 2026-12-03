# フルーツなげっこ

パンダとナマケモノが障害物ごしに果物を投げ合う2D対戦ゲーム。斜め上から見下ろす視点。
HTML・CSS・JavaScript だけで作っていて、外部のライブラリや画像ファイルは使っていない。

**遊ぶ：** https://kishimoto5300.github.io/Portfolio/fruit-nagekko/ （PC・スマホ・タブレットのブラウザで動く。スマホは横向き推奨）

構想と仕様の判断は岸本、コードと数値の設計は生成AI（Claude）が担当した。

**詳しい説明：** [PORTFOLIO.md](PORTFOLIO.md)（世界観、キャラ紹介、工夫した点、課題、数値と式、AIを使った難易度調整）

## ファイル

| ファイル | 中身 |
|---|---|
| `フルーツなげっこ.html` | 遊ぶ用。下の3つをまとめた完成品。ダブルクリックでブラウザが開く |
| `index.html` | GitHub Pages で開いたときに `フルーツなげっこ.html` へ移動するためのページ |
| `logic.js` | ゲームのルール。座標系、キャラと武器の数値、障害物とステージ、弾道と当たり判定、ラウンドの進行、CPUのAI。画面に依存しないので Node.js でも動く |
| `game.js` | 画面と操作。透視投影での描画（Canvas 2D）、キャラの描画、エフェクト、キーボード・タッチ・ゲームパッドの入力、効果音とBGM（Web Audio API）、メニューとずかん |
| `template.html` | 画面の骨組み（HTML）と見た目（CSS）。`/*LOGIC*/` と `/*GAME*/` の位置にJSが入る |
| `build.py` | 3つをまとめて `フルーツなげっこ.html` を作り直す |
| `PORTFOLIO.md`、`images/` | 作品の説明資料と、その図 |

## 改造したら

```
python build.py
```

で `フルーツなげっこ.html` が上書きされる。

よく触りそうな場所（どれも `logic.js`）:

- `CHARS`：キャラの移動速度・体力・当たり判定の半径
- `WEAPONS`：武器ごとの弾速・発射数・威力・クールダウン・カーブ量・ロブの滞空時間
- `OBST`：障害物の大きさと高さ（直進弾の高さは `SHOT_Y = 38`）
- `STAGES`：ステージの配置（片側だけ書き、中心まわりの点対称で複製する）
- `AI_LEVELS`：CPUの強さ（反応の速さ、弾に気づく確率、狙いのぶれ など）

## Node.js でCPU同士を戦わせる

`logic.js` は `require` できるので、描画なしで対戦を回せる。

```js
const G = require('./logic.js');
const s = G.createMatch({ chars: ['panda', 'sloth'], stage: 'random', seed: 1 });
const ai = [G.createAI('normal', 1), G.createAI('normal', 2)];
while (s.phase !== 'matchEnd') {
  G.step(s, [G.aiInput(s, 0, ai[0], G.DT), G.aiInput(s, 1, ai[1], G.DT)], G.DT);
  s.events.length = 0;
}
console.log('勝ち:', s.players[s.matchWinner].char);
```
