import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// GitHub Pages serves the site under /farmdex/.
export default defineConfig({
  base: '/farmdex/',
  plugins: [react()],
});
