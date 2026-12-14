import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: process.env.WEB_HOST ?? '127.0.0.1',
    allowedHosts: ['tristuno.bytesbylyh.dev'],
    proxy: { '/api': 'http://localhost:3001' },
  },
})
