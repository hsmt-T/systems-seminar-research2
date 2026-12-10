import { Hono } from 'hono'
import product from './routes/product.js'
import { authRoutes } from './routes/auth.js'

const app = new Hono()

app.get('/health', (c) => c.json({ status: 'ok' }))
app.route('/auth', authRoutes())
app.route('/product', product)

export default app
