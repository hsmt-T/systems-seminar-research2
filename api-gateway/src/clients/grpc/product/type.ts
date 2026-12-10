import type * as grpc from '@grpc/grpc-js'

export type Product = {
    id: string
    ownerId: string
    sku: string
    name: string
    price: string
    stock: string
}

export type ListProductsResponse = {
    products: Product[]
}

export type GetProductRequest = {
    id: string
}

export type GetProductResponse = {
    product?: Product
}

export type CreateProductRequest = {
    ownerId: number
    sku: string
    name: string
    price: number
    stock: number
}

export type UpdateProductRequest = Partial<Omit<CreateProductRequest, 'ownerId'>> & {
    id: string
}

type UnaryMethod<Request, Response> = (
    request: Request,
    options: grpc.CallOptions,
    callback: (error: grpc.ServiceError | null, response?: Response) => void,
) => grpc.ClientUnaryCall

export type ProductClient = grpc.Client & {
    createProduct: UnaryMethod<CreateProductRequest, GetProductResponse>
    updateProduct: UnaryMethod<UpdateProductRequest, GetProductResponse>
    deleteProduct: UnaryMethod<GetProductRequest, Record<string, never>>
    listProducts(
        request: { limit?: number; offset?: number },
        options: grpc.CallOptions,
        callback: (
            error: grpc.ServiceError | null,
            response?: ListProductsResponse,
        ) => void,
    ): grpc.ClientUnaryCall
    getProduct(
        request: GetProductRequest,
        options: grpc.CallOptions,
        callback: (
            error: grpc.ServiceError | null,
            response?: GetProductResponse,
        ) => void,
    ): grpc.ClientUnaryCall
}
