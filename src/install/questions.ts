import { parseProfile, type Profile } from '../profile/parse.js';
import { addPerson, addRepository, setValue } from '../profile/write.js';
import { pathInside } from './installation.js';

type Validate = (value: string) => string | undefined;

/** The questions of a terminal, behind an interface so that tests can answer them. */
export interface Prompter {
  text(question: string, options: { initial?: string; validate: Validate }): Promise<string>;
  confirm(question: string): Promise<boolean>;
  select(question: string, options: readonly string[]): Promise<string>;
}

/** Asks for the structural answers that the profile does not have, and returns its new text. */
export async function askStructure(
  start: string,
  prompter: Prompter,
  installed: boolean,
): Promise<string> {
  let text = start;
  const profile = (): Profile => parseProfile(text);

  if (!profile().project?.name) {
    text = setValue(text, 'project.name', await ask('Name of the project'));
  }
  if (!profile().team?.length) {
    do await askPerson();
    while (await prompter.confirm('Add another person?'));
  }
  if (!profile().project?.lead) {
    text = setValue(text, 'project.lead', await askWho('Who leads the project?'));
  }
  if (!profile().repos?.length) {
    const count = Number(
      await prompter.text('How many code repositories does the project have?', {
        initial: '1',
        validate: (value) => (/^[1-9]\d*$/.test(value) ? undefined : 'Write a number from 1'),
      }),
    );
    if (count === 1) await askRepository('.');
    else for (let index = 0; index < count; index += 1) await askRepository();
  } else if (installed) {
    while (await prompter.confirm('Add another repository?')) await askRepository();
  }
  return text;

  function ask(question: string, initial?: string): Promise<string> {
    return prompter.text(question, {
      ...(initial && { initial }),
      validate: (value) => (value.trim() ? undefined : 'Write an answer'),
    });
  }

  function askIdentifier(question: string, name: string, used: readonly string[]): Promise<string> {
    const initial = name
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return prompter.text(question, {
      ...(initial && { initial }),
      validate: (value) => {
        if (!/^[a-z0-9][a-z0-9-]*$/i.test(value)) return 'Use only letters, digits and hyphens';
        return used.includes(value) ? `"${value}" is already used` : undefined;
      },
    });
  }

  function askWho(question: string): Promise<string> {
    return prompter.select(question, (profile().team ?? []).map(({ id }) => id));
  }

  async function askPerson(): Promise<void> {
    const used = (profile().team ?? []).map(({ id }) => id);
    const name = await ask('Name of a person of the team');
    const id = await askIdentifier(`Short identifier of ${name}`, name, used);
    const github = await ask(`GitHub user of ${name}`);
    text = addPerson(text, { id, name, github });
  }

  async function askRepository(only?: string): Promise<void> {
    const used = (profile().repos ?? []).map(({ id }) => id);
    const name = only ? (profile().project?.name ?? '') : '';
    const id = await askIdentifier('Identifier of the repository', name, used);
    const path =
      only ??
      (await prompter.text(`Path of ${id} inside the project`, {
        initial: `./${id}`,
        validate: (value) =>
          value.trim() && pathInside(value) ? undefined : 'The path must be inside the project',
      }));
    const owner = await askWho(`Who is responsible for ${id}?`);
    text = addRepository(text, { id, path, owner });
  }
}
