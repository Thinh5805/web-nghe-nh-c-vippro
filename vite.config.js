import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { musicLibraryPlugin } from './server/musicLibraryPlugin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const musicRootDir = path.join(__dirname, 'nhạc');
const photosRootDir = path.join(__dirname, 'ảnh');

export default defineConfig({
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
