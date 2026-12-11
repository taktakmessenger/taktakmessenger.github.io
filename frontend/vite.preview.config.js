import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Compila solo `preview.html`, para publicar la vista previa de los tableros
// como página estática (GitHub Pages) sin arrastrar el resto de la app.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist-preview',
    emptyOutDir: true,
    rollupOptions: {
      input: { preview: 'preview.html' },
      output: { manualChunks: { react: ['react', 'react-dom'] } },
    },
  },
});
