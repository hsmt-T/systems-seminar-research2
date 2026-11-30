import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import product from './routes/product.js'

const app = new Hono()

app.get('/health', (c) => c.json({ status: 'ok' }))
app.route('/product', product)

serve({ fetch: app.fetch, port: 3000 })