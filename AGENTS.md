# cap-highlight-studio

キャップ野球のハイライト動画を作るツール。使い方は `README.md`。

**試合の URL と動画からハイライトを作るとき**は、先に `.agents/skills/make-highlight/SKILL.md` を最後まで読み、その順に進める。

## コマンド

初回だけ `npx yarn@1.22.22 install` を実行する。`yarn` が無ければ、以下の `yarn` を `npx yarn@1.22.22` に読み替える。

| コマンド | すること |
|---|---|
| `yarn clip new <試合のURL> <動画>... [--title 名前]` | 編集を作り、試合と動画を登録する。動画は試合の順に並べる |
| `yarn clip atbats <編集>` | 打席を、結果と前後の状態つきで並べる |
| `yarn clip sheet <編集> <動画id> --from 秒 --to 秒 --step 秒` | 時刻入りの一覧画像を作る |
| `yarn clip strip <編集> <動画id> <秒>... --step 秒` | 指定した時刻からの連続写真を、1行に1つずつ作る |
| `yarn validate projects/<編集>/project.json` | 編集データを確かめる |
| `yarn clip export <編集>` | mp4 に書き出す |
| `yarn clip check <編集>` | 書き出した動画の、各判定の直前と直後を画像にする |
| `yarn start` | 画面を開く（人が確かめて直すとき） |

- `<編集>` は `projects/` の中のフォルダ名、`<動画id>` は `v1` など
- `sheet` と `strip` は `--columns 数` と `--crop 左,上,幅,高さ`（画面に対する割合）も使える。画像の左上の数字が、元の動画の先頭からの秒数
- Windows PowerShell で文書や `project.json` を読むときは、`Get-Content -Encoding UTF8` を使う（付けないと文字化けする）
- 1回に作れるのは400コマまで。長い動画の全体は1分以上かかることがあるので、バックグラウンドで動かす
- 画像の保存先は `画像: <パス>` と出る。**必ず画像として開いて、目で見る**

## 編集データを書き換えるとき

1つの編集は `projects/<slug>/project.json`。型は `src/core/schema.ts`。画面を開いたままでも書き換えてよい（画面が読み直す。画面に未保存の変更があれば、どちらを残すか利用者が選ぶ）。

**書き換えたら必ず実行する:**

```bash
yarn validate projects/<slug>/project.json
```

1行に1件ずつ出る。`error` があれば直す。`warning` は内容を確かめる。

### 守ること

- `game` は取り込んだ値なので変えない。直すときは `corrections` か `overrides` を使う
- 元の動画のファイルは書き換えない。`sources` は `yarn clip new` か画面から追加する
- 時刻はすべて、元の動画の先頭からの秒数

### 打席を選ぶ

`game.atBats` から選び、`scenes` に足す。動画に出る順は `scenes` の並び。

```jsonc
{
  "id": "last-2-5", // 打席の id と同じにする
  "atBatId": "last-2-5", // 先攻か後攻-巡目-打順
  "clips": [{ "sourceId": "v1", "in": 120.5, "out": 129 }], // 使う範囲。複数でもよい
  "pitches": [
    { "sourceId": "v1", "time": 104, "resultTime": 105.4, "call": "ball", "type": 9 },
    { "sourceId": "v1", "time": 123, "resultTime": 125.2, "call": "inPlay", "type": 2 }
  ],
  "startCount": { "ball": 0, "strike": 0 }, // 最初の投球より前のカウント
  "overrides": []
}
```

動画の左上の題名は `eventTitle`、チームの略称と色は `teams` で決める。

### 投球を足す

- `time` は投げた瞬間、`resultTime` は判定が分かった瞬間。並びは時刻の順
- `call`: `ball` `called`（見逃し） `swing`（空振り） `foul` `inPlay`（打球） `balk`
- `type`: 球種の番号。`src/core/labels.ts` を見る。分からなければ `null`
- 最後の球の `resultTime` で、打席結果と打席後の状態に変わる。最後の球の時刻は必須
- 投球を途中に足したり消したりしたら、`overrides` の `n` も合わせて直す

### 表示を直す

| 直したいこと | 使うもの |
|---|---|
| スコアの間違い（選手名、投手、打者、結果、打席後のアウト・走者・得点） | `corrections`。後の打席にも効く |
| 打席の途中の進塁（暴投など）、1シーンだけの例外 | そのシーンの `overrides` |

```jsonc
"corrections": {
  "players": { "123": "表示名" },
  "atBats": { "last-2-5": { "resultCode": 6, "after": { "outs": 1, "bases": [false, true, false], "score": { "last": 2 } } } }
}
// 1球目の判定から、走者を二塁にする
"overrides": [{ "from": { "at": "result", "n": 1 }, "field": "bases", "value": [false, true, false] }]
```

`from` は `{"at":"start"}`、`{"at":"pitch","n":1}`、`{"at":"result","n":1}`。同じ `field` が複数あれば後のものが勝つので、時刻の順に並べる。アウト、走者、得点、カウントの `overrides` は、打席結果が出ると終わる。

## 開発するとき

- `any`、残った `console.log`、テストのない機能追加は禁止。画面の通信と状態は `use*.ts` に置く
- `src/core` は画面にも通信にも依存させない。プレビューと書き出しは同じ `src/video` を使う
- サーバーは `127.0.0.1` だけで待ち受ける。scoresheet には GET だけを送る
- `remotion` と `@remotion/*` は、同じ版に固定する
- コミット前に `yarn type-check && yarn lint && yarn test`
- 選手の実名、試合の動画、大会のロゴをリポジトリに入れない
