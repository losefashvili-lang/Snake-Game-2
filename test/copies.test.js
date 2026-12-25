// The game exists twice: as it is here, and as the files that go to Shopify.
import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { buildFiles } from '../shopify-build/build.mjs';

test('Shopify’s copies are the game as it is now', async () => {
  for (const [name, text] of Object.entries(buildFiles())) {
    const file = new URL(`../shopify-build/${name}`, import.meta.url);
    expect(await readFile(file, 'utf8'), `run \`npm run build\`: ${name}`).toBe(text);
  }
});
