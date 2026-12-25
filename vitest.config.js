import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Two files at a time: a browser takes a lot of memory.
    maxWorkers: 2,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    // Starting a run waits for Cloudflare's own human check, over the network.
    expect: { poll: { timeout: 10_000 } },
  },
});
