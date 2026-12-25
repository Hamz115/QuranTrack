import { existsSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  define: { 'import.meta.env.VITE_READER_CREDITS': JSON.stringify(String(existsSync('public/reader-notices.txt'))) },
  plugins: [react()],
})
