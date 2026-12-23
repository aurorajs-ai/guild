import { readFileSync } from 'node:fs';

/**
 * Reads a file that Guild will write again. Another encoding would lose characters without a message, so it
 * is an error. The byte order mark stays in the text.
 */
export function readText(path: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(path));
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw new Error(`${path} is not UTF-8 text. Convert it and run the command again`, { cause: error });
  }
}
