import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import federation from '@originjs/vite-plugin-federation';

export default defineConfig({
  resolve: {
    // One MUI/Emotion copy: shared-library (its index exports MUI components) would otherwise pick up the library's nested MUI 5.
    dedupe: ['@mui/material', '@mui/system', '@mui/utils', '@mui/styled-engine', '@emotion/react', '@emotion/styled'],
  },
  plugins: [react(), federation({ name: 'procurement_mfe', filename: 'remoteEntry.js', exposes: { './App': './src/ThemedApp' }, shared: ['react', 'react-dom'] })],
  build: { modulePreload: false, target: 'esnext', minify: false, cssCodeSplit: false, outDir: 'dist' },
  server: { port: 3012, cors: true, proxy: { '/api': { target: 'http://localhost:8080', changeOrigin: true } } },
  preview: { port: 3012, cors: true },
});
