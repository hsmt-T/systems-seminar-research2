import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import { status } from '@grpc/grpc-js'
import { listProducts } from '../clients/grpc/product/find-all.js'
import { findByProduct } from '../clients/grpc/product/find-by-id.js'
import { createProduct, updateProduct, deleteProduct } from '../clients/grpc/product/mutations.js'
import type { CreateProductRequest } from '../clients/grpc/product/type.js'

const product = new Hono()

product.onError((error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status)
    const grpcError = error as Error & { code?: number; details?: string }
    switch (grpcError.code) {
        case status.UNAUTHENTICATED:
            return c.json({ error: '認証が必要です' }, 401)
        case status.INVALID_ARGUMENT:
            return c.json({ error: grpcError.details ?? '商品情報が不正です' }, 400)
        case status.NOT_FOUND:
            return c.json({ error: grpcError.details ?? '商品が見つかりません' }, 404)
        case status.ALREADY_EXISTS:
            return c.json({ error: grpcError.details ?? 'SKUは既に登録されています' }, 409)
        case status.UNAVAILABLE:
            return c.json({ error: '商品サービスに接続できません' }, 503)
        case status.DEADLINE_EXCEEDED:
            return c.json({ error: '商品サービスがタイムアウトしました' }, 504)
        default:
            console.error(error)
            return c.json({ error: '商品サービスの処理に失敗しました' }, 500)
    }
})

// protobufによる暗黙の型変換を防ぎ、値の範囲は商品サービスで検証する。
function productBody(partial: boolean) {
    return validator('json', (value: unknown, c) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            return c.json({ error: '商品情報をJSONオブジェクトで指定してください' }, 400)
        }
        const body = value as Record<string, unknown>
        const data: Partial<CreateProductRequest> = {}
        for (const key of ['sku', 'name', 'price', 'stock']) {
            const field = body[key]
            if (partial && field === undefined) continue
            const valid =
                key === 'sku' || key === 'name'
                    ? typeof field === 'string'
                    : typeof field === 'number' && Number.isSafeInteger(field)
            if (!valid) return c.json({ error: `${key}の型が不正です` }, 400)
            Object.assign(data, { [key]: field })
        }
        return data
    })
}

product.get('/', async (c) => {
    const result = await listProducts()
    return c.json(result)
})

product.use('/:id', async (c, next) => {
    const id = c.req.param('id')
    if (!id || !/^[1-9]\d*$/.test(id) || Number(id) > 2_147_483_647) {
        return c.json({ error: '商品IDは正の整数で指定してください' }, 400)
    }
    await next()
})

product.get('/:id', async (c) => {
    const id = c.req.param('id')
    const result = await findByProduct({ id })
    return c.json(result)
})

product.post('/', productBody(false), async (c) => {
    const authorization = c.req.header('Authorization')
    if (!authorization || !/^Bearer +[A-Za-z0-9._-]+$/i.test(authorization)) {
        return c.json({ error: '認証が必要です' }, 401)
    }
    const result = await createProduct(c.req.valid('json') as CreateProductRequest, authorization)
    return c.json(result, 201)
})

product.patch('/:id', productBody(true), async (c) => {
    const result = await updateProduct({ ...c.req.valid('json'), id: c.req.param('id') })
    return c.json(result)
})

product.delete('/:id', async (c) => {
    await deleteProduct({ id: c.req.param('id') })
    return c.body(null, 204)
})

export default product
