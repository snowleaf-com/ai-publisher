# AI Publisher

スマートフォンから写真とメモを使って記事を作成し、AIで編集してCMSに投稿する個人用ツール。

## 初期方針
- まず自分用のPWAとして実用化する。
- microCMSを最初の投稿先とする。
- React + Vite + TypeScript、Tailwind CSS + shadcn/ui、Hono + Cloudflare Workers、OpenAI API。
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

現状は手動下書き版をテスト用環境へ配備済み。AI記事案生成は実装・自動テスト済みだが、OpenAIの実API接続と配備は未実施。本番への接続とデプロイは未実施。

## 開発中の手動下書き版

Reactの編集画面とWorkers APIを実装中。写真の選択・変換・並び替え、記事の編集・プレビュー、microCMSの下書き保存を対象とする。テスト用CMS向けの初期設定で、本番への接続・デプロイは未実施。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm dev
```

`apps/web/cloudflare.config.ts` は開発段階のテスト専用設定で、Access保護済みの `publisher-test.snow-leaf.com` を使用する。workers.devとプレビューURLは無効。Access認証はローカルでも省略しないため、単に `pnpm dev` しただけではAPIは401を返す。

Workerでは `ACCESS_ISSUER`、`ACCESS_AUDIENCE`、`ACCESS_EMAIL`、`MICROCMS_SERVICE`、`MICROCMS_API_KEY` が必要。AI記事案生成には `OPENAI_API_KEY` が必要。秘密値はGitやクライアントに置かず、実環境ではWorkers Secretsで登録する。初期のフィールド設定はテスト用 `test-articles` / `title` / `body` / `eyecatch` でタグは不要。本番では `blogs` / `title` / `content` / `eyecatch` / `tags` に変更し、タグAPIの取得と必須設定を有効化する。タグの表示フィールド名と権限は要確認。

AI生成は利用者が入力したメモのみをOpenAI Responses APIに送信し、写真は送信しない。構造化されたタイトル・本文・概要を検証し、確認後にタイトルと本文を手動で反映する。概要は参考表示でありCMSには保存しない。モデルは暫定で `gpt-6.1-terra`。OpenAIの実APIでの品質・費用・動作は未検証。API使用は課金対象で、`store: false` は保持が一切ないことを意味しない。

テスト用CMSへの結合試験は成功し、利用者からテスト用画面で下書き保存できたとの報告を受けた。複数タブ・再読み込み・通信断をまたいだ重複投稿防止、画像の部分失敗からの完全な復旧、GPSを含むメタデータ除去の網羅的な検証は未完了のため、まだ本番へ接続しない。AI生成の実環境検証・公開・完成したPWA対応も今後の作業。
