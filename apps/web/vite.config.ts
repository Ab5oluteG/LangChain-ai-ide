import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:5174',
      '/ws': {
        target: 'http://127.0.0.1:5174',
        ws: true
      }
    }
  },
  resolve: {
    alias: {
      // Prevent any refractor imports from being resolved
      'refractor/lib/core': 'data:text/javascript,export default {}',
      'refractor': 'data:text/javascript,export default {}'
    }
  },
  optimizeDeps: {
    include: ['react-syntax-highlighter/dist/esm/light'],
    exclude: ['refractor'],
    esbuildOptions: {
      plugins: [
        {
          name: 'ignore-refractor',
          setup(build) {
            // Ignore all refractor imports
            build.onResolve({ filter: /^refractor/ }, () => {
              return { 
                path: 'refractor-stub',
                namespace: 'refractor-stub'
              };
            });
            build.onLoad({ filter: /.*/, namespace: 'refractor-stub' }, () => {
              return {
                contents: 'export default {}',
                loader: 'js'
              };
            });
          }
        }
      ]
    }
  }
});
