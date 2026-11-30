import { fileURLToPath } from 'node:url'
import * as grpc from '@grpc/grpc-js'
import { loadSync } from '@grpc/proto-loader'

type Product = {
    id: string
    ownerId: string
    sku: string
    name: string
    price: string
    stock: string
}

type ListProductsResponse = {
    products: Product[]
}

type ProductClient = grpc.Client & {
    listProducts(
            request: { limit?: number; offset?: number },
            options: grpc.CallOptions,
        callback: (
            error: grpc.ServiceError | null,
            response?: ListProductsResponse,
        ) => void,
    ): grpc.ClientUnaryCall
}

const protoPath = fileURLToPath(
    new URL('../../proto/product/v1/product.proto', import.meta.url),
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

const client = new proto.product.v1.ProductService(
    process.env.PRODUCT_SERVICE_ADDR ?? 'localhost:50051',
    grpc.credentials.createInsecure(), // ローカル開発用
)

export function listProducts(): Promise<ListProductsResponse> {
    return new Promise((resolve, reject) => {
        client.listProducts(
            { limit: 50 },
            { deadline: Date.now() + 2_000 },
            (error, response) => {
                if (error) {
                    reject(error)
                    return
                }

                if (!response) {
                    reject(new Error('ListProducts returned no response'))
                    return
                }
                resolve(response)
            },
        )
    })
}