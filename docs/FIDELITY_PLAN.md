# Morinaga Ginza Globe Neon — Fidelity Plan (実物再現台帳)

銀座・森永地球儀ネオン（1953年初代／1960年代〜1983年改修版）および土台となる銀座不二越ビルを、一次資料と昭和期ネオン工学に基づき細部まで実物再現するための管理台帳です。

## 運用ルール

1. **1 PR = 1責務**: 光学・金物・考証・GLB同期を同一PRに混在させない。
2. **回帰検証ゲート**: 全PRで `node scripts/verify_viewer.mjs` を実行し、コンソールエラー0件・WebGLエラー0件・定点撮影の目視確認を通過させる。
3. **ADR先行凍結**: 座標系や年代仕様を左右する判断（`ADR-001`〜`ADR-003`）はPhase 1で確定してからPhase 2以降の実装に反映する。
4. **台帳同期**: PRマージ前に該当IDのステータスを `VERIFIED` へ更新する。

## 進捗サマリー

- **完了**: 27 / 28 (`M-01`〜`M-27` — Phase 0〜5 完了)
- **Phase 1 完了**: `ADR-001`・`ADR-002`・`ADR-003` すべて `ACCEPTED`（案A採用）
- **次フェーズ**: Phase 6（`M-28`：`scripts/build_glb.py` バグ修正・1960年代対応・UV/テクスチャ/ピニオン/点滅アニメ完全同期）

## 全28項目レジャー (`M-01`〜`M-28`)

