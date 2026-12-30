# アーキテクチャ

## 初期構成
React/Vite/TypeScript + Tailwind CSS/shadcn/uiによるPWA → Hono/Cloudflare Workers → Workers AI・microCMS API。Cloudflare AccessでWebとAPIを保護。microCMSのキーはWorkers Secretsに保持する。D1/R2は下書き永続化や一時画像保存が必要と判明した場合に導入する。

Cloudflareの操作・開発・デプロイはCloudflare CLI（`cf`）を優先する。Workersプロジェクトの設定は `cloudflare.config.ts` を採用する方針。配信先のWorker名・ドメイン・CMSスキーマは環境変数で指定する。[配備ガイド](deployment.md) を参照。参照: [Cloudflare CLI公式](https://developers.cloudflare.com/cf/)。

## ディレクトリ案
- apps/web: UI、編集、プレビュー、PWA
- apps/api: HTTPルーティング、認証、AI・CMS呼び出し
- packages/core: 共通型・契約
- packages/cms: microCMSアダプタ
- packages/ai: AIアダプタ
- packages/auth: 認証境界
- packages/credentials: 資格情報取得境界（秘密情報の実体は配置しない）
- packages/image: 画像処理
- docs: 要件・設計

pnpm workspaceを採用予定。実際に必要になるまでパッケージを細分化しすぎない。

## 設計方針
classは必須とせず、関数とファクトリ関数を利用する。例: createMicroCMSProvider(config)、createWorkersAiProvider(ai)。CMSProviderの契約には createDraft、uploadMedia など実際に必要な操作を定義する。CMS固有のスキーマや公開操作はアダプタ内部に閉じ込め、機能差を無理に共通化しない。共通型と実行環境固有コードを分離し、サーバー専用コードをWebへ混入させない。

記事案生成はAPI側の関数ベースのアダプタでWorkers AIを呼び出し、メモだけを送信する。JSON形式の構造・長さ・拒否・不完全な応答を検証し、生成案は利用者が明示的に編集欄へ反映する。概要は現在のCMSスキーマに対応する保存先がないため参考表示のみとする。モデルは試験用の `@cf/google/gemma-4-26b-a4b-it` とし、日本語品質と使用量を実測後に見直す。

AIプロバイダーは `ArticleSuggestionProvider` の関数契約で分離し、共通処理で出力を検証する。別プロバイダーへの切り替え時はアダプタとAPI側の組み立てを変更する。現時点では実行時の切り替え設定や別プロバイダーは用意しない。接続先ごとの資格情報、利用料金、データの取り扱いと画面の説明も切り替え時に確認する。

## セキュリティ
- 初期は単一ユーザー。Accessのポリシー、JWT検証、代替URLからの迂回防止を確認する。
- microCMSキーは対象APIへの最小権限。削除・更新など不要な権限は付与しない。メディア権限も別途確認する。
- AI出力を構造検証し、公開は明示的操作に限定する。秘密情報をログ、レスポンス、生成プロンプトへ含めない。
- APIへの入力サイズ制限、画像形式検証、再試行・重複投稿対策を設計する。

## 一般公開時の移行案
認証はユーザー別OIDC等へ移行。CapacitorによるiOS/Androidアプリ化を候補とし、CMSキーはKeychain/Keystoreを利用した安全な端末ストレージに保存、ネイティブHTTP等でCMSへ直接投稿する。運営側AI APIにはCMSキーを送らない。キー取得だけでなく投稿処理の実行場所も切り替えられる境界とする。標準Preferencesやブラウザストレージは安全な秘密情報保管庫として扱わない。CORS・メディアAPI・ネイティブ通信の可否は未検証。Webでの一般公開はユーザー専用Workersやサーバー側暗号化保管なども比較する。OpenAIキーは運営側管理またはBYOKを別途検討する。

## 未決定
ライブラリのバージョン、AIモデル、画像処理実装、永続化、具体的なスキーマ。既存microCMS投稿コードの再利用可能性も未確認。
