import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export async function containedFile(root, relative) {
  const base = await realpath(root);
  const file = await realpath(path.resolve(base, relative));
  if (file === base || !file.startsWith(base + path.sep)) throw new Error('File is outside the configured source root');
  return file;
}
export async function verifiedFile(root, reference) {
  const file = await containedFile(root, reference.file ?? reference.path);
  const bytes = await readFile(file);
  if (sha256(bytes) !== reference.sha256) throw new Error('Source checksum mismatch');
  return { file, bytes };
}
export function argumentsFrom(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith('--') || argv[i + 1] === undefined) throw new Error('Expected named argument and value');
    args[argv[i].slice(2)] = argv[i + 1];
  }
  return args;
}
