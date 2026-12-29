import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const bucket = process.env.NDI_MINIO_BUCKET || 'ndi-documents';
if (
  !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) ||
  bucket.includes('..') ||
  ['api', 'assets', 'actuator', 'licenses', 'src', 'node_modules', 'minio'].includes(bucket)
) {
  throw new Error('MinIO 桶名无效或与应用路径冲突');
}
const upstream = new URL(process.env.NDI_MINIO_ENDPOINT || 'http://localhost:9000');
const fileHeaders = new Set([
  'content-length',
  'content-type',
  'range',
  'if-range',
  'if-none-match',
  'if-modified-since',
]);

export default defineConfig({
  plugins: [react()],
  server: {
    host: process.env.NDI_FRONTEND_HOST ?? '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {
      '^/api(?:/|$|[?])': process.env.NDI_DEV_API_TARGET ?? 'http://127.0.0.1:8080',
      [`/${bucket}/`]: {
        target: upstream.origin,
        changeOrigin: true,
        // 在建立上游请求前筛选，Expect 请求也不得携带平台凭据。
        bypass(req) {
          if (
            !['GET', 'HEAD', 'PUT'].includes(req.method ?? '') ||
            !req.url?.match(/[?&]X-Amz-Signature=[a-f0-9]{64}(&|$)/)
          )
            return false;
          for (const name of Object.keys(req.headers)) {
            if (!fileHeaders.has(name)) delete req.headers[name];
          }
        },
        configure(proxy) {
          proxy.on('proxyRes', (response) => {
            delete response.headers['set-cookie'];
            response.headers['x-content-type-options'] = 'nosniff';
            response.headers['referrer-policy'] = 'no-referrer';
            response.headers['content-security-policy'] =
              "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
          });
        },
      },
    },
  },
});
