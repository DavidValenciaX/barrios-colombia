/**
 * Starts Vitest from the real path of the project. On Windows, a terminal opened in "c:\..."
 * (VS Code does this) instead of "C:\..." makes Vitest load itself twice and find no tests.
 */
import { realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = realpathSync.native(fileURLToPath(new URL('..', import.meta.url)));
process.chdir(root);
await import(pathToFileURL(`${root}/node_modules/vitest/vitest.mjs`).href);
