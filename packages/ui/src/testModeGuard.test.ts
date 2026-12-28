import { describe, expect, it } from 'vitest';

/** R-CI-SPEED-01. CI picks its test groups with `--mode light` / `--mode heavy-<i>`. The UI's "not in a test" guards read
 *  `import.meta.env.MODE`, so it must say `test` whichever group runs (vitest.config.ts `env`). */
describe('the test mode', () => {
  it('is "test" in every CI group', () => { expect(import.meta.env.MODE).toBe('test'); });
});
