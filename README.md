# AI Publisher

スマートフォンから写真とメモを使って記事を作成し、AIで編集して microCMS に下書き保存する Web アプリケーションです。

microCMS の管理画面で直接記事を書く手間を減らし、外出先でも写真の選択から記事の編集、投稿準備までをスマートフォンで完結させることを目指しています。

## 主な機能

- **AIによる記事案生成** — メモや箇条書きからタイトル・本文・概要を生成し、確認して編集画面に反映
- **写真管理** — 複数写真の選択、並べ替え、削除、JPEGへの変換・圧縮
- **記事編集・プレビュー** — タイトル、本文、タグ、写真を投稿前に確認
- **microCMS連携** — アイキャッチ画像・本文画像の登録、記事の下書き保存、設定に応じたタグ取得
- **編集中データの自動保存** — IndexedDB に文章や写真を保存し、同じブラウザで再読み込み後に復元
- **保存結果の確認** — 保存結果が不明な場合の記事IDによる存在確認と、同一ブラウザ内での同時保存の抑止
- **ライト／ダークモード** — スマートフォン・PCから利用可能

## 利用の流れ

1. 写真を選び、記事にしたい内容をメモする。
2. AIで記事案を生成する（手動編集のみでも利用可能）。
3. タイトルや本文を編集し、写真・タグを確認する。
4. microCMSに下書き保存する。
5. microCMSの管理画面で最終確認し、公開する。

AI生成に送信するのは入力したメモのみで、写真は送信しません。アプリから記事を自動公開することはありません。

## 技術スタック

| 領域 | 技術 |
| --- | --- |
| フロントエンド | React / Vite / TypeScript |
| バックエンド | Hono / Cloudflare Workers |
| AI | Cloudflare Workers AI |
| CMS | microCMS |
| 認証 | Cloudflare Access |
| ブラウザ内保存 | IndexedDB / Web Locks（同時保存の制御） |
| パッケージ管理 | pnpm workspace |
| テスト | Vitest |

Web UI と API は Cloudflare Workers から同一オリジンで配信します。Access で利用者を制限し、microCMS のAPIキーはサーバー側の Workers Secrets で管理します。AI・CMSの接続処理は分離し、将来的なプロバイダー追加を考慮しています。

## ディレクトリ構成

```text
apps/
  web/       # Reactによる記事編集画面
  api/       # Hono API・認証・AI／CMS連携
packages/
  core/      # 共通型・処理
docs/        # 要件・設計・検証・開発状況
```

## ローカル開発

Node.js 24 系および pnpm が必要です（`package.json` の `packageManager` を参照）。

```sh
git clone https://github.com/snowleaf-com/ai-publisher.git
cd ai-publisher
pnpm install --frozen-lockfile
pnpm dev
```

### 品質チェック

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

### 接続設定

AI生成や microCMS への保存には Cloudflare Workers、Workers AI、Cloudflare Access、microCMS の設定が必要です。ローカル開発でもAPIの認証は省略しません。そのため、開発サーバーを起動しただけでは認証が必要なAPIは利用できません。

| 設定名 | 用途 |
| --- | --- |
| `ACCESS_ISSUER` | Access JWT の発行者 |
| `ACCESS_AUDIENCE` | Access アプリケーションの Audience |
| `ACCESS_EMAIL` | 利用を許可するメールアドレス |
| `MICROCMS_SERVICE` | microCMS のサービスID |
| `MICROCMS_API_KEY` | microCMS のAPIキー |
| `AI` | Workers AI バインディング |

自分の環境で利用する場合は、[配備ガイド](docs/deployment.md) に従って `.env.example` をコピーし、Worker名・ドメイン・CMSのスキーマを環境変数で指定してください。未設定時はカスタムドメインを持たないローカル向け設定になります。秘密値はGitにコミットせず、環境ごとの Workers Secrets に登録します。

## 開発状況

現在は個人利用を前提とした開発中のアプリです。AI記事案生成からmicroCMSへの下書き保存までの動作を確認しています。一般ユーザー向けのサービスとして公開するための機能はまだありません。

今後は以下を検討しています。

- PWA対応の仕上げ、スマートフォンでの操作性改善
- アイキャッチへの文字入れ、画像生成
- 写真形式・メタデータの取り扱いと保存失敗時の復旧の改善
- 他のCMS・AIプロバイダーへの対応

編集途中の端末内保存はバックアップや端末間同期ではありません。また、完全な二重投稿防止や画像メタデータの除去は保証していません。詳細は開発資料をご覧ください。

## ドキュメント

| 資料 | 内容 |
| --- | --- |
| [要件定義](docs/requirements.md) | 目的・MVPの範囲 |
| [アーキテクチャ](docs/architecture.md) | 技術設計・セキュリティ方針 |
| [ロードマップ](docs/roadmap.md) | 今後の開発計画 |
| [実装計画](docs/implementation-plan.md) | 技術調査・実装計画 |
| [技術検証](docs/phase0-verification.md) | 検証結果と未検証事項 |
| [配備ガイド](docs/deployment.md) | 環境変数・デプロイ手順 |
| [microCMS設定](docs/microcms-setup.md) | スキーマ・接続設定・必要な権限 |
| [開発状況・引き継ぎ](docs/development-status.md) | 実装の現状・運用上の注意事項 |
| [開発ルール](AGENTS.md) | 開発時の方針 |
