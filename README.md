# 銀座・森永地球儀ネオン（1953年初代 / 1960年代〜1983年 改修版）＋ 銀座不二越ビル 3D再現

1953年（昭和28年）4月〜1983年（昭和58年）にかけて東京・銀座5丁目（銀座不二越ビル屋上／現・アルマーニ銀座タワー跡地）にそびえ立っていた **「森永地球儀ネオン」** と、その土台となった2世代の **「銀座不二越ビル」**（1953年旧ビル地上8階／1960〜61年建替新ビルSRC造地上9階・地下3階）を、当時の一次写真・記録映像・公式資料に基づいて考証・再現したインタラクティブ3Dビューアーおよび binary glTF 2.0 (`.glb`) 生成プロジェクトです。

操作パネル（または `?era=1953|1960s`、`?env=night|rain|dusk|day`、`?flash=cam|all|off`、`?palette=photo|seven`、`?bandAngle=<rad>`、`?preset=bldg|front|macro|...`）から **1953年初代（横山操デザイン）** と **1960年代〜1983年 改修版（日東広告工業デザイン・縦縞と赤白の帯）** をリアルタイムに切り替え・比較できます。

- **ライブデモ (GitHub Pages)**: https://teduryu.github.io/morinaga-ginza-globe-neon/
- **実物再現ロードマップ・台帳**: [docs/FIDELITY_PLAN.md](./docs/FIDELITY_PLAN.md)
- **監査是正台帳（全86項目）**: [docs/AUDIT_REMEDIATION_PLAN.md](./docs/AUDIT_REMEDIATION_PLAN.md)

## 主な特徴

- **1960年代〜1983年 改修版（日東広告工業 設計・製作）**
  - 日本サイン協会『INTERNET NEOS』第137号証言、小津安二郎『秋刀魚の味』（1962年）昼間カラー映像、1963年IMPC記録映像、1964年British Pathéカラー映像、1966年12月銀座8mmカラー映像、1968年TBSスパークル夜景映像、1971年銀座四丁目夜景写真、1983年解体記録写真に準拠
  - 帯、文字、管の向き、頂部、暗い縞の色は、1967〜71年ごろの写真に合わせている（[ADR-005](./docs/ADR/ADR-005-1960s-photo-measurements.md)）
  - **縦縞の球体**: 山形に折れた白い縞24条と暗い縞24条。白い縞には縦の管が6本ずつ並び、継ぎ目が左右の面で半段ずれる。暗い縞は青緑と黄緑が1つおきに光り、消えると茶色から黒に見える。もう一方の配色は、以前の版が1964年の映像から読んだ琥珀色
  - **点滅（デフォルト「実物点滅」・12秒4段階）**: 順番と間隔は以前の版が1963〜68年の映像から読んだもので、写真では確かめられていない
    1. **Phase 1（0.0〜3.5秒）**: 白い縞、帯の地と縁、文字とエンゼルマーク（1971年の夜景と同じ状態）
    2. **Phase 2（3.5〜7.0秒）**: 帯の地と縁が消え、文字とエンゼルマークが残る
    3. **Phase 3（7.0〜9.5秒）**: 白い縞が消え、暗い縞が光る
    4. **Phase 4（9.5〜12.0秒）**: すべての縞と帯が光る（NEOS 137号の夜の写真と同じ状態）
  - **赤道の帯**: 球から約1.4 m離れて回る（`BAND_R_1960S = 7.43 m`、高さ2.0 m）。「森永ミルクキャラメル」は赤い地に白い文字、「森永チョコレート」は白い地に赤い文字。地の管は縦向きで、文字ごとの板の間は光らない
  - **エンゼルマーク**: 1951〜1986年の6代目のマークを描いた板2枚。帯の上下にはみ出す
  - **頂部と脚元**: 下の段に白い灯、上の段に赤と電球色の灯が並ぶシャンデリア形の頂部。6本の脚の足元にも白い灯
