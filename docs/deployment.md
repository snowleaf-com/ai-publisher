# 配備ガイド

単一利用者向けの自己ホスト構成で、Cloudflare Access の認証を必須とする。既存のデプロイ済みWorkerは、この設定変更だけでは変更されない。

## 環境固有の設定

```sh
cp .env.example .env.deploy
# .env.deploy を自分の環境に合わせて編集してから読み込む
set -a
. ./.env.deploy
set +a
```

`.env.deploy` はGitの管理対象外。例示値をそのまま配備に使わない。モードに応じて `PUBLISHER_TEST_` または `PUBLISHER_LIVE_` の変数を参照する。

| 変数名（各プレフィックスの後ろ） | 用途 | 既定値 |
| --- | --- | --- |
| WORKER_NAME | Worker名 | ローカルのみ ai-publisher-local |
| DOMAIN | Accessで保護するカスタムドメイン（URLではなくホスト名） | なし |
| CMS_ENDPOINT | 記事API | articles |
| CMS_TITLE_FIELD | タイトルのフィールドID | title |
| CMS_CONTENT_FIELD | 本文のフィールドID | body |
| CMS_IMAGE_FIELD | アイキャッチのフィールドID | eyecatch |
| CMS_TAGS_FIELD | 記事のタグ参照フィールドID | tags |
| CMS_TAGS_ENDPOINT | タグ一覧API | なし |
| CMS_TAG_LABEL_FIELD | タグ名フィールドID | name |
| CMS_TAGS_REQUIRED | タグの必須設定 | false |

通常モードはテスト用変数のみ参照する。live は本番用Worker名・ドメインの明示設定が必須。live-setup は本番用Worker名が必須でカスタムドメインを付けない。workers.dev とプレビューURLは全モードで無効。タグ必須の場合はタグAPIも指定する。

既存環境の再配備では、今までのWorker名とドメインを正確に設定する（新規Workerを作らない）。既存のテスト用スキーマは test-articles / body / タグ任意、本番用の例は blogs / content / tags 必須。`.env.example` のフィールド値を既存スキーマに合わせ、変更前に対象Workerの設定と一致させる。

## Cloudflare Access と Secrets

デプロイ前に対象ドメインへ本人だけを許可するAccessポリシーを設定する。次の値を対象Workerの Secrets として登録する。APIキーや認証情報の実値をGit、ログ、フロントエンドに記録しない。

- ACCESS_ISSUER
- ACCESS_AUDIENCE
- ACCESS_EMAIL
- MICROCMS_SERVICE
- MICROCMS_API_KEY

Workers AIバインディングは設定ファイルで宣言済み。microCMSのAPI権限とスキーマは [microCMS設定](microcms-setup.md) を参照。新規Workerの作成時は配備先・Access設定・Secretsの登録順序を確認し、実際のアクセス制御を検証する。

## 開発・ビルド

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

本番用ビルドは明示的にモードを指定する。

```sh
pnpm --filter @publisher/web build --mode live
```

Cloudflare CLIの配備コマンドは実行前に対象Worker、モードと生成設定を確認する。`--prebuilt` は直前のビルド成果物を使用するため、テスト用と本番用を取り違えない。配備および認証・CMS接続の実環境確認は各自の環境で行う。

## microCMS実接続テスト

通常のテストでは実サービスへ書き込まない。結合テストは専用テスト用のキー、サービスID、エンドポイントを `MICROCMS_TEST_KEY`、`MICROCMS_TEST_SERVICE`、`MICROCMS_TEST_ENDPOINT` としてすべて指定した場合にのみ動作する。指定先に画像と下書きが作られるので、本番サービス・本番キーを使わない。テスト用スキーマは title / body / eyecatch、タグなしを想定する。
