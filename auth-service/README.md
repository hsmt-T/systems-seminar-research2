# Auth Service

Hono + RESTの認証サービスです。ユーザー登録、パスワード照合、JWT発行・検証を担当し、専用のPostgreSQLにユーザーを保存します。Node.js 24とpnpm 10.24.0を使用します。

## Dockerで起動

```sh
cd auth-service
cp .env.example .env
mkdir -p keys
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out keys/private.pem
openssl pkey -in keys/private.pem -pubout -out keys/public.pem

docker compose up --build -d
curl --fail-with-body http://localhost:3001/health/db
```

`compose.yaml` で認証APIとPostgreSQLを起動します。DBは初回起動時に `db/init/001_users.sql` で初期化します。

| 用途                   | 接続先                                          |
| ---------------------- | ----------------------------------------------- |
| 認証API                | `http://localhost:3001`                         |
| ホストから認証DB       | `postgresql://auth:auth@localhost:5435/auth-db` |
| 認証コンテナから認証DB | `postgres:5432/auth-db`                         |
| 永続データ             | Composeの `auth_postgres_data` ボリューム       |

業務DBの5433番、商品サービスDBの5434番とは別のDB・ボリュームです。`hono-api` をDockerで使う場合は、認証サービスを先に起動してください。両方のAPIが `auth-service-network` に接続し、`hono-api` は `http://auth-service:3001` へRESTでアクセスします。各PostgreSQLはそれぞれのComposeの内部ネットワークだけに接続します。

```sh
cd ../hono-api
docker compose up --build -d
# 新規環境では業務DBのマイグレーションも適用
# 既存環境では先に下の「既存ユーザーの移行」を実施
docker compose run --rm hono-api pnpm db:deploy
```

## ホストで開発

```sh
cd auth-service
pnpm install --frozen-lockfile
# .env を設定済みであることを確認
docker compose up -d postgres
pnpm db:init
pnpm dev
```

`DATABASE_URL` は専用認証DB、`PORT` の既定値は3001です。ホストの `hono-api` には `AUTH_SERVICE_URL=http://127.0.0.1:3001` を設定します。鍵のファイルパスは `JWT_PRIVATE_KEY_PATH` と `JWT_PUBLIC_KEY_PATH` で設定します。Docker の場合は両方の鍵を読み取り専用でマウントし、コンテナの実行ユーザーに読み取り権限が必要です。商品サービスには公開鍵だけを渡します。本番の `AUTH_SERVICE_URL` には到達可能なHTTPS URLを設定してください。

## REST API

| メソッド | パス             | 動作                                                                                 |
| -------- | ---------------- | ------------------------------------------------------------------------------------ |
| POST     | `/auth/register` | `{ email, password, name? }` で登録、201と`{ user }`                                 |
| POST     | `/auth/login`    | `{ email, password }` でログイン、200と`{ user, accessToken, tokenType, expiresIn }` |
| GET      | `/auth/me`       | Bearerトークンを検証し、200と`{ user }`                                              |
| GET      | `/health`        | プロセスの稼働確認                                                                   |
| GET      | `/health/db`     | 認証DBへの接続確認                                                                   |

既存APIと同じ入力制約・JSON形式です。重複メールは409、入力不正は400、不正な認証情報や削除済みユーザーは401です。パスワードやハッシュはレスポンスに含めません。JWTはRS256、issuer `hono-ec-api`、audience `ec-api`、有効期間1時間です。HS256で発行済みのトークンを使っているユーザーは再ログインが必要です。

`hono-api` の `/auth/*` は互換用のREST窓口として残ります。保護された業務APIは `/auth/me` で本人確認します。通信失敗・5秒のタイムアウト・不正な認証結果では503を返し、業務操作を実行しません。

## 認可とDBの境界

認証DBの `User` はこのサービスだけが読み書きします。業務DBは `User` モデルとユーザーへの外部キーを持たず、認証サービスで確認したユーザーIDを `ownerId` / `userId` として保存します。商品・注文・お気に入りの所有者チェックは業務リポジトリで継続します。

ユーザーを認証DBから削除しても、過去の注文や商品は自動削除しません。既存のトークンはユーザーの存在確認で拒否します。本人確認に本文や任意のユーザーIDヘッダーは使用しません。

## 既存ユーザーの移行

新規環境では不要です。既存DBにユーザーがある場合は、業務DBの新しいマイグレーションを適用する**前**に行ってください。新マイグレーションは業務DBの旧 `User` テーブルを削除します。

1. 旧DBをバックアップし、旧API・新認証サービスへの登録などの書き込みを停止する。
2. 新認証DBを初期化し、`User` が空であることを確認する。
3. `auth-service/.env` の `DATABASE_URL` を新認証DBに、`LEGACY_DATABASE_URL` を旧業務DBに設定する。既存のRS256トークンを維持する場合は同じ鍵ペアを使用する。
4. 次のコマンドを実行し、移行した件数を確認する。

```sh
cd auth-service
pnpm db:import-users
```

旧DBは読み取り専用トランザクションで参照し、変更しません。新DBは空の場合だけトランザクションで取り込みます。ID・作成日時・scryptハッシュとシーケンスの状態を保存するため、発行時と同じ鍵ペアを使ったRS256トークンと業務データの所有者IDを維持できます。移行先が空でない場合は変更せず終了します。

5. 新認証サービスで既存アカウントのログインを確認してから、業務DBに `hono-api` の `pnpm db:deploy` を適用する。
6. `hono-api` の `AUTH_SERVICE_URL` を新サービスに設定し、両サービスを再開する。

このリポジトリの実装作業では既存の開発DB・本番DBのユーザーデータを移行・削除していません。

## 検証

```sh
pnpm check
```

Lint・整形・型チェックと、登録・ログイン・JWT・パスワード・削除済みユーザーのテストを実行します。`hono-api` のテストでもREST境界の互換性と障害時の拒否を確認します。

実DB・Workers統合テストは `hono-api` の `pnpm test:integration` を使います。業務用 `ec_api_test` と認証用 `auth_api_test` を別々に指定します。テスト時に認証サービスを一時起動し、終了時に停止します。
