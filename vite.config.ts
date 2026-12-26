import { defineConfig } from 'vite';

import { artPlugin, assembleArt } from './scripts/art-pack.mjs';

export default defineConfig(({ command }) => {
  const art = command === 'build' ? assembleArt() : null;
  return {
    base: art ? '/assets/war-games/' : '/',
    publicDir: art ? false : 'public',
    plugins: art ? [artPlugin(art)] : [],
    define: { __ART_PACKS__: JSON.stringify(art?.index ?? []) },
    build: {
      target: 'es2022',
      assetsDir: 'build',
      assetsInlineLimit: 0,
      sourcemap: false,
      cssCodeSplit: false,
      chunkSizeWarningLimit: 950,
      rolldownOptions: {
        output: {
          codeSplitting: { groups: [{ name: 'engine', test: /node_modules\/(?:three|meshoptimizer)\// }] },
          entryFileNames: 'build/[name]-[hash].mjs',
          chunkFileNames: 'build/[name]-[hash].mjs'
        }
      }
    }
  };
});
