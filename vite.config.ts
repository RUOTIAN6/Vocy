import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { createYouTubeDevProxyPlugin } from './vite/youtube-dev-proxy'

const ALLOWED_PROXY_PATHS = [/\/models$/i, /\/chat\/completions$/i]

/**
 * 仅在本地 dev/preview 服务器挂载的大模型同源代理插件
 * NOTE: 不少第三方中转站未配置浏览器 CORS 头（甚至对 OPTIONS 返回 403），
 * 通过本机 Node 转发可让浏览器预览顺利调用；iPad 真机端则走 CapacitorHttp 原生请求。
 */
function createLocalLlmProxyPlugin(): Plugin {
  const attachMiddleware = (
    middlewares: {
      use: (
        route: string,
        handler: (
          req: import('node:http').IncomingMessage,
          res: import('node:http').ServerResponse,
          next: () => void,
        ) => void,
      ) => void
    },
  ): void => {
    middlewares.use('/api/llm-proxy', async (req, res, next) => {
      if (!req.method || (req.method !== 'GET' && req.method !== 'POST')) {
        next()
        return
      }

      const rawTarget = req.headers['x-target-url']
      const targetUrlStr = Array.isArray(rawTarget) ? rawTarget[0] : rawTarget
      if (!targetUrlStr) {
        res.statusCode = 400
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ error: { message: '缺少 X-Target-URL 请求头' } }))
        return
      }

      let targetUrl: URL
      try {
        targetUrl = new URL(targetUrlStr)
      } catch {
        res.statusCode = 400
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ error: { message: '目标 URL 格式无效' } }))
        return
      }

      const isAllowedScheme = targetUrl.protocol === 'https:' || targetUrl.protocol === 'http:'
      const isAllowedPath = ALLOWED_PROXY_PATHS.some((re) => re.test(targetUrl.pathname))
      if (!isAllowedScheme || !isAllowedPath) {
        res.statusCode = 403
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(
          JSON.stringify({
            error: { message: '本地代理仅允许转发 HTTP/HTTPS 的 /models 与 /chat/completions 接口' },
          }),
        )
        return
      }

      const authHeader = req.headers['authorization']
      const forwardHeaders: Record<string, string> = {}
      if (typeof authHeader === 'string' && authHeader) {
        forwardHeaders['Authorization'] = authHeader
      }

      let bodyBuffer: Buffer | undefined
      if (req.method === 'POST') {
        forwardHeaders['Content-Type'] = 'application/json'
        const chunks: Buffer[] = []
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
        }
        bodyBuffer = Buffer.concat(chunks)
      }

      try {
        const upstream = await fetch(targetUrl.toString(), {
          method: req.method,
          headers: forwardHeaders,
          body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
        })
        const responseText = await upstream.text()
        res.statusCode = upstream.status
        res.setHeader(
          'Content-Type',
          upstream.headers.get('content-type') ?? 'application/json; charset=utf-8',
        )
        res.end(responseText)
      } catch (err) {
        const message = err instanceof Error ? err.message : '转发目标接口失败'
        res.statusCode = 502
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ error: { message: `上游接口连接失败：${message}` } }))
      }
    })
  }

  return {
    name: 'ytlearn-local-llm-proxy',
    configureServer(server) {
      attachMiddleware(server.middlewares)
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares)
    },
  }
}

export default defineConfig({
  plugins: [react(), createLocalLlmProxyPlugin(), createYouTubeDevProxyPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/__tests__/**/*.test.ts'],
  },
})
