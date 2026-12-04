import { resolve } from 'node:path';
import { defineConfig, mergeConfig, type Connect } from 'vite';
import publicConfig from './vite.config.ts';

const apiProxyTarget = process.env.CONCERT_API_PROXY_TARGET;

const serveManagement: Connect.NextHandleFunction = (req, _res, next) => {
  const path = req.url?.split('?')[0];
  if (path === '/admin' || path?.startsWith('/admin/') || path?.startsWith('/team-edit/') || path?.startsWith('/staff/tickets/')) {
    req.url = '/management.html';
  }
  next();
};

export default mergeConfig(publicConfig, defineConfig({
  plugins: [{
    name: 'deulbull-management-entry',
    configureServer(server) { server.middlewares.use(serveManagement); },
    configurePreviewServer(server) { server.middlewares.use(serveManagement); },
  }],
  server: {
    proxy: {
      '/api': apiProxyTarget || {
        target: 'http://localhost:8080',
        // Keep Host aligned with the browser's Origin for local requests.
        changeOrigin: false,
      },
    },
  },
  build: {
    rolldownOptions: {
      input: {
        public: resolve(import.meta.dirname, 'index.html'),
        management: resolve(import.meta.dirname, 'management.html'),
      },
    },
  },
}));