- **1953年 初代（横山操 設計 / 不二ネオン・朝日電装 施工）**
  - 球体直径 40尺（12.12 m・ADR-001 1954年電気学会一次論文準拠）、ネオン塔高 49尺（14.85 m）、地上高 140尺（42.4 m）→ 銀座不二越ビル屋上高 91尺（27.6 m）
  - 経線36本 × 緯線17段（10度おき）の白色ネオン球体グリッド、波打つ軽金属板の外板、二重線の星16個と小さな丸い灯、鉄骨の柱と平たい灯の頂部（ADR-004、写真準拠）、30段銅フィンガ式点滅（12秒周期：簾落し・横開き・文字書・全点灯フィナーレ、東日本50Hz交流脈動・管種応答差・接点チャタリング再現）
  - 赤道回転立体ラチス環（`BAND_R = 8.05 m`）に、1950年代森永ホーロー看板準拠のカスタム末広がり箱文字（表「森永ミルクキャラメル」／裏「森永チョコレート」）。夜は画の面全体が赤く光り、昼は暗い赤の面に明るい縁が見える
- **共通構造・銀座不二越ビル（1953年旧8階／1960年代新9階・2世代自動切替）**
  - 6本脚正六角形トラス架台＋台形コンクリート基礎台、回転リングギア・ピニオン・スリップリング、球体内の保守歩廊・250台分散ネオントランス（屋上の足場と点滅器室は1960年代版のみ）
  - 年代切替に連動して1953年旧ビル（地上8階・暗色矩形ブロック＋打ち抜き窓）と1960〜61年建替新ビル（SRC造地上9階・地下3階・白水平スパンドレル＋連続リボン窓）を自動切替。晴海通り側・すずらん通り側の非対称二面意匠、角の「山一證券」縦看板、2段構成ペントハウスを再現（建物・ネオン単体の再現に集中するため、周辺の街並み・路面・ランドマークは除外）
- **高品位リアルタイム描画 & 操作性**
  - ゼロビルドのネイティブ ES Modules + Three.js r128
  - WebGL2 4倍MSAAオフスクリーンバッファ＋FXAA平滑化付きマルチパス選択的ブルーム、距離別LODサッシ切替
  - 年代切替（1953年初代 / 1960年代改修版）、夜景／雨夜／夕景／昼間検査、実物点滅／全点灯／消灯、11種カメラプリセット、マウス・マルチタッチ対応

## ディレクトリ構成

```text
.
├── index.html                    # UIシェル（HUD・年代切替・設定パネル・ES Modulesエントリ）
├── docs/
│   ├── FIDELITY_PLAN.md          # 全28項目の実物再現台帳 (M-01〜M-28)
│   ├── AUDIT_REMEDIATION_PLAN.md # 監査是正台帳（全86項目・PR #25〜#32）
│   └── ADR/                      # 一次資料の考証判断記録 (ADR-001〜005)
├── data/
│   └── glyph_paths.json          # 1950年代森永カスタム箱文字・ガラス曲げネオン座標データ
├── src/
│   ├── constants.js              # 歴史寸法（1953年/1960年代）・ネオン配色・カメラプリセット
│   ├── main.js                   # シーン初期化・年代切替・UIバインド・アニメーションループ
│   ├── core/
│   │   ├── renderer.js           # WebGLRenderer・PMREM環境光・4x MSAA + FXAA選択的ブルーム
│   │   ├── materials.js          # PBRマテリアル・経年ウェザリング・配色切替
│   │   └── geometry.js           # 球面座標・山形鋼・ネオン管・金物インスタンシング
│   ├── builders/
│   │   ├── truss.js              # 6本脚架台・回転ギア・保守歩廊・250台トランス
│   │   ├── globe.js              # 1953年初代 球体金属外板・36×17グリッド・星と丸い灯・頂部の鉄骨柱と平たい灯
│   │   ├── lettering.js          # 1953年初代 赤道立体ラチス回転環・切り抜き箱文字
│   │   ├── globe1960s.js         # 1960年代改修版 山形の縦縞・縦の管・2段の灯の頂部・脚元の灯
│   │   ├── lettering1960s.js     # 1960年代改修版 赤白の帯・縦の管・文字・6代目エンゼルマーク
│   │   └── building.js           # 銀座不二越ビル（1953年旧8階／1960年代新9階・塔屋・銀座5丁目路面・LOD）
│   └── controls/
│       ├── camera.js             # 軌道カメラ・ピンチズーム・2本指パン・11種プリセット
│       └── flasher.js            # 実物準拠カム点滅器（1960年代12秒4フェーズ / 1953年30段銅フィンガ式：簾落し・横開き・文字書）
└── scripts/
    ├── verify_viewer.mjs         # ゼロ依存 Headless Chromium 定点回帰検証スクリプト
    └── build_glb.py              # binary glTF 2.0 (.glb) エクスポーター
```

## ローカル実行・自動検証

