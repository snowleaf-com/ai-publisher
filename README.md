# AI Publisher

スマートフォンから写真とメモを使って記事を作成し、AIで編集してCMSに投稿する個人用ツール。

## 初期方針
- まず自分用のPWAとして実用化する。
- microCMSを最初の投稿先とする。
- React + Vite + TypeScript、Tailwind CSS + shadcn/ui、Hono + Cloudflare Workers、Cloudflare Workers AI。
- Cloudflare Accessで本人のみアクセスを許可し、APIキーはWorkers Secretsで管理する。
- 将来のCapacitorによるアプリ化、他CMS対応、一般公開を妨げないよう外部依存を分離する。

## ドキュメント
- [要件定義](docs/requirements.md)
- [アーキテクチャ](docs/architecture.md)
- [ロードマップ](docs/roadmap.md)
- [調査結果・実装計画・技術検証TODO](docs/implementation-plan.md)
- [Phase 0 技術検証の記録](docs/phase0-verification.md)
- [microCMS設定・必要な権限](docs/microcms-setup.md)
- [開発ルール](AGENTS.md)

Workers AIによる記事案生成を含むアプリをテスト環境へ配備し、利用者が記事案生成からテスト用microCMSの下書き保存・確認まで実施した。本番用WorkerをAccess保護された候補ドメインへ配備したが、本人のログイン・本番タグ取得や本番キーの実動作は未確認。本番CMSへの書き込みはまだ行わない。使用量とWorkersプランは未確認。

## 引き継ぎ・次の作業

- 下書き保存前に記事IDと処理段階をブラウザのIndexedDBに記録し、Web Locksと組み合わせて同一ブラウザ内の同時保存を抑止する。結果不明時はIDによる存在確認ができ、自動再送はしない。テスト環境で成功応答を遅延させ、再読み込み後にIDを確認できたと利用者から報告を受けた。記事の内容・公開状態や画像の登録状況は利用者がCMSで確認する。実際のネットワーク切断と複数タブの検証は未完了。
- 次は本番用画面への本人ログインとタグの読み取りを確認する。その後、本番用 `blogs` / `tags` の権限、画像や位置情報の扱い、Accessの保護を確認し、本番はまず下書き保存までを対象とする。[本番接続前の確認事項](docs/microcms-setup.md#本番接続前の確認)を参照。本番への書き込みは利用者と確認してから行う。
- テスト環境は `publisher-test.snow-leaf.com`、投稿先はテスト用microCMSサービス `0n9fomo3j3` の `test-articles`。本番サイトの `snowleaf` / `blogs` にテストを書き込まない。画像は最初の1枚がアイキャッチ、全画像が本文末尾に入る。現在のプレビューとの表示差は未修正。
- AIプロバイダーはサーバー側の関数契約で分離済み。現行はWorkers AIで、利用者のメモのみを送信する。WorkersのFree / Paid契約と使用量は未確認。デザインは一旦保留。
- 作業開始時は [AGENTS.md](AGENTS.md) とREADME・`docs/` を読み、秘密情報や実際の記事・写真をGitやログに残さない。詳細な検証結果と未検証事項は [Phase 0 技術検証の記録](docs/phase0-verification.md) を参照。

## 開発中の手動下書き版

Reactの編集画面とWorkers APIを実装中。写真の選択・変換・並び替え、記事の編集・プレビュー、microCMSの下書き保存を対象とする。本番用Workerは配備済みだが、接続の動作確認はこれから行う。

画面右上からライト／ダークモードを切り替えられる。初回はダークモードを表示し、選択したモードはブラウザに保存する。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm dev
```

`apps/web/cloudflare.config.ts` は通常テスト用の `publisher-test.snow-leaf.com` を使用し、`live-setup` は非公開の本番準備用、`live` は本番向け設定を生成する。本番用Worker `ai-publisher-live` を `publisher.snow-leaf.com` に配備し、必要な5つのシークレット名と種類を確認済み。値や権限の実動作は未検証。候補ドメインのAccessは単一メール許可ポリシーを確認し、未認証の画面とAPIはいずれも403だった。本人のログインや別経路の網羅的検証は未実施。`--prebuilt` は直前のビルド成果物を配備するため、配備先のモードを確認する。workers.devとプレビューURLは無効。Access認証はローカルでも省略しないため、単に `pnpm dev` しただけではAPIは401を返す。

Workerでは `ACCESS_ISSUER`、`ACCESS_AUDIENCE`、`ACCESS_EMAIL`、`MICROCMS_SERVICE`、`MICROCMS_API_KEY` が必要。AI記事案生成はWorkers AIバインディングを使い、外部AIのAPIキーは不要。秘密値はGitやクライアントに置かず、実環境ではWorkers Secretsで登録する。初期のフィールド設定はテスト用 `test-articles` / `title` / `body` / `eyecatch` でタグは不要。本番では `blogs` / `title` / `content` / `eyecatch` / `tags` に変更し、タグAPIの取得と必須設定を有効化する。タグの表示フィールドは `name` と利用者が確認済みで、取得権限は要確認。

AI生成は利用者が入力したメモのみをCloudflare Workers AIへ送り、写真は送信しない。構造化されたタイトル・本文・概要を検証し、確認後にタイトルと本文を手動で反映する。概要は参考表示でありCMSには保存しない。試験モデルは `@cf/google/gemma-4-26b-a4b-it`。Workers Freeでは日次無料枠の超過時は停止し、Workers Paidでは超過分が課金される。利用中のWorkersプランと使用量は未確認。

テスト用CMSへの結合試験は成功し、利用者からAI生成案の下書き保存とCMS管理画面での確認ができたとの報告を受けた。保存復旧機能は自動テストと再読み込み時の一部実環境確認を実施済みで、実ネットワーク切断などの検証は未完了。画像の部分成功はCMSで手動確認し、孤立画像の自動削除や再開は行わない。ブラウザの記録が消えた場合や別の端末・ブラウザ間は連携せず、完全な二重投稿防止を保証しない。GPSを含むメタデータ除去の網羅的な検証も未完了のため、本番CMSへの書き込みはまだ行わない。公開・完成したPWA対応も今後の作業。
