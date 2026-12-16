import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  // Unminified for now so error messages name the real function (temporary, for diagnosis).
  build: { minify: false },
});
