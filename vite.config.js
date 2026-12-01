import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { musicLibraryPlugin } from './server/musicLibraryPlugin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const musicRootDir = path.join(__dirname, 'nhạc');

export default defineConfig({
  plugins: [musicLibraryPlugin(musicRootDir)],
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
