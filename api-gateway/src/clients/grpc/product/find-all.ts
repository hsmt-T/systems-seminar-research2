import type { ServiceError } from '@grpc/grpc-js'
import type { ListProductsResponse } from './type.js'
import { client } from './client.js'

export function listProducts(): Promise<ListProductsResponse> {
    return new Promise((resolve, reject) => {
        client.listProducts(
            { limit: 50 },
            { deadline: Date.now() + 2_000 },
            (error: ServiceError | null, response?: ListProductsResponse) => {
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
