import { Metadata, type ServiceError } from '@grpc/grpc-js'
import { client } from './client.js'
import type {
    CreateProductRequest,
    GetProductRequest,
    GetProductResponse,
    UpdateProductRequest,
} from './type.js'

export function createProduct(
    request: CreateProductRequest,
    authorization: string,
): Promise<GetProductResponse> {
    const metadata = new Metadata()
    metadata.set('authorization', authorization)
    return new Promise((resolve, reject) => {
        client.createProduct(
            request,
            metadata,
            { deadline: Date.now() + 2_000 },
            (error: ServiceError | null, response?: GetProductResponse) => {
                if (error) return reject(error)
                if (!response) return reject(new Error('CreateProduct returned no response'))
                resolve(response)
            },
        )
    })
}

export function updateProduct(request: UpdateProductRequest): Promise<GetProductResponse> {
    return new Promise((resolve, reject) => {
        client.updateProduct(
            request,
            { deadline: Date.now() + 2_000 },
            (error: ServiceError | null, response?: GetProductResponse) => {
                if (error) return reject(error)
                if (!response) return reject(new Error('UpdateProduct returned no response'))
                resolve(response)
            },
        )
    })
}

export function deleteProduct(request: GetProductRequest): Promise<void> {
    return new Promise((resolve, reject) => {
        client.deleteProduct(request, { deadline: Date.now() + 2_000 }, (error: ServiceError | null) => {
            if (error) return reject(error)
            resolve()
        })
    })
}
