import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('keeps the method short, because every session loads it', () => {
  const method = readFileSync(new URL('../templates/guild/method.md', import.meta.url), 'utf8');

  expect(method.trimEnd().split('\n').length).toBeLessThanOrEqual(80);
});
