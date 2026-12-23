# 調査結果とMVP実装計画

記録日: 2026-12-05

## 現在地

AGENTS.md、README.md、docs/requirements.md、docs/architecture.md、docs/roadmap.mdを確認し、主要技術の公式ドキュメントを調査した。

要件・設計方針・技術構成に現時点で大きな問題は見当たらない。個人利用を優先し、関数ベースで外部依存を分離する方針を維持する。

**Workers AIによる記事案生成を含むアプリをテスト環境に配備し、利用者が生成からテスト用CMSでの下書き確認まで実施した。** 本番用WorkerもAccess保護された候補ドメインへ配備し、利用者が本番タグの取得と画像なしテスト下書きの保存成功を確認した。管理画面での内容確認や画像付き保存は未検証。Workersの利用プランと使用量も未確認。Phase 0の未完了事項は一旦保留し、実利用・公開前に検証する。調査済みと動作確認済みを区別する。

## 要件の理解

- 写真選択、メモ入力、AIによる記事生成・添削、編集・プレビュー、microCMSへの下書き保存・明示公開をスマホ中心のPWAで行う。
- 複数写真の管理、HEIC対応、圧縮、向きの維持、アイキャッチ、文字入れ、必要に応じたAI画像生成もMVPに含む。
- 投稿先フィールドの対応を設定可能にするが、動的フォームやスキーマ自動取得は将来対象。
- 写真解析は将来対象のため、初期の記事生成はメモを入力とし、写真を自動でAIへ送らない解釈を推奨する。
- 他CMS、他AI、Capacitor、マルチユーザー、課金は現在実装しない。

## 技術構成の評価と推奨案

React / Vite / TypeScript、Tailwind CSS / shadcn/ui、Hono / Cloudflare Workers、Cloudflare Access、Workers AI、microCMS、pnpm workspaceを個人用MVPの構成候補とする。SSRは初期には不要。