ビルド不要です。任意の静的HTTPサーバーでルートディレクトリを配信してください。

```bash
python3 -m http.server 8000
# ブラウザで http://localhost:8000 を開く
# クエリパラメータ: ?era=1953|1960s, ?env=night|rain|dusk|day, ?flash=cam|all|off, ?palette=photo|seven, ?bandAngle=<rad>, ?preset=bldg|front|macro|..., ?t=<sec>, ?rot=0
```

変更後の回帰チェック（コンソールエラー0件・LOD境界・定点撮影）：

```bash
node scripts/verify_viewer.mjs
node scripts/verify_viewer.mjs --screenshots  # verify_out/ に定点PNGを保存
```

## GLB (glTF 2.0) モデルの生成

Blender 等で読み込める単一バイナリ `.glb` を再生成できます。

```bash
# 1953年初代（デフォルト）
python3 scripts/build_glb.py --era 1953 --preview verify_out/glb_preview_1953.png
# -> dist/morinaga_ginza_globe_neon_1953.glb

# 1960年代〜1983年 改修版（縦縞・赤白の帯・6代目エンゼルマークUV・9階新ビル）
python3 scripts/build_glb.py --era 1960s --preview verify_out/glb_preview_1960s.png
# -> dist/morinaga_ginza_globe_neon_1960s.glb
```

## 参考一次資料

- **実物点滅挙動（記録映像）**:
  - 1966年12月 銀座8mmカラー映像（[YouTube](https://www.youtube.com/watch?v=qj7xVPI8_MM)）— 赤道白ネオン帯＆上下ローズピンク縁の全消灯・再点灯サイクル、赤文字＋白エンゼル盤面残照、頂部赤白クラウンの瞬きを確認
  - 1964年 British Pathé 銀座カラー映像（[YouTube](https://www.youtube.com/watch?v=Ky99W_2BtBk) / [昼間版](https://www.youtube.com/watch?v=6cj8Y2wRgpA)）— 球体縦縞のミントホワイト⇔アンバーゴールド2系統切替を確認
  - 1963年 IMPC 記録映像「THE GINZA'S NEONSCAPE」（[YouTube](https://www.youtube.com/watch?v=tKgQvu1_-qk)）— 交互12条点灯⇔全24条一斉点灯、頂部のビーズ状点滅を確認
  - 1968年 TBSスパークル数寄屋橋夜景映像（[YouTube](https://www.youtube.com/watch?v=_mqYSRVaEGk)）
- **森永6代目エンゼルマーク（1951〜1986年）**:
  - 森永製菓公式 沿革・エンゼルマークの変遷（[公式ページ](https://www.morinaga.co.jp/company/about/history.html)）
  - 森永デジタルミュージアム（[銀座・森永地球儀ネオン](https://www.morinaga.co.jp/museum/history/detail/product/169)）
  - 商標登録アーカイブ（[森永エンゼルマークの変遷](https://shohyo-toroku.com/blog/archives/649.html)）
- **構造・外装・寸法**:
  - 日本サイン協会『INTERNET NEOS』第137号「NEONミュージアム─１ 銀座名物だった森永の地球儀ネオン塔」（[記事](https://www.sign-jp.org/98/neos137/museum.html) — 小野博之氏証言・改修版夜景近接・解体写真）
  - 坂上達夫「ネオンサインの現況」『電気学会雑誌』第74巻第791号（1954年8月）、pp. 991–994（[J-STAGE](https://www.jstage.jst.go.jp/article/ieejjournal1888/74/791/74_791_991/_article/-char/ja/)）
  - 小津安二郎監督『秋刀魚の味』（1962年）銀座ロケ昼間カラー映像（改修版 24条山形縦縞・白帯赤文字・頂部クラウン）
  - Wikimedia Commons（[Ginza, Tokyo, Japan 1971](https://commons.wikimedia.org/wiki/File:842b_Ginza,_Tokyo,_Japan_1971_(51421452983).jpg) / [Morinaga Ginza Neon sign 1953-04-20](https://commons.wikimedia.org/wiki/File:Morinaga_Ginza_Neon_sign_19530420-2.JPG)）
  - 彰国社『建築写真文庫 75 看板と広告塔』屋上近接写真
  - 昭和館デジタルアーカイブ（[数寄屋橋交差点](https://search.showakan.go.jp/search/photo/detail.php?id=90255432)）

## License

[MIT License](./LICENSE)
