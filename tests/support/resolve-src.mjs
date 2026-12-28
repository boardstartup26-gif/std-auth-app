// tests/support/resolve-src.mjs
//
// Lets Node run the TypeScript in src/ directly: Node 24 strips the types, and
// this maps the "@/" alias and extensionless relative imports to .ts files.
// Preload it with --import. No packages needed.
//
// It also refuses to load the real Supabase client, so a test that forgets its
// mock fails instead of reaching the live project.

import { registerHooks } from "node:module";

const SRC = new URL("../../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@supabase/") || specifier.startsWith("@/lib/supabase/")) {
      throw new Error(`Tests must not load ${specifier}; pass a mock client instead`);
    }
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL(`${specifier.slice(2)}.ts`, SRC).href, context);
    }
    if (
      specifier.startsWith("./") &&
      !/\.[a-z]+$/.test(specifier) &&
      context.parentURL?.startsWith(SRC.href)
    ) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});
