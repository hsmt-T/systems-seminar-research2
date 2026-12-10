import { fileURLToPath } from 'node:url'
import * as grpc from '@grpc/grpc-js'
import { loadSync } from '@grpc/proto-loader'
import type { ProductClient } from './type.js'

const protoPath = fileURLToPath(
    new URL('../../../../proto/product/v1/product.proto', import.meta.url),
)

const definition = loadSync(protoPath, {
    longs: String,
    defaults: true,
})

const proto = grpc.loadPackageDefinition(definition) as unknown as {
    product: {
        v1: {
            ProductService: new (
                address: string,
                credentials: grpc.ChannelCredentials,
            ) => ProductClient
        }
    }
}

export const client = new proto.product.v1.ProductService(
    process.env.PRODUCT_SERVICE_ADDR ?? 'localhost:50051',
    grpc.credentials.createInsecure(), // ローカル開発用
)
