# microCMS設定・確認事項

更新日: 2026-12-23

この文書は、現在のアプリ実装に必要な設定と、本番利用前の確認事項をまとめたもの。値は確認済み・利用者からの聞き取り・未検証を区別する。APIキーの実体は記載しない。

## 環境の分離

| 項目 | テスト用 | 本番用 |
| --- | --- | --- |
| microCMSサービス | `0n9fomo3j3` | `snowleaf` |
| 記事API | `test-articles` | `blogs` |
| タグAPI | 現在は使用しない | `tags` |
| アプリ | `publisher-test.snow-leaf.com`、本人のみ | `ai-publisher-live` を `publisher.snow-leaf.com` に配備済み。利用者が本番タグ表示を確認 |
| APIキー | テスト用サービス専用 | 利用者が本番用を作成しWorkerにシークレットとして登録。タグ取得以外の権限は未検証 |
| 現在の用途 | テスト画像・記事の下書き保存 | 既存サイトの運用。利用者がアプリからのタグ表示を確認。書き込みはまだしない |

テスト用Workerの投稿先は設定上 `test-articles`。同Workerでは本番キーを使わない。サービスごとにAPIキーを分け、取り違えを避ける。テスト用には検証で作った画像・下書き・公開済みテスト記事が残っている。

## APIスキーマ

### テスト用記事API

| 項目 | フィールドID | 備考 |
| --- | --- | --- |
| タイトル | `title` | テキスト |
| 本文 | `body` | リッチエディタ |
| アイキャッチ | `eyecatch` | 画像 |
| タグ | なし | 現在のアプリ設定では不要 |

指定IDの下書き作成、画像登録、画像付き下書きの取得はテスト用サービスで成功している。登録時のAccess認証は結合テストではモック。利用者から、テスト用画面で下書き保存できたとの報告を受けた。

### 本番記事API `blogs`

以下は利用者が管理画面で確認した内容。APIの種類や権限を、アプリから本番サービスに接続して検証したわけではない。

| 項目 | フィールドID | フィールド種類 | 必須 |
| --- | --- | --- | --- |
| タイトル | `title` | テキストフィールド | はい |
| 本文 | `content` | リッチエディタ | はい |
| アイキャッチ | `eyecatch` | 画像 | いいえ |
| タグ | `tags` | 複数コンテンツ参照 | はい |

`tags` は `tags` APIのコンテンツを参照する。アプリはタグの**コンテンツIDの配列**を送る。利用者によると、`blogs` と `tags` はいずれも一覧画面と追加ボタンを持つリスト形式で、タグ名のフィールドIDは `name`。本番アプリ画面でタグの表示を利用者が確認した。タグ数、必須設定の詳細や本番書き込みは未検証。

本文はアプリのプレーンテキストをHTMLエスケープし、段落に変換してリッチエディタへ渡す。現行の写真は先頭をアイキャッチに使い、全写真を本文末尾にも挿入する。本文内の任意位置への配置は未実装。概要フィールドは確認できていないため、AIの概要案は参考表示のみでCMSに保存しない。

## APIキーと必要な権限