- コードはapps/webとapps/apiに分離し、Reactの静的ファイルと/api/*を同一オリジンのWorkersで配信する案を推奨。CORSと認証設定を簡潔にできる。
- 初期の共有パッケージはpackages/core程度にとどめる。CMS・AI・認証・資格情報取得はAPI内の独立モジュールから始め、共有が必要になってからパッケージ化する。
- createMicroCMSProvider(config)、createWorkersAiProvider(ai)、createArticleService(dependencies)のようなファクトリ関数、小さなインターフェース、依存性注入を使う。未使用のアダプタは作らない。
- 秘密情報はWorkers Secretsで管理し、サーバー専用モジュールをWebへ混入させない。
- D1は記事全文の保存とは別に、投稿処理の状態と重複防止の記録へ小規模に導入する案を推奨する。採用はPhase 0で確定する。
- R2は一時画像のサーバー保存が必要になった場合に検討する。
- ライブラリのバージョンは実装開始時に互換性を確認して固定する。

## 公式仕様の調査結果

以下は記録日時点の公式情報。実装時にも仕様変更を確認する。

### microCMS

- コンテンツPOSTはstatus省略時に公開される。下書き作成はアダプタ内部で必ずstatus=draftを指定する。新規POSTはリスト形式APIが対象。
- 公開状態変更APIには状態遷移の制限がある。「公開中＋下書きあり」からPUBLISHを指定する処理は下書き公開ではなく下書き破棄となる。MVPは新規記事の「下書き→公開」を中心にし、既存公開記事の改稿は別途範囲を決める。
- メディア登録は管理APIのメディアアップロード権限が必要。1リクエスト1ファイル、最大5MB。アプリの出力上限はこれより小さく設定する。
- 管理APIはベータ扱い。実環境で権限・プラン・状態遷移を確認し、アダプタの契約テストを用意する。

出典: [コンテンツ作成](https://document.microcms.io/en/content-api/post-content)、[公開状態変更](https://document.microcms.io/en/management-api/patch-contents-status)、[メディア登録](https://document.microcms.io/en/management-api/post-media)、[管理API概要](https://document.microcms.io/management-api/introduction)

### Cloudflareと認証

- Workersは静的ファイルとAPIを配信できる。
- APIではAccess JWTの署名、有効期限、発行者、Audienceを検証し、本人の識別情報で認可する。ヘッダーの存在確認だけで済ませない。
- 本番ドメイン以外のworkers.dev、プレビューURL、追加ルートも棚卸しする。不要なものは無効化し、利用するものはAccessで保護する。
- Workersは128MBのメモリ制限がある。大きな画像の一括デコードや変換を無条件にAPIへ置かない。

出典: [Static Assets](https://developers.cloudflare.com/workers/static-assets/routing/advanced/)、[JWT検証](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)、[workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)、[プレビューURL](https://developers.cloudflare.com/workers/previews/custom-domains/)、[Workers制限](https://developers.cloudflare.com/workers/platform/limits/)

### 写真とPWA

- Safariは17からHEICに対応。ただし実際の選択・再エンコード・向き・メモリ使用量は実機確認が必要。
- まずブラウザ標準のデコードとCanvasによる縮小・再エンコードを検証する。失敗する対象環境がある場合のみ、変換ライブラリやサーバー処理を比較する。
- EXIF・GPSは原則除去し、向きを補正して出力する。メタデータ除去は実データで確認する。
- 初期はオンライン中心のPWA。投稿API・記事・認証レスポンスをService Workerでキャッシュしない。編集中の自動再読み込みを避け、更新通知方式を検討する。
- 編集内容の復旧にはIndexedDBを推奨候補とする。ただし秘密情報の保管庫や確実なバックアップとして扱わない。

出典: [Safari 17のHEIC対応](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/)、[Vite PWA](https://vite-pwa-org.netlify.app/guide/)

### AI

- 個人利用と費用を優先し、記事生成はWorkers AIの無料枠で試す。暫定モデル `@cf/google/gemma-4-26b-a4b-it` にメモだけを送り、JSON形式でタイトル・本文・概要を取得して検証する。利用者はテスト環境で日本語の記事案が生成でき、品質も良好と報告した。幅広い入力での品質と使用量は未検証。
- 無料枠は1日10,000 Neurons。Workers Freeでは超過時に停止し、Workers Paidでは超過分が課金される。一部モデルは有料の支払い設定が必要。利用中プラン・使用量は別途確認する。
- 生成結果は未信頼データとして長さ・構造を検証し、利用者が確認してから編集欄に反映する。写真は送らない。画像生成方式は別途検討する。

出典: [Workers AI料金](https://developers.cloudflare.com/workers-ai/platform/pricing/)、[モデル情報](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/)、[データ使用](https://developers.cloudflare.com/workers-ai/platform/data-usage/)

### 開発ツール

HonoにはWorkersとViteの公式構成があり、Tailwindとshadcn/uiにもVite向け手順がある。公式例のSSR構成をそのまま採用する必要はない。

出典: [Hono](https://hono.dev/docs/getting-started/cloudflare-workers-vite)、[Tailwind](https://tailwindcss.com/docs/installation/using-vite)、[shadcn/ui](https://ui.shadcn.com/docs/installation/vite)

## 実装前に具体化する設計

### 本文とマッピング

本文を段落・画像参照からなる小さな構造として保持し、microCMS用HTML等への変換をアダプタへ閉じ込める案を推奨する。最終形式は既存スキーマを確認して決める。初期のフィールド対応は単一サイト用の設定ファイルとし、設定UIは作らない。AI生成HTMLをそのまま表示せず、表示とCMS変換の安全性を確保する。

### 投稿の復旧と二重投稿防止

ボタン無効化だけに依存しない。D1には操作ID、編集リビジョン、処理状態、CMSコンテンツID、登録済み画像参照、結果不明などの復旧状態を保存する案を推奨する。

同じ操作IDで異なる内容を送った場合は拒否する。CMS側で成功後に応答を受け取れなかった場合、無条件で再作成せず照会・照合する。D1とmicroCMSの間に単一トランザクションはないため、厳密な一度だけの実行を安易に保証しない。照合に必要なCMS権限と識別方法をPhase 0で確認する。

画像アップロードの部分成功も扱う。孤立画像の自動削除は初期には行わず、再利用・手動整理の運用を定める。

### セキュリティと公開

入力サイズ・画像形式をサーバーでも検証し、Origin確認など更新系リクエストの保護を設計する。AI生成と公開を別操作にし、確認した編集リビジョンと公開対象が一致することを確認する。ログは操作ID・処理結果・所要時間等に絞り、キー・記事本文・写真を不要に残さない。

## 次のTODO：Phase 0 技術検証

一部着手。結果と未検証事項は[Phase 0 技術検証の記録](phase0-verification.md)を参照。検証はテスト用コンテンツ等で行い、既存記事への影響を避ける。

- [ ] microCMSのAPI形式、フィールドID・型・必須項目、本文形式、画像、タグ・参照先を確認する。
- [ ] 対象プランと、作成・取得・更新・公開・メディア登録に必要な最小権限を確認する。
- [ ] 画像登録→下書き保存→取得・編集→明示公開の状態遷移と公開先の表示を確認する。
- [ ] タイムアウト後の結果照合方法、重複防止、画像の部分成功の扱いを決める。
- [ ] 利用するiPhone/iOSとPCブラウザを決め、HEIC/JPEG/PNG、複数写真、縦横の向き、圧縮、GPS除去を検証する。
- [ ] 写真の枚数・画素数・入力容量・出力容量の上限と、変換失敗時の対応を決める。
- [ ] 同一オリジン配信とAccessを検証し、未認証・不正JWT・本人以外・代替URLからのアクセスを拒否できることを確認する。
- [ ] D1による投稿状態記録とIndexedDBによる編集復旧の採用範囲を確定する。
- [ ] 検証結果と判断理由を記録し、requirements.md、architecture.md、roadmap.mdへ反映する。

完了条件: スキーマ・権限・画像処理・認証保護・投稿復旧の成立条件が確認でき、残る制約と代替案が説明できること。

## 未確定事項

| 項目 | 決定時期・方針 |
| --- | --- |
| microCMSスキーマ・権限・プラン | Phase 0で実環境確認 |
| 既存公開記事の改稿範囲 | 初期は新規記事中心を推奨。Phase 0で確定 |
| 本文形式・フィールド対応 | スキーマと公開先表示を確認して確定 |
| 対応OS・ブラウザと画像上限 | 写真の実機検証で確定 |
| ドメイン・本人認証方式・セッション期限 | Access検証前に決定 |
| AIモデルと費用 | AI接続時に同一入力で比較。予算と上限を決める |
| 下書き永続化 | 端末内復旧を推奨。端末間同期は初期対象外案 |
| AI画像生成 | 手動起動・1枚生成を基本案とし、費用と待ち時間を確認 |
| 既存microCMS投稿コード | 提供・確認された場合に再利用可能性を評価 |

実アカウント、実スキーマ、実機、既存投稿コードは今回未検証。

## MVP完成までの計画

| 段階 | 作業と完了条件 | 目安 |
| --- | --- | --- |
| 0. 技術検証 | 上記TODOを実施し、主要な成立条件と代替案を確定 | 2〜4日 |
| 1. 開発基盤 | workspace、Web/API分離、同一オリジン配信、Secrets、認証、CI。未認証拒否とWebへの秘密情報混入なしを確認 | 1〜2日 |
| 2. 手動投稿 | 写真管理、記事編集、マッピング、プレビュー、下書き保存、明示公開。AIなしで写真付き記事を安全に投稿 | 3〜5日 |
| 3. AI記事編集 | 構造化生成、入力制限、検証、編集への反映、費用計測。メモから確認・修正後に投稿 | 2〜3日 |
| 4. 画像機能 | HEIC・圧縮の仕上げ、アイキャッチ、文字入れ、任意の画像生成。実機で作成から投稿まで完結 | 3〜5日 |
| 5. 復旧・仕上げ | 投稿状態制御、端末保存、PWA更新、障害試験。通信断・連打・再読み込みから復旧 | 3〜5日 |
| 6. 日常利用検証 | 実記事で試用し、操作性と失敗事例を改善 | 2〜3日 |

1人で16〜27作業日程度の初期概算。アカウント準備や仕様変更の待ち時間は含まず、HEIC互換性とCMSスキーマで変動する。投稿状態の設計は段階0で決め、採用したD1等の実装と結合は段階2から進める。先に手動投稿を通して、CMS連携とAI品質を個別に検証する。

既存ロードマップとの対応は、段階0がPhase 0、段階1〜3がPhase 1、段階4〜6がPhase 2。現在のMVP範囲を縮小するものではない。

## MVP受入条件と検証

- iPhoneの実写真で選択・並べ替え・圧縮・向き・文字入れ・投稿を確認できる。
- AI生成物を編集・確認でき、明示操作でのみ公開される。下書き保存で公開されない。
- 連打、複数タブ、タイムアウト、部分成功で重複作成・誤公開を防止し、結果不明時に安全に復旧できる。
- Access失効、未認証、不正JWT、本人以外、代替URLからのアクセスを拒否できる。
- キー、記事本文、写真が不要にログ・エラー応答へ出ない。
- 型チェック、lint、関連テスト、Workers実行環境での検証、スマホ実機検証が通る。

関連テストではマッピング、AI出力検証、認証・認可、公開対象リビジョン、重複防止、部分成功と復旧を重視する。実環境の契約テストはテスト用コンテンツを使う。調査・計画段階のため、アプリの型チェック・lint・動作テストは未実施。

## 再開時

この文書と既存の要件・設計文書を読み、Phase 0の未完了TODOから進める。調査時の推奨案を実環境で確認済みと扱わない。
