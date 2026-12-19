import assert from 'node:assert/strict'
import test from 'node:test'
import { status } from '@grpc/grpc-js'
import app from '../dist/app.js'
import { client } from '../dist/clients/grpc/product/client.js'

function postProduct(authorization) {
    const headers = { 'Content-Type': 'application/json' }
    if (authorization) headers.Authorization = authorization
    return app.request('/product', {
        method: 'POST',
        headers,
        body: JSON.stringify({ ownerId: 900, sku: 'SKU', name: '商品', price: 0, stock: 0 }),
    })
}

test('product creation forwards the bearer token and omits the caller supplied owner ID', async (t) => {
    const create = t.mock.method(client, 'createProduct', (request, metadata, _options, callback) => {
        assert.deepEqual(request, { sku: 'SKU', name: '商品', price: 0, stock: 0 })
        assert.deepEqual(metadata.get('authorization'), ['Bearer test-token'])
        callback(null, { product: { ownerId: '42' } })
    })
    assert.equal((await postProduct()).status, 401)
    assert.equal((await postProduct('Bearer inválid')).status, 401)
    assert.equal(create.mock.callCount(), 0)
    const response = await postProduct('Bearer test-token')
    assert.equal(response.status, 201)
    assert.deepEqual(await response.json(), { product: { ownerId: '42' } })
})

test('an authentication error from gRPC is returned as HTTP 401 JSON', async (t) => {
    t.mock.method(client, 'createProduct', (_request, _metadata, _options, callback) => {
        callback(Object.assign(new Error('Unauthenticated'), { code: status.UNAUTHENTICATED }))
    })
    const response = await postProduct('Bearer test-token')
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { error: '認証が必要です' })
})
