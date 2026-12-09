// Builds the game into one self-contained file: dist/tracebound-v<version>[-dev].html.
// `npm run build` runs `npm run check` before this, so a level that fails its check never ships.
import { renameSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { buildVersion } from './scripts/version.ts';

const version = buildVersion();
const dist = join(import.meta.dirname, 'dist');

/** Drops each level's `solutions` and `pressure` before Vite turns the JSON into a module. */
function stripLevelAnswers(): Plugin {
  return {
    name: 'tracebound:strip-level-answers',
    enforce: 'pre',
    transform(code, id) {
      if (!/[\\/]levels[\\/]\d\d-[^\\/]+\.json$/.test(id)) return;
      const { solutions: _s, pressure: _p, ...shipped } = JSON.parse(code) as Record<string, unknown>;
      return { code: JSON.stringify(shipped), map: null };
    },
  };
}

/** Names the one output file after the version. */
function versionedFileName(): Plugin {
  return {
    name: 'tracebound:versioned-file-name',
    apply: 'build',
    closeBundle() {
      renameSync(join(dist, 'index.html'), join(dist, `tracebound-${version}.html`));
    },
  };
}

export default defineConfig({
  define: { __TRACEBOUND_VERSION__: JSON.stringify(version) },
  plugins: [stripLevelAnswers(), viteSingleFile({ removeViteModuleLoader: true }), versionedFileName()],
  build: {
    outDir: dist,
    emptyOutDir: true,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    modulePreload: false,
  },
});
