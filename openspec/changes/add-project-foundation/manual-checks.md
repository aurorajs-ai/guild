# Manual checks

## Task 5.3: `/guild-setup`

Done on 2026-12-22 on macOS, with Guild installed from its packed file in temporary projects. Each
interview was a real Claude Code 2.1.356 session with the Sonnet model, in print mode (`claude -p` and
`--resume`), with one message for each answer of the person.

| Scenario | Result |
|---|---|
| Existing project | It proposed the purpose from `README.md`, named the file, and recorded it after the confirmation. It asked one question at a time |
| Test command found | In `back` it showed the `test` script, named `back/package.json` as its source, and asked before it ran the command |
| Interrupted interview | After five answers, a new session kept them and continued with the sixth value, `architecture.needsApproval` |
| Empty project | It asked how the product is used and what the team knows, compared three options, and recorded the chosen technology and parts. The four commands were recorded as pending with their person |
| One repository, `/guild-setup back` | It asked only for the values of `back`, and ended with the result of `guild check` |
| Command that does not exist | It was not recorded, and the person was asked again |
| Failing tests | The command was recorded as verified and the failure was shown |

The first interview wrote the answers in English before the language of the project was known. The skill
now uses the language of the person until `project.language` is recorded; no later session repeated that
moment.

Not checked: an interactive terminal session, the permission prompt before `guild profile verify` (the
sessions allowed every `npx guild` command), another model, and the skill on Linux or Windows.

## npx without the packages of the project

Checked on macOS with npm 11.20.0, without a terminal and against a local registry that served a harmless
package called `guild`:

- `npx guild profile next` downloaded that package and ran it without asking.
- `npx --no guild profile next` read its description, refused to install it and ran nothing.

The skill was not run again in a real session after its commands received `--no`.
