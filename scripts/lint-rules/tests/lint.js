// Test helper: lint a piece of code as if it were saved at a path in the project.
// It uses the real eslint.config.js, so the tests also check how the rules are set up.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const eslint = new ESLint({ cwd: root });

export async function findings(ruleId, filePath, code) {
  const [result] = await eslint.lintText(code, {
    filePath: path.join(root, filePath),
    warnIgnored: true,
  });
  // Without these checks an ignored or unreadable file would look "allowed".
  const broken = result.messages.find((m) => m.fatal || m.message.startsWith('File ignored'));
  if (broken) throw new Error(`${filePath}: ${broken.message}`);
  return result.messages.filter((m) => m.ruleId === ruleId).map((m) => m.messageId);
}
