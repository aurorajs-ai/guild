import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { missingValues } from '../../src/profile/missing.js';
import { parseProfile } from '../../src/profile/parse.js';
import { PROFILE_VALUES } from '../../src/profile/schema.js';

const page = readFileSync(new URL('../../docs/profile.md', import.meta.url), 'utf8');

describe('docs/profile.md', () => {
  it('shows a valid profile where only the pending value is missing', () => {
    const example = /```yaml\r?\n([\s\S]*?)```/.exec(page)?.[1] ?? '';
    const profile = parseProfile(example);

    expect(missingValues(profile).map((value) => value.key)).toEqual(
      profile.pending?.map((entry) => entry.key),
    );
  });

  it('describes every value', () => {
    const missing = PROFILE_VALUES.filter(
      ({ key, scope }) => !page.includes(`\`${scope === 'repository' ? 'repos.<id>.' : ''}${key}\``),
    );

    expect(missing.map((value) => value.key)).toEqual([]);
  });
});
