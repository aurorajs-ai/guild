import { readFileSync } from 'node:fs';

const USAGE = `Usage: guild [options]

Options:
  --version  Print the Guild version
  --help     Print this help
`;

export interface Output {
  out(text: string): void;
  err(text: string): void;
}

function packageVersion(): string {
  const manifest = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
  return (JSON.parse(manifest) as { version: string }).version;
}

/** Runs the command and returns its exit code. */
export function run(args: readonly string[], output: Output): number {
  const [first] = args;

  if (first === undefined || first === '--help') {
    output.out(USAGE);
    return 0;
  }
  if (first === '--version') {
    output.out(`${packageVersion()}\n`);
    return 0;
  }

  output.err(`guild: unknown command "${first}"\n\n${USAGE}`);
  return 1;
}
