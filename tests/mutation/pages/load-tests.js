/** Every browser test of tests/e2e/, collected (collector.js) instead of handed to Playwright. */
import { readdirSync } from 'node:fs';
import { collected, collectFile } from './collector.js';

const E2E = new URL('../../e2e/', import.meta.url);
for (const file of readdirSync(E2E).filter((name) => name.endsWith('.spec.js')).sort()) {
  await collectFile(file, () => import(new URL(file, E2E).href));
}

/** By id: the file, the describe blocks and the title. */
export const TESTS = new Map(collected.map((entry) => [entry.id, entry]));
