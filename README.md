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
- [開発ルール](AGENTS.md)

現状はPhase 0の技術検証に一部着手。アプリ実装・実環境での動作検証は未着手。
