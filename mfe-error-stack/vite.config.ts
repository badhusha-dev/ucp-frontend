import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import federation from '@originjs/vite-plugin-federation';

export default defineConfig({
  resolve: {
    // One MUI/Emotion copy: shared-library (its index exports MUI components) would otherwise pick up the library's nested MUI 5.
    dedupe: ['@mui/material', '@mui/system', '@mui/utils', '@mui/styled-engine', '@emotion/react', '@emotion/styled'],
  },
  plugins: [
    react(),
    federation({
      name: 'error_stack_mfe',
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/App',
        './ErrorOverviewPage': './src/pages/ErrorOverviewPage',
        './ErrorGroupsPage': './src/pages/ErrorGroupsPage',
        './ErrorDetailPage': './src/pages/ErrorDetailPage',
      },
      shared: ['react', 'react-dom', 'react-router-dom'],
    }),
  ],
  build: {
    modulePreload: false,
    target: 'esnext',
    minify: false,
    cssCodeSplit: false,
    outDir: 'dist',
  },
  server: {
    proxy: { '/api': { target: 'http://localhost:8080', changeOrigin: true } },
    port: 3010,
    cors: true,
  },
});
