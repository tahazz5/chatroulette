import process from 'node:process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const backend = process.env.CHATROULETTE_BACKEND || 'http://127.0.0.1:3001'
const proxy = {
  '/api': { target: backend },
  '/signal': { target: backend, ws: true },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy },
  preview: { proxy },
})
