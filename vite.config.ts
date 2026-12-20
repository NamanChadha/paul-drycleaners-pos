import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  define: { __POS_VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev') },
  plugins: [react()],
})
