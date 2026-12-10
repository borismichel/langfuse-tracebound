// Builds the trailer into one self-contained file next to the game: dist/tracebound-trailer.html.
// It reads the levels raw, solutions included, so it never ships inside the game itself.
import { renameSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const dist = join(import.meta.dirname, 'dist');

/** Names the output file after the trailer. */
function trailerFileName(): Plugin {
  return {
    name: 'tracebound:trailer-file-name',
    apply: 'build',
    closeBundle() {
      renameSync(join(dist, 'index.html'), join(dist, 'tracebound-trailer.html'));
    },
  };
}

export default defineConfig({
  root: join(import.meta.dirname, 'trailer'),
  plugins: [viteSingleFile({ removeViteModuleLoader: true }), trailerFileName()],
  build: {
    outDir: dist,
    emptyOutDir: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    modulePreload: false,
  },
});
