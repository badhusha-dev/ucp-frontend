import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The Client workspace embeds screens from the other applications (and the shared library, whose index pulls in MUI):
    // keep one copy of React, Redux, MUI and Emotion.
    dedupe: ['react', 'react-dom', 'react-redux', '@mui/material', '@mui/system', '@mui/utils', '@mui/styled-engine', '@emotion/react', '@emotion/styled'],
  },
  server: {
    port: 3013,
    cors: true,
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  preview: { port: 3013, cors: true },
});