microCMSの「APIキー」で、サービスごと・用途ごとに専用キーを作成し、未使用の権限は付けない。キーはWorkers Secretsに登録し、ブラウザ、Git、ログ、エラー応答、チャットには入れない。microCMS側の個別権限はデフォルト権限を上書きするため、対象APIごとに必要な項目が揃っているか確認する。[APIキー公式](https://document.microcms.io/content-api/x-microcms-api-key)

| 操作 | 対象と権限 | 現在のアプリ |
| --- | --- | --- |
| 新規下書き作成 | 記事APIのコンテンツAPI `PUT` | 使用中。ID指定、`status=draft` を明示 |
| タグ一覧取得 | タグAPIのコンテンツAPI `GET` | タグAPI設定時に使用。テスト環境では未使用 |
| 画像登録 | マネジメントAPI「メディアのアップロード」 | 使用中 |
| 下書きの取得 | 記事APIの `GET` と「下書きコンテンツの全取得」等 | 結果不明時の記事IDの存在確認に使用。取得できない場合は結果不明のまま扱う |
| 既存記事の編集 | 記事APIの `PATCH` | 未使用。必要になってから検討 |
| アプリからの公開 | マネジメントAPI「コンテンツの公開状態変更」 | 未実装。公開機能の設計・検証後に検討 |
| コンテンツ・画像の削除 | 各DELETE権限 | 未使用。付与不要 |

**PUT権限自体は下書き作成専用ではない。** microCMSは `status` を省略すると公開状態で作成する。現在の実装は常に `status=draft` を指定するが、キーが漏れればアプリを介さず別の操作をされるおそれがある。[PUT公式](https://document.microcms.io/content-api/put-content)

下書きを読む場合、「下書きコンテンツの全取得」のほかに `GET` も必要。既存公開中記事を含む状態遷移には制限があり、「公開中かつ下書き中」に対する公開操作を一般化しない。[APIキー公式](https://document.microcms.io/content-api/x-microcms-api-key)、[公開状態変更公式](https://document.microcms.io/management-api/patch-contents-status)

## Workers側の設定

環境の設定は [cloudflare.config.ts](../apps/web/cloudflare.config.ts)。通常のビルドはテスト用、`live-setup` は非公開の本番準備用、`live` は本番向け `ai-publisher-live` / `publisher.snow-leaf.com` とする。`live-setup` で準備Workerを作成後、利用者の依頼を受け、Access検証用Workerから本番候補Workerへドメインを切り替えた。利用者がmicroCMSのAPIキーを登録し、Access認証情報とサービスIDも登録して5つのシークレット名・種類を確認した。Accessアプリには単一メールを許可するポリシーがあり、未認証の画面・APIはHTTP 403、workers.devとプレビューは無効。利用者は本番アプリでタグ表示を確認済み。書き込み権限と他経路の網羅的検証は未実施。`bindings.secret()` の実値はWorkers Secretsに、環境ごとに登録する。テストと本番で同じキーを共有しない。`--prebuilt` は直前のビルド成果物を使うので、配備前に対象モードを必ず確認する。

| 設定名 | 用途 | テスト用 | 本番で必要な値・状態 |
| --- | --- | --- | --- |
| `MICROCMS_SERVICE` | サービスID | `0n9fomo3j3`（Secrets） | `snowleaf` を別WorkerのSecretsに登録 |
| `MICROCMS_API_KEY` | microCMS APIキー | テスト専用キー（Secrets） | 利用者が本番専用キーをWorkerのSecretsに登録。タグ取得以外は未検証 |
| `CMS_ENDPOINT` | 記事API | `test-articles` | `blogs` |
| `CMS_TITLE_FIELD` | タイトルID | 省略時 `title` | `title` |
| `CMS_CONTENT_FIELD` | 本文ID | `body` | `content` |
| `CMS_IMAGE_FIELD` | アイキャッチID | 省略時 `eyecatch` | `eyecatch` |
| `CMS_TAGS_FIELD` | 記事内のタグID | 省略時 `tags` | `tags` |
| `CMS_TAGS_ENDPOINT` | タグ一覧API | 未設定 | `tags` |
| `CMS_TAG_LABEL_FIELD` | タグ表示名のフィールドID | 未使用 | `name`（利用者確認。省略時も `name`） |
| `CMS_TAGS_REQUIRED` | タグの必須検証 | `false` | `true` |

Access保護に `ACCESS_ISSUER`、`ACCESS_AUDIENCE`、`ACCESS_EMAIL` も必要。AI生成はWorkers AIバインディングを使い、OpenAIのAPIキーは使用しない。実値は管理者が安全に登録し、設定ファイルやREADMEには書かない。

`CMS_TAGS_REQUIRED=true` でタグAPIの設定がなければAPIは設定エラーを返す。現状のタグ一覧は先頭100件のみ取得するため、100件を超える場合のページングは未実装。`MICROCMS_SERVICE` や各フィールドIDはアプリ内で許可文字を検証する。

## 画像と本文の制約

- [メディアAPI公式](https://document.microcms.io/management-api/post-media)によると、1リクエスト1ファイル、最大5MB、メディアアップロード権限が必要。Amazon S3連携サービスでは利用不可。対象サービスのS3連携は未確認。
- 現在のアプリはブラウザでJPEGに変換し、1枚4,500,000バイト以下、最大10枚を扱う。サーバーもバイト数とJPEGの開始・終了マーカーを確認するが、完全な画像形式検証やメタデータ除去を保証するものではない。
- CMSに設定する画像は同じmicroCMSサービスに登録されたものが必要。[画像の設定公式](https://document.microcms.io/content-api/put-content)
- 現在のアダプタは `https://images.microcms-assets.io` の画像URLのみ受け付ける。microCMS側が対応するメディア用カスタムドメインは未対応。
- API送信失敗時、画像がCMSに登録されていたか分からない場合がある。現状は自動的に再登録せず、CMSで確認する。孤立メディアの自動削除はしない。

## 保存結果の確認と制約

保存前にブラウザのIndexedDBへ記事IDと処理段階だけを記録し、同じブラウザ・オリジンのタブ間ではWeb LocksとIndexedDBで同時保存を抑止する。対応しないブラウザやストレージが使えない場合は保存を開始しない。記事の本文や画像は記録しないため、再読み込み後の編集内容は復元されない。ブラウザのデータ削除、別ブラウザ・別端末、手動での記録解除をまたぐ重複は防げない。

結果不明時はIDで取得を試みる。取得できても記事の内容や公開状態の一致は確認せず、利用者がCMSで確認する。404・権限不足・通信障害・反映遅延は区別せず不明扱いとし、自動で再送しない。画像の登録中断は結果不明となるため、CMSのメディアで手動確認する。保存結果確認には対象APIのGETと下書きコンテンツの全取得権限が必要。テスト環境では保存成功後の応答を一時的に15秒遅延させ、利用者が再読み込み後にIDを確認できたと報告した。遅延は検証後に解除済み。実際のネットワーク切断・複数タブ・画像部分成功の検証は未実施。

画像についてもテスト環境でアップロード成功後の応答を一時的に15秒遅らせ、利用者が保存中に再読み込みしたところ、画像登録状況をCMSのメディアで確認する案内が表示された。利用者はテスト用CMSで画像がメディアに登録され、記事の下書きはないことを確認した。画像登録後・記事作成前に中断した条件での結果であり、自動再開や重複画像の解消は行っていない。遅延は検証後に解除済み。複数画像の部分成功や実ネットワーク切断は未検証。利用者の意向により複数タブの実機確認は一旦保留する。

参照: [microCMSのコンテンツ状態](https://document.microcms.io/manual/content-status)、[ID指定の新規作成](https://document.microcms.io/content-api/put-content)、[IndexedDBトランザクション](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction)、[Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API)。

## 本番接続前の確認

- [x] `blogs` と `tags` はいずれもリスト形式（利用者確認）。実APIでの操作は未検証。
- [x] `tags` の表示名に使うフィールドIDは `name`（利用者確認）。
- [x] `tags` の取得は利用者が本番画面で確認。
- [ ] 選択可能なタグの数を確認する（現在は先頭100件）。
- [ ] コンテンツIDの許可文字と長さが、アプリ生成ID（英小文字 `p` と英小文字・数字32文字）を受け付ける。
- [ ] 本番用APIキーの最小権限、利用プラン、メディアAPI・S3連携の可否を確認する。
- [ ] 本番用Workers Secrets、フィールド対応、Accessの本人限定設定を別環境に用意する。
- [ ] 実際のネットワーク切断、複数タブ、再読み込みを含む二重投稿防止・結果照合を実装し検証する。
- [ ] 写真の形式・向き・位置情報の取り扱い、公開先での画像表示を検証する。
- [ ] 下書きのみを作成することを本番に影響しない環境で確認し、公開機能は明示操作と状態遷移のテストを実装してから追加する。
