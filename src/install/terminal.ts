import { confirm, isCancel, select, text } from '@clack/prompts';
import type { Prompter } from './questions.js';

/** Asks the questions in the terminal. */
export const terminal: Prompter = {
  text: async (message, { initial, validate }) =>
    answered(
      await text({
        message,
        ...(initial && { initialValue: initial }),
        validate: (value) => validate(value ?? ''),
      }),
    ),
  confirm: async (message) => answered(await confirm({ message, initialValue: false })),
  select: async (message, options) =>
    answered(
      await select<string>({ message, options: options.map((value) => ({ value, label: value })) }),
    ),
};

function answered<T>(value: T): Exclude<T, symbol> {
  if (isCancel(value)) throw new Error('Cancelled. Nothing was written');
  return value as Exclude<T, symbol>;
}
