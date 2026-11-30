import { Hono } from 'hono'
import { listProducts } from '../clients/product.js'

const product = new Hono()

product.get('/', async (c) => {
    const result = await listProducts()
    return c.json(result)
})

export default product