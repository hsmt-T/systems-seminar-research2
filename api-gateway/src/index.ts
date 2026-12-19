import { serve } from '@hono/node-server'
import app from './app.js'

serve({ fetch: app.fetch, port: 3000 }, ({ port }) => {
    console.info(`[api-gateway] Listening at http://localhost:${port}`)
})
