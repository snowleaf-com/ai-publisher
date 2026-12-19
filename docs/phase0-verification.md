# Phase 0 技術検証の記録

更新日: 2026-12-19

## 今回確認したこと

- ローカル環境はNode.js v24.22.2とpnpmが利用可能。実アプリ、Cloudflare設定、microCMSの接続設定はリポジトリにない。
- PythonのローカルSQLiteで、同一操作に対する条件付き `UPDATE ... WHERE state='ready' RETURNING` を20並列で実行し、取得成功は1件だった。操作の二重着手を抑止する一案を確認した。これはD1や分散環境の実測ではなく、通信断・再起動後の結果照合も保証しない。
- [D1公式](https://developers.cloudflare.com/d1/sql-api/sql-statements/)は条件付きの原子的な更新と、複数SQLをまとめるbatchを案内している。D1とmicroCMSを一つのトランザクションにできないため、結果不明状態を残し、安易に再送しない設計が必要。
- [microCMSのPUT公式](https://document.microcms.io/content-api/put-content)ではコンテンツIDを指定して下書きを作成できる。事前にIDを記録すれば結果照合の候補になる。ただしID制約、重複IDでの挙動、下書き取得権限、結果不明直後の取得結果は実環境で未検証。自動再送は保証しない。
- [メディア登録公式](https://document.microcms.io/management-api/post-media)では1ファイル5MBまで、1リクエスト1ファイル。Amazon S3連携サービスでは同APIを利用できない。対象サービスの設定は未確認。

## 2026-12-19 テスト用microCMS接続

ユーザーが用意したテスト用サービスの `test-articles` にGETし、HTTP 200を確認した。指定IDの下書きPUTはHTTP 400で、`title` が想定外のキーとの応答だった。実際のフィールドIDを確認する必要がある。下書き・公開・画像登録の成功は未確認。テスト記事の作成成功は確認されていない。検証用キーの一時ファイルは削除した。

スキーマ修正後、指定ID `verify3c6aee25b6` で下書きPUTがHTTP 201となり、作成に成功した。同IDの通常GETは404だった。下書き取得には権限等の確認が必要。管理APIのメディア登録と下書きの公開状態変更はいずれもHTTP 403で、実行されていない。管理API権限や対象サービス設定の確認が必要。キーの一時ファイルは削除した。

その後、下書き全取得権限を有効化し、HTTPクライアントのUser-Agentを変更して再検証した。下書き取得はHTTP 200、テスト画像の登録はHTTP 201、上記テスト記事の下書きから公開への状態変更はHTTP 200、公開後の取得はHTTP 200となった。画像と公開済みテスト記事はテストサービスに残っている。前回の管理APIの403は通信方法を変えた後に解消したが、原因の断定はできない。画像を記事に設定した後の表示やタイムアウトからの復旧は未検証。APIキーの一時ファイルは削除した。

## 未完了

### 投稿結果不明時の調査・模擬検証

- [microCMS公式](https://help.microcms.io/ja/knowledge/duplicated-content-id)はコンテンツIDの重複不可を案内している。[ID設定](https://document.microcms.io/en/manual/content-id-setting)によれば利用可能文字と文字数はAPIごとに設定され、PUT時に検証される。IDを事前に記録して下書きPUT後に同じIDを照会する案は有力。重複PUTの実測は次節に記録し、照会時のキャッシュや反映遅延は未確認。
- ローカルのインメモリSQLiteで、ready→sendingの条件付き取得、二重取得拒否、結果不明状態での再送拒否、照合後のdoneへの遷移を模擬し、期待どおりになった。これはD1・ネットワーク・microCMSの統合テストではない。実際の照合では404だけで失敗確定せず、権限・キャッシュ・反映遅延を考慮して要確認状態を維持する。
- [microCMS公式](https://help.microcms.io/ja/knowledge/add-image-api)は画像登録後に画像URLを記事へ設定する手順を案内している。実登録の結果は次節に記録する。

### 画像付き下書きと重複登録の実測

テストサービスで1ピクセルのPNGを登録しHTTP 201を確認。画像URLをアイキャッチに設定した下書き `verify124c4b3cb4` を指定IDで作成しHTTP 201、同じIDでの下書き取得HTTP 200、タイトルと画像URLの一致を確認した。画像URL自体もHTTP 200でimage/pngとして取得できた。公開サイト画面での表示確認は行っていない。

同じID・内容で下書きPUTを再実行するとHTTP 400で既存コンテンツとの応答があり、再照会でタイトルが維持されていることを確認した。テストした条件に限る結果であり、実際の通信切断、並列リクエスト、反映遅延、別スキーマは未検証。画像と下書きはテストサービスに残存。検証用キーの一時ファイルは削除した。

### iPhone写真の暫定検証

一時的なローカル画面で写真を端末内のCanvasでJPEGに変換し、ユーザーがiPhoneで元画像と変換後画像の表示および向きが同じであることを確認した。入力形式は `image/jpeg`。端末・OSバージョン、サイズ削減率、複数画像は未確認。1枚の確認結果であり、全ての写真での動作を保証しない。

追加検証でHEICをiPhoneのファイルから選択し、ブラウザが `image/heic` として受け取り、CanvasでJPEGに変換できた。元写真は写真アプリで地図が表示され、位置情報が存在することをユーザーが確認。変換後JPEGにはEXIFが残ったが、検証画面のEXIF解析ではGPS IFDがないと表示された。検証画面の簡易解析による結果であり、別形式の位置情報や全画像についての除去を保証しない。HEIC変換後の向き、複数写真、端末・OS差、サイズ削減率、独立したメタデータツールによる確認は未検証。

### Cloudflare CLI

Cloudflare CLI `cf` v1.2.0を一時ディレクトリにインストールし、バージョン表示とOAuthログインを確認した。利用者は `snow-leaf.com` をCloudflareで管理しており、そのサブドメインを利用予定。DNSの読み取りでは候補 `publisher.snow-leaf.com` の既存レコードはなかった。Accessアプリ一覧はAccess未有効との応答で、Accessの有効化とWorkersへの配信は未検証。OAuthはトークン作成に関する2権限を外したが、その他478スコープが許可されたため、検証に必要な範囲への絞り込みを検討する。`cf` はプロジェクトの開発・デプロイにも利用できるが、内部でViteプラグインやWrangler等を呼び出す構成がある。[公式CLI](https://developers.cloudflare.com/cf/)、[プロジェクト実行方式](https://developers.cloudflare.com/cf/projects/)

ユーザーによるZero Trust Freeの初期設定後、Accessアプリ一覧の読み取りに成功し、既存アプリ0件を確認した。保護対象やポリシーは未作成で、認証の実動作とWorkersへの配信は未検証。

その後OAuthを7スコープに絞って再認証し、`publisher.snow-leaf.com` のAccessアプリとCloudflareログインの本人メールのみを許可するポリシーを作成し、ホストと関連付けを読み取り確認した。テスト用Workerは一時ディレクトリでビルド成功し、`workersDev` と `previewUrls` を無効に設定した。`cf deploy` はHTTP 403で失敗し、配備完了は確認されていない。追加の適切なWorker・DNS権限の特定および認証・迂回防止の実動作確認が必要。Access設定はCloudflare上に残っている。

Worker・DNSの権限を追加し再認証後、`cf deploy` でテスト用Workerをカスタムドメインに配備できた。未認証の `/` と `/api/check` はいずれもHTTP 302でAccessログインへ誘導、偽のJWTとCookieによるAPIアクセスはHTTP 403、workers.devへの未認証アクセスもHTTP 403。Worker設定の読み取りで `workers.dev` とプレビューはともに無効だった。本人以外の拒否、全ての代替経路、アプリ内でのJWT検証は未確認。この一時Workerには秘密情報はなく、JWTを自身で検証しないため、本番実装として使わない。検証用Worker、カスタムドメインおよびAccessアプリはCloudflare上に残っている。

利用者が実際にログインし、検証画面 `Access verification page` とAPI `Access verification API` を表示できたことを確認した。別アカウントによる拒否は未確認。

検証用Workerを更新し、`jose` でAccess JWTの署名・有効期限・発行者・Audienceを確認し、メールアドレスによる本人認可を行うようにした。Worker関数へのローカル直接呼び出しで、認証情報なしと不正形式JWTはいずれもHTTP 401となった。更新後も利用者がAPIを表示できた。本番実装ではない。

さらに、一時Workerの公開鍵取得部分だけをテスト鍵に差し替え、ローカルで署名付きJWTを生成して直接検証した。有効なJWTはHTTP 200、期限切れ・異なるAudience・異なる発行者・署名不一致はHTTP 401、別メールアドレスはHTTP 403となった。Cloudflare上で実際の別アカウントや期限切れトークンを使った試験、および鍵ローテーション・JWKS取得失敗の試験は未実施。

本番microCMSのスキーマ・プラン・権限、Cloudflare Access環境、対象iPhoneと写真は未確認。画像付き記事の公開サイトでの表示、実際の通信切断時の結果照合、認証迂回、画像変換とGPS除去、D1およびIndexedDBの実環境動作は未実施。Phase 0全体の完了条件は満たしていない。

次はiPhoneでの写真処理とCloudflare Accessの保護を検証する。通信切断時の照合や公開サイトでの画像表示も確認する。秘密鍵をリポジトリや会話に記載しない。
