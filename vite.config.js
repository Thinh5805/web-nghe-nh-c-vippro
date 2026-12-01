import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { musicLibraryPlugin } from './server/musicLibraryPlugin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const musicRootDir = path.join(__dirname, 'nhạc');
const photosRootDir = path.join(__dirname, 'ảnh');

export default defineConfig({
  // Relative base './' ensures assets & media work on both root '/' and GitHub Pages '/web-nghe-nh-c-vippro/'
  base: './',
  plugins: [musicLibraryPlugin(musicRootDir, photosRootDir)],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three']
        }
      }
    }
  }
});
