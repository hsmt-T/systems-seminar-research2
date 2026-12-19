import { Hono } from 'hono'
import product from './routes/product.js'
import auth from './routes/auth.js'

const app = new Hono()

app.use('*', async (c, next) => {
    const startedAt = performance.now()
    await next()
    const duration = Math.round(performance.now() - startedAt)
    console.info(`[api-gateway] ${c.req.method} ${c.req.path} ${c.res.status} ${duration}ms`)
})

app.get('/health', (c) => c.json({ status: 'ok' }))
app.route('/auth', auth)
app.route('/product', product)

export default app
