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

現状はWorkers AIによる記事案生成を含むアプリをテスト用環境へ配備済み。利用者が記事案生成からテスト用microCMSの下書き保存・確認まで実施した。使用量とWorkersプランは未確認。本番への接続とデプロイは未実施。

## 開発中の手動下書き版

Reactの編集画面とWorkers APIを実装中。写真の選択・変換・並び替え、記事の編集・プレビュー、microCMSの下書き保存を対象とする。テスト用CMS向けの初期設定で、本番への接続・デプロイは未実施。

画面右上からライト／ダークモードを切り替えられる。初回はダークモードを表示し、選択したモードはブラウザに保存する。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm dev
```

`apps/web/cloudflare.config.ts` は開発段階のテスト専用設定で、Access保護済みの `publisher-test.snow-leaf.com` を使用する。workers.devとプレビューURLは無効。Access認証はローカルでも省略しないため、単に `pnpm dev` しただけではAPIは401を返す。

Workerでは `ACCESS_ISSUER`、`ACCESS_AUDIENCE`、`ACCESS_EMAIL`、`MICROCMS_SERVICE`、`MICROCMS_API_KEY` が必要。AI記事案生成はWorkers AIバインディングを使い、外部AIのAPIキーは不要。秘密値はGitやクライアントに置かず、実環境ではWorkers Secretsで登録する。初期のフィールド設定はテスト用 `test-articles` / `title` / `body` / `eyecatch` でタグは不要。本番では `blogs` / `title` / `content` / `eyecatch` / `tags` に変更し、タグAPIの取得と必須設定を有効化する。タグの表示フィールド名と権限は要確認。

AI生成は利用者が入力したメモのみをCloudflare Workers AIへ送り、写真は送信しない。構造化されたタイトル・本文・概要を検証し、確認後にタイトルと本文を手動で反映する。概要は参考表示でありCMSには保存しない。試験モデルは `@cf/google/gemma-4-26b-a4b-it`。Workers Freeでは日次無料枠の超過時は停止し、Workers Paidでは超過分が課金される。利用中のWorkersプランと使用量は未確認。

テスト用CMSへの結合試験は成功し、利用者からAI生成案の下書き保存とCMS管理画面での確認ができたとの報告を受けた。複数タブ・再読み込み・通信断をまたいだ重複投稿防止、画像の部分失敗からの完全な復旧、GPSを含むメタデータ除去の網羅的な検証は未完了のため、まだ本番へ接続しない。公開・完成したPWA対応も今後の作業。
