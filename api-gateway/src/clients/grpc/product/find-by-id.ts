import type { ServiceError } from '@grpc/grpc-js'
import { client } from './client.js'
import type { GetProductRequest, GetProductResponse } from './type.js'

export function findByProduct(request: GetProductRequest): Promise<GetProductResponse> {
    return new Promise((resolve, reject) => {
        client.getProduct(
            request,
            { deadline: Date.now() + 2_000 },
            (error: ServiceError | null, response?: GetProductResponse) => {
                if (error) return reject(error)
                if (!response) return reject(new Error('GetProduct returned no response'))
                resolve(response)
            },
        )
    })
}
