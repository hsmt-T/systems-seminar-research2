import { Hono } from 'hono'
import product from './routes/product.js'

const app = new Hono()

app.get('/health', (c) => c.json({ status: 'ok' }))
app.route('/product', product)

export default app
