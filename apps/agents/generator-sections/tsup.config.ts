import { defineConfig } from 'tsup';

// Bundle the agent's public entry (runSmart + composeSmart + runAgent, from src/index.ts) into ONE ESM file
// at dist/index.js so the compiled (CommonJS) apps/api process can `await import()` it — plain tsc
// can't, because the source uses extensionless ESM imports Node won't resolve at runtime.
//
// - format esm: the package is ESM-only (import.meta.url in src/config.ts). dist/index.js sits ONE
//   level under the package root, exactly like src/, so PKG_DIR/REPO_ROOT/data/scripts still resolve.
// - deps external: langchain/langgraph/langfuse are ESM-only and stay in node_modules (not inlined);
//   the .mjs skill scripts under scripts/ are spawned by path, never imported, so they are untouched.
// - no dts: apps/api types the dynamic import via an ambient declare-module, so we skip declaration
//   emit (the type graph pulls in all of langchain and is slow/fragile to bundle).
export default defineConfig({
  entry: { index: 'src/index.ts' },
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  bundle: true,
  skipNodeModulesBundle: true,
  splitting: false,
  dts: false,
  clean: true,
  sourcemap: true,
});