| ID | Phase | PR | 状態 | 概要 | 主な対象ファイル | 完了基準 (Acceptance Criteria) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **M-01** | Phase 0 | PR #10 | `VERIFIED` | Fidelity Ledger (`docs/FIDELITY_PLAN.md`) と `docs/ADR/` 枠の整備 | `docs/FIDELITY_PLAN.md`, `docs/ADR/*` | 全28項目とADR-001〜003のドラフトがリポジトリに存在する |
| **M-02** | Phase 0 | PR #10 | `VERIFIED` | ゼロ依存の定点自動検証ハーネス (`scripts/verify_viewer.mjs`) 構築 | `scripts/verify_viewer.mjs`, `.gitignore` | Headless Chromiumで1953/1960s・昼/夜・LOD境界を検証しエラー0件で完走 |
| **M-03** | Phase 0 | PR #10 | `VERIFIED` | `CAMERA_PRESETS` 11種のUI露出、`?preset=` 対応、README/HTML記述の整合化 | `index.html`, `src/controls/camera.js`, `src/main.js`, `README.md` | 全11プリセットがUIとURLから動作し、READMEのクエリ・秒数・星個数が実装と一致 |
| **M-04** | Phase 0 | PR #11 | `VERIFIED` | `truss.js` のガセットプレート1.5周重複バグ（48枚・192リベット重複）修正 | `src/builders/truss.js` | 全36経線（10°ピッチ）に重複なく1対1でガセットとリベットが配置される |
| **M-05** | Phase 0 | PR #11 | `VERIFIED` | 1953年用ガセット・リベット・外周回転梯子の年代分離（1960年代貫通解消） | `src/builders/truss.js`, `src/main.js` | 1960年代版プリーツ球体表面に1953年用ガセット・リベット・回転梯子が貫通しない |
| **M-06** | Phase 0 | PR #11 | `VERIFIED` | 未使用コード・誤引数名・古いコメントの整理 (`rimRed`, `'★'`, `merPalette`, `accentIntensity`) | `src/builders/globe.js`, `lettering.js`, `truss.js`, `core/renderer.js`, `controls/flasher.js`, `main.js` | デッドコードが除去され、1953/1960s双方の動作と検証スクリプトに影響がない |
| **M-07** | Phase 2 | PR #14 | `VERIFIED` | `rtScene`/`rtBright`/`rtBlurA/B` の `HalfFloatType` HDR化と正規ACESトーンマッピング | `src/core/renderer.js` | `emissiveIntensity > 1.0` がクランプされずブルーム抽出され、非対応GPUでは自動フォールバック |
| **M-08** | Phase 2 | PR #14 | `VERIFIED` | 単色背景から水平線光害グラデーション＋大気散乱スカイドームへの刷新 | `src/core/renderer.js` | 夜景・夕景・昼間の3モードで自然な空のグラデーションが描画される |
| **M-09** | Phase 2 | PR #15 | `VERIFIED` | ネオン管の視線角フレネル光学シェーダー（白飛び芯→彩度壁）と消灯clearcoatガラス表現 | `src/core/materials.js`, `src/core/geometry.js` | 点灯時は白芯＋色壁、消灯時はクリア/蛍光体ガラスの光沢差が近接で確認できる |
| **M-10** | Phase 2 | PR #15 | `VERIFIED` | 1960年代中距離LOD (`radius 32〜60m`) のベタ発光化を緩和する縞/粒状シェーダー | `src/controls/flasher.js`, `src/core/materials.js` | デフォルト `bldg` 画角 (`radius=56`) でもネオン管の縞感・キラめきが維持される |
| **M-11** | Phase 2 | PR #16 | `VERIFIED` | `renderer.shadowMap.enabled = true` と鉄骨・屋上へのソフトシャドウ導入 | `src/core/renderer.js`, `src/builders/*` | 昼間・夕景・夜景でシャドウアクネなくトラスと屋上に影が落ちる |
| **M-12** | Phase 2 | PR #16 | `VERIFIED` | フェーズ連動の外部動的色バウンス光源群（トラス・リブ・屋上パラペットへの照り返し） | `src/core/renderer.js`, `src/controls/flasher.js` | 1960年代Phase 2消灯・Phase 3アンバー切替に応じて屋上と鉄骨の反射色が変化する |
| **M-13** | Phase 3 | PR #17 | `VERIFIED` | 1960年代版2,976本水平ネオン段への3段笠碍子＆電極ブーツのインスタンシング配置 | `src/builders/globe1960s.js` | 近接時に水平ネオン管が宙に浮いておらず、LOD制御でFPS低下を抑える |
| **M-14** | Phase 3 | PR #17 | `VERIFIED` | 1960年代版頂部クラウン＆赤道11段白リング・ローズ縁リングへの碍子・電極ブーツ追加 | `src/builders/globe1960s.js`, `lettering1960s.js` | 頂部クラウンおよび赤道全リングに物理支持具と電極ブーツが配置される |
| **M-15** | Phase 3 | PR #17 | `VERIFIED` | 6代目エンゼルマーク盤面の立体外枠フレーム・固定ビス・内照蛍光灯の輝度ムラ表現 | `src/builders/lettering1960s.js` | 近接視点で内照盤面の枠厚み・ビス留め・拡散ムラの質感を確認できる |
| **M-16** | Phase 3 | PR #18 | `VERIFIED` | 文字・リングネオン管の約1.5m単位物理分割＋折り返し部の黒塗り遮光ペイント | `src/core/geometry.js`, `lettering.js`, `lettering1960s.js` | 連続発光ループではなく分割管と黒塗り渡り部が近接で確認できる |
| **M-17** | Phase 3 | PR #18 | `VERIFIED` | 250台ネオントランスのブッシングからプルボックス・電極への高圧GTOケーブル配線 | `src/builders/truss.js` | 250台トランスの碍子ブッシングが高圧GTOケーブルで系統接続されている |
| **M-18** | Phase 3 | PR #18 | `VERIFIED` | 箱文字の板金フランジビス・継ぎ目・文字別UVオフセット＆角部塗装剥がれウェザリング | `src/builders/lettering.js`, `lettering1960s.js`, `core/materials.js` | 隣接文字間で雨だれが反復せず、板金継ぎ目とフランジ留め具が確認できる |
| **M-19** | Phase 3 | PR #19 | `VERIFIED` | スリップリング・ブラシ・ギアの防雨カバー／点検ハッチ追加（UI開閉トグル付き） | `src/builders/truss.js`, `index.html`, `src/main.js` | 通常時は防雨カバー装着、UIトグルで内部ギア・スリップリングを観察できる |
| **M-20** | Phase 3 | PR #19 | `VERIFIED` | 屋上の点滅器室（操作小屋）・防雨庇・主幹電源配管および歩廊グレーチング格子面 | `src/builders/truss.js` | 歩廊床が格子面を持ち、点滅器室と主幹配管が屋上設備として成立している |
| **M-21** | Phase 3 | PR #19 | `VERIFIED` | 避雷針の回転部可撓銅編組ボンディング・接地試験箱（＋任意トグル航空障害灯） | `src/builders/truss.js`, `globe*.js`, `index.html` | 避雷接地系統が連続し、任意トグルで赤色フレネル航空障害灯を表示できる |
| **M-22** | Phase 4 | PR #20 | `VERIFIED` | ADR-001確定値に基づく1953年寸法・格子密度・星個数・文字表記の反映 | `src/constants.js`, `globe.js`, `lettering.js` | ADR-001の全仕様と数値がコード・HUD・READMEで一致する |
| **M-23** | Phase 4 | PR #21 | `VERIFIED` | 1953年版「30段銅フィンガ式点滅（簾落し・横開き・文字書）」シーケンス実装 | `src/controls/flasher.js` | `?t=` 決定論的再生で3様式（簾落し・横開き・文字書）の切替が確認できる |
| **M-24** | Phase 4 | PR #21 | `VERIFIED` | 東日本50Hz交流（100Hz脈動）・ネオン管 vs 水銀アルゴン管の応答差・接点チャタリング | `src/controls/flasher.js` | 赤系ネオン管と蛍光体管の立ち上がり／残光差、回路間微小位相ズレが再現される |
| **M-25** | Phase 5 | PR #22 | `VERIFIED` | ADR-003に基づく銀座不二越ビル2世代切替（1953旧ビル／1960〜61年建替9階新ビル） | `src/builders/building.js`, `src/main.js` | 年代切替に連動して土台ビルの階数・外装意匠が切り替わる |
| **M-26** | Phase 5 | PR #22 | `VERIFIED` | 屋上スラブ防水目地・ドレン・換気ダクト・高架水槽・ペントハウス扉・サビ垂れ/煤汚れ | `src/builders/building.js`, `src/core/materials.js` | 屋上スラブが単色箱でなくなり、昭和ビルの屋上設備と経年汚しが確認できる |
| **M-27** | Phase 5 | PR #23 | `VERIFIED` | 銀座5丁目路面・周辺ビルシルエット（三愛/和光/ソニービル等）・雨夜濡れ反射モード | `src/builders/building.js`, `core/renderer.js`, `main.js`, `index.html` | `GridHelper` を置換し、雨夜プリセットで濡れ路面と屋上水たまりにネオンが反射する |
| **M-28** | Phase 6 | PR #24 | `TODO` | `build_glb.py` バグ修正・1960年代対応・UV/テクスチャ/ピニオン/点滅アニメ完全同期 | `scripts/build_glb.py` | `--era 1953` / `--era 1960s` 双方の `.glb` と `--preview` がエラーなくWeb版と一致 |
