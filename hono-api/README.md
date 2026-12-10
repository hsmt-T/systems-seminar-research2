# Hono API

Cloudflare Workers向けのHono APIです。Prisma ORM 7でDockerのPostgreSQLに接続します。
認証は独立した [auth-service](../auth-service/README.md) をREST経由で利用します。
商品・注文の所有者チェックは業務API側で行います。
以下のコマンドは、リポジトリ直下から `cd hono-api` した後に実行してください。

## Dockerで起動・接続確認

Docker Engine / Docker DesktopとDocker Composeが必要です。
初回のみ、Git管理対象外のDocker用設定ファイルを作成します。
既存のファイルがある場合は上書きせず内容を確認してください。

```sh
printf '%s\n' 'DATABASE_URL="postgresql://user:hono@postgres:5432/hono-db"' > .dev.vars.docker
# JWT_SECRET は auth-service/.env に設定
```

```sh
# 先に ../auth-service で .env の設定と docker compose up --build -d を実行
# 初回起動・依存関係やスキーマ変更後の再ビルド
docker compose up --build -d

# 作成済みマイグレーションをDBに適用
docker compose run --rm hono-api pnpm db:deploy

# コンテナの状態・APIログを確認
docker compose ps
docker compose logs --tail 100 -f hono-api
```

ログの追跡は `Ctrl+C` で終了します。コンテナは稼働したままです。

```sh
# APIの応答確認
curl --fail-with-body http://localhost:8787/

# APIのヘルスチェック
curl --fail-with-body http://localhost:8787/health

# Prisma経由のDB接続確認（SELECT 1）
curl --fail-with-body http://localhost:8787/health/db
```

`/` は `Hello Hono!`、`/health` は `{"status":"ok"}` を返します。
`/health/db` は接続成功時にHTTP 200と `{"status":"ok","database":"ok"}`、
失敗時にHTTP 503と `{"status":"error","database":"unavailable"}` を返します。

```sh
# コンテナを停止
docker compose stop

# 停止したコンテナを起動
docker compose start

# コンテナ・ネットワークを削除（DBのボリュームは保持）
docker compose down
```

APIは http://localhost:8787 、認証サービスは http://localhost:3001 で公開します。
Docker用の `wrangler.docker.jsonc` は認証先を `http://auth-service:3001` に設定します。
`.dev.vars.docker` に `AUTH_SERVICE_URL` を記載する場合も、このDocker内のURLを使ってください。
認証サービスは独立したComposeで動き、`auth-service/.env` の `JWT_SECRET` と専用DBを使用します。`src` の変更はWranglerが検知します。
DockerはNode.js 24とpnpm 10.24.0を使用します。API自体はWorkersのランタイムで動作します。

## PostgreSQLを直接確認

```sh
# psqlを起動
docker compose exec postgres psql -U user -d hono-db
```

psql内で実行するコマンドです。終了は `\q` です。

```sql
\dt
\d "Product"
SELECT 1;
SELECT id, "ownerId", name FROM "Product" LIMIT 10;
\q
```

| 項目               | 値               |
| ------------------ | ---------------- |
| Docker内の接続先   | `postgres:5432`  |
| ホストからの接続先 | `localhost:5433` |
| DB名               | `hono-db`        |
| 開発用ユーザー     | `user`           |
| 開発用パスワード   | `hono`           |

Dockerでは `.dev.vars.docker` を `/app/.dev.vars` にマウントしてWranglerに渡し、
Prisma CLIにはComposeの `environment.DATABASE_URL` を渡します。

## Prismaの操作

