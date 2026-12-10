# API Gateway

HonoのAPIゲートウェイです。商品サービスにはgRPC、認証サービスにはRESTで接続します。

## 起動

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

既存の `/product` は別のgRPC商品APIです。この変更では `/auth/*` を追加しています。商品APIへのBearer認証の適用と所有者チェックはまだ実装していません。

## 検証

```sh
pnpm test
```

TypeScriptのビルドと認証ルートのテストを実行します。
