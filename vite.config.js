import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // GitHub Pages sert le site sous /BoiteIdees/, donc tous les assets doivent
  // être préfixés par ce chemin en prod. En dev (npm run dev), on garde "/".
  base: process.env.NODE_ENV === 'production' ? '/BoiteIdees/' : '/',
  server: {
    port: 5173,
    open: true
  }
})
