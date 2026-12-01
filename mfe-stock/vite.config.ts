import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import federation from '@originjs/vite-plugin-federation'

export default defineConfig({
  resolve: {
    // One MUI/Emotion copy: shared-library (its index exports MUI components) would otherwise pick up the library's nested MUI 5.
    dedupe: ['@mui/material', '@mui/system', '@mui/utils', '@mui/styled-engine', '@emotion/react', '@emotion/styled'],
  },
  plugins: [
    react(),
    federation({
      name: 'stock_mfe',
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/ThemedApp',
      },
      shared: ['react', 'react-dom', 'react-redux', 'react-router-dom']
    })
  ],
  server: {
    proxy: { '/api': { target: 'http://localhost:8080', changeOrigin: true } },
    port: 3009,
    cors: true,
  },
  preview: {
    port: 3009,
    cors: true,
  },
  build: {
    modulePreload: false,
    target: 'esnext',
    minify: false,
    cssCodeSplit: false
  }
})
