import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

const base = process.env.BASE_PATH?.trim() || '/'
if (!/^\/(?:[a-z0-9-]+\/)*$/.test(base)) throw new Error('BASE_PATH must look like / or /pyxida/.')

export default defineConfig({
  base,
  plugins: [tanstackStart(), nitro({ preset: 'node-server' }), react()],
  server: { host: 'localhost' },
})
