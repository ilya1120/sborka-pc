import { defineConfig } from 'vite';

// three.js и Supabase вынесены в отдельные чанки: браузер кеширует их отдельно от кода интерфейса.
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
    chunkSizeWarningLimit: 700,
  },
});
