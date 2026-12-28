import { describe, expect, it } from 'vitest';

/**
 * R-CI-FLAKE-01. CI picks its test files with `--mode light` and `--mode heavy-<i>`. The UI's load-time warm-ups ask
 * `import.meta.env.MODE !== 'test'`, so the code under test must read `test` whichever group is running: when it read
 * `light`, `plateCoalesce.ts` warmed its pictures inside CI's tests and threw "window is not defined" after teardown.
 * Locally (`npm test`) this passes either way; CI's light shards are where it bites.
 */
describe('the test mode', () => {
  it('is `test` in every test group', () => {
    expect(import.meta.env.MODE).toBe('test');
  });
});
