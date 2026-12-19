# API Gateway

HonoのAPIゲートウェイです。商品サービスにはgRPC、認証サービスにはRESTで接続します。

## Dockerで起動

[auth-service](../auth-service/README.md) を先に Docker Compose で起動してください。
ゲートウェイは認証サービスと同じ `auth-service-network` に参加します。

```sh
cd api-gateway
docker compose up --build
```

`http://localhost:3000/health` で起動を確認できます。
ホストで `pnpm dev` が動いている場合は、ポート3000を空けてから起動してください。
起動とリクエストのログはターミナルに表示されます。バックグラウンドで起動する場合は
`docker compose up --build -d` の後に `docker compose logs -f api-gateway` で確認できます。

認証サービスの既定の接続先は `http://auth-service:3001` です。
商品 API を使う場合は [product-service](../product-service/README.md) をホストで起動してください。
ゲートウェイからは `host.docker.internal:50051` に接続します。
Compose の接続先を変更するときは `GATEWAY_AUTH_SERVICE_URL` と
`GATEWAY_PRODUCT_SERVICE_ADDR` を設定してください。

## ホストで起動

Node.js 24を使用します。

```sh
cd api-gateway
pnpm install --frozen-lockfile
cp .env.example .env
pnpm dev
```

HTTPの待ち受けは `http://localhost:3000` です。`.env` は `dev` と `start` で読み込みます。

| 設定                   | 既定値                  | 用途                     |
| ---------------------- | ----------------------- | ------------------------ |
| `AUTH_SERVICE_URL`     | `http://127.0.0.1:3001` | 認証サービスのREST接続先 |
| `PRODUCT_SERVICE_ADDR` | `localhost:50051`       | 商品サービスのgRPC接続先 |

認証サービスと専用DBの起動方法は [auth-service/README.md](../auth-service/README.md) を参照してください。ゲートウェイにはDB接続情報やJWT署名用秘密鍵を設定しません。

## 認証API

| メソッド | パス             | 動作                              |
| -------- | ---------------- | --------------------------------- |
| POST     | `/auth/register` | ユーザー登録（201）               |
| POST     | `/auth/login`    | ログインしJWTを取得（200）        |
| GET      | `/auth/me`       | Bearer JWTで本人情報を取得（200） |

入力と出力は認証サービスと同じです。入力不正400・認証失敗401・メール重複409を維持します。通信失敗・5秒のタイムアウト・認証サービスの障害では503を返します。認証レスポンスには `Cache-Control: no-store` を付け、本文は16 KiBまで受け付けます。

```sh
curl http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@example.com","password":"a-long-password"}'

curl http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@example.com","password":"a-long-password"}'

# ログインで取得したトークンを付ける
curl http://localhost:3000/auth/me -H "Authorization: Bearer $ACCESS_TOKEN"
```

`src/clients/rest/auth/` が認証サービスとの通信を、`src/clients/grpc/product/` が商品サービスとの通信を担当します。JWTの発行・検証とユーザー保存は認証サービス側で行います。

認証クライアントの `client.ts` は接続設定、`type.ts` は型定義を持ちます。呼び出しは `register.ts`・`login.ts`・`current-user.ts` に分け、共通のHTTP通信・タイムアウト・エラー変換は `request.ts` にまとめています。

既存の `/product` は別のgRPC商品APIです。この変更では `/auth/*` を追加しています。`POST /product` はログインで取得したRS256の Bearer JWTを gRPC メタデータで商品サービスに転送します。商品サービスが公開鍵で検証し、JWTのユーザーIDを商品の所有者にします。作成リクエストのJSONには `sku`、`name`、`price`、`stock` を指定します。商品更新・削除の所有者チェックは未実装です。

## 検証

```sh
pnpm test
```

TypeScriptのビルドと認証ルートのテストを実行します。
