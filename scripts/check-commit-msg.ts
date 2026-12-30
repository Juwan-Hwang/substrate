// check-commit-msg.ts — enforce Conventional Commits without a Node toolchain.
// Used by lefthook's commit-msg hook: `bun run scripts/check-commit-msg.ts <file>`.
import { readFileSync } from 'node:fs';

const TYPES = [
  'build',
  'chore',
  'ci',
  'docs',
  'feat',
  'fix',
  'perf',
  'refactor',
  'revert',
  'style',
  'test',
] as const;

const file = process.argv[2];
if (!file) {
  console.error('usage: check-commit-msg.ts <commit-msg-file>');
  process.exit(2);
}

const header = (readFileSync(file, 'utf-8').split('\n')[0] ?? '').trim();
const pattern = new RegExp(`^(${TYPES.join('|')})(\\([a-z0-9-]+(,[a-z0-9-]+)*\\))?!?: \\S.{0,99}$`);
const exempt = /^(Merge |Revert "|fixup! |squash! )/;

if (!exempt.test(header) && !pattern.test(header)) {
  console.error(`✖ Commit header does not follow Conventional Commits:\n\n  ${header}\n`);
  console.error(`  Expected: <type>(<scope>)?: <summary>   (max 100 chars)`);
  console.error(`  Types:    ${TYPES.join(', ')}`);
  console.error(`  Example:  feat(auth): add passkey re-authentication\n`);
  process.exit(1);
}