スキーマは `prisma/schema.prisma`、マイグレーションは `prisma/migrations` です。
`Product`・`Order`・`OrderItem`・`Favorite` モデルを定義しています。
`User` は認証サービスの専用DBにあり、業務DBには本人のIDだけを保存します。
既存DBへの初回適用では旧 `User` テーブルを削除するため、先に [既存ユーザーの移行](../auth-service/README.md#既存ユーザーの移行) を実施してください。
商品・在庫・注文・お気に入りの仕様は [docs/API.md](docs/API.md) を参照してください。
生成クライアント `generated/prisma` はGit管理対象外です。

```sh
# スキーマを検証
docker compose run --rm hono-api pnpm db:validate

# スキーマ編集後にマイグレーションを作成・適用（名前は変更内容に合わせる）
docker compose run --rm hono-api pnpm db:migrate --name add_user_field

# クライアントを再生成したイメージでAPIを起動
docker compose up --build -d

# 作成済みマイグレーションを適用
docker compose run --rm hono-api pnpm db:deploy

# 適用状況を確認
docker compose run --rm hono-api pnpm exec prisma migrate status
```

`db:migrate` は開発用です。既存DBのリセットを求められた場合は、実行前に内容を確認してください。

## ホスト側で開発・Prisma Studioを使う

Node.js 24とpnpm 10.24.0が必要です。
Wranglerは `.dev.vars`、現在の `prisma.config.ts` は `.env` を読み込みます。
次のコピーは初回のみ実行し、既存の設定ファイルがある場合は内容を確認して編集してください。

```sh
pnpm install --frozen-lockfile
pnpm --dir ../auth-service install --frozen-lockfile
printf '%s\n' 'DATABASE_URL="postgresql://user:hono@localhost:5433/hono-db"' > .dev.vars
cp .dev.vars .env

# 別ターミナルで auth-service の .env を設定し、pnpm --dir ../auth-service dev を実行
# DBだけDockerで起動
docker compose up -d postgres

# 作成済みマイグレーションを適用
pnpm db:deploy

# 型定義・Prismaクライアントを生成してAPIを起動
pnpm dev
```

ホストから接続する両ファイルの `DATABASE_URL` は、開発用DBでは次の値です。

```dotenv
DATABASE_URL="postgresql://user:hono@localhost:5433/hono-db"
```

`.env`、`.dev.vars`、`.dev.vars.docker` はGit管理対象外です。
DockerのAPIが8787番ポートで起動中の場合は、`docker compose stop hono-api` で停止してから `pnpm dev` を実行してください。

```sh
pnpm db:generate                       # Prismaクライアントを生成
pnpm db:validate                       # スキーマを検証
pnpm db:migrate --name add_user_field   # 開発用マイグレーションの作成・適用
pnpm db:deploy                         # 作成済みマイグレーションの適用
pnpm exec prisma migrate status        # 適用状況を確認
pnpm db:studio                         # DBをブラウザーで閲覧・編集
```

Prisma StudioはCLIに表示されるURLをブラウザーで開きます。終了は `Ctrl+C` です。

## Lint・整形・型チェック

```sh
pnpm check         # Prisma生成・スキーマ検証・Lint・整形チェック・型チェック
pnpm lint          # Lint
pnpm lint:fix      # 修正可能なLint指摘を修正
pnpm format        # フォーマットを適用
pnpm format:check  # フォーマットを検査
pnpm typecheck     # Workersの型を生成して型チェック
pnpm cf-typegen    # Workersの型定義のみ再生成
```

Dockerで検査する場合は次のコマンドを使います。

```sh
docker compose build
docker compose run --rm hono-api pnpm check
```

ESLintは型情報を使って検査します。Prettierはシングルクォート・セミコロンなし・2スペース・LF改行です。
GitHub ActionsはPRの作成・更新、`main` へのpush、手動実行で `pnpm check` を実行します。

## DATABASE_URLの型エラーが出た場合

ホスト側のエディターで `CloudflareBindings` に `DATABASE_URL` が存在しない場合は、ホスト側で実行します。

```sh
pnpm cf-typegen
pnpm typecheck
```

`worker-configuration.d.ts` は `wrangler.jsonc` の `secrets.required` から生成します。
Docker内の型生成はホスト側には反映されません。`pnpm dev` は起動時に型も生成します。
エラーが残る場合は、エディターのTypeScriptサーバーを再起動してください。

## Cloudflare Workersへのデプロイ

本番Workersから到達可能なPostgreSQLを用意し、そのURLをシークレットに登録します。
Dockerの開発用DBには、本番Workersから直接接続できません。

```sh
pnpm exec wrangler login
pnpm exec wrangler secret put DATABASE_URL
pnpm deploy
```

`secret put` の入力待ちで本番DBの接続URLを入力します。
本番DBへのマイグレーションは、本番の `DATABASE_URL` を設定した環境で `pnpm db:deploy` を実行します。

Dockerからデプロイする場合は、シェルの環境変数に `CLOUDFLARE_API_TOKEN` と
`CLOUDFLARE_ACCOUNT_ID` を設定して実行します。

```sh
docker compose build
docker compose run --rm \
  --env CLOUDFLARE_API_TOKEN \
  --env CLOUDFLARE_ACCOUNT_ID \
  hono-api pnpm deploy
```

## EC API

Swagger UI は http://localhost:8787/docs、OpenAPI 3.0 定義は
http://localhost:8787/openapi.json で公開します。
認証・商品・在庫・注文・お気に入りの入力とレスポンスを確認できます。
`POST /auth/register` で登録し、`POST /auth/login` の `accessToken` を
Swagger UI の `Authorize` に入力すると、認証付き API を実行できます。
トークン本体だけを入力してください（`Bearer` は自動付与）。
`Try it out` の実行は接続先 DB のデータを更新します。
Swagger UI は CDN から JavaScript・CSS を読み込みます。

エンドポイント、入力・出力、オニオンアーキテクチャの構成は [docs/API.md](docs/API.md) を参照してください。
`pnpm test` でAPIとユースケースのテストを実行します。

## 認証サービスへの移行

`hono-api` の実行環境では `JWT_SECRET` を使用しなくなりました。秘密鍵は認証サービスに移し、既存のJWTを維持する場合は値を変えずに設定します。ホスト開発では `wrangler.jsonc` の `AUTH_SERVICE_URL` の既定値が `http://127.0.0.1:3001` です。本番Workersには到達可能な認証サービスのHTTPS URLを設定してください。

`/auth/register`、`/auth/login`、`/auth/me` の公開形式は維持します。認証サービスの停止・通信失敗時は、認証が必要な操作を503で拒否します。認証と業務のDBは別です。認証DBの起動は `auth-service/compose.yaml` が担当します。

`pnpm test` の前に `pnpm --dir ../auth-service install --frozen-lockfile` も実行してください。`pnpm test:integration` はテスト用 `JWT_SECRET` を `.dev.vars` から読み、認証サービスを一時起動します。この値はテスト用サーバーに渡すためのもので、Workersの認証処理には使用しません。

統合テストには `DATABASE_URL`（専用 `ec_api_test`）に加え、`AUTH_DATABASE_URL`（別の専用 `auth_api_test`）を設定してください。認証DBの初期化と認証サービスの起動・停止はテストスクリプトが行います。
