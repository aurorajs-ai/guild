# Aurora Guild

An installable, technology-agnostic development method for teams that build software with Claude Code.
Guild is in development and is not published to npm yet.

## Requirements

- Git, and Node 22.20 or later. The code of your project can use any technology.
- Claude Code 2.1.139 or later.
- Superpowers 7.0.2 or later, a Claude Code plugin that each developer installs:
  `claude plugin install superpowers@claude-plugins-official`.
- macOS, Linux or Windows. WSL is not required.

## Install

Until Guild is published, create its package from a clone of this repository:

```sh
npm ci
npm run build
npm pack
```

In the repository of your project, install that file and start the installation:

```sh
npm install --save-dev /path/to/aurorajs.dev-guild-0.0.0.tgz
npx --no guild init
```

Keep `--no` in every command. Without it, npx downloads an unrelated package called `guild` when the packages
of the project are not installed.

`guild init` asks for the name of the project, the team, its lead and the code repositories. Then it
lists the data that is still missing. Commit the files that it wrote.

In a project with one repository it also creates [the board](#board), in `backlog.config.yml`. If the project already
has a Backlog.md board, Guild does not change it.

### Several repositories

Run `guild init` in the coordination repository, the one that holds the profile, with the code
repositories cloned inside it. Guild installs its files in each clone. If you clone another one later,
run `guild init` again: it keeps the recorded answers. A code repository cannot have its own profile, and a
folder of a monorepo is not a code repository: a monorepo is one repository with the path `.`.

While Guild is not published, the code repositories declare a version that npm cannot find yet. Install
the file of the package in each of them too, before `guild init`.

### Without questions

Write the answers in a file with the format of [the profile](docs/profile.md):

```yaml
schema: 1
project: { name: shop, lead: ana }
team:
  - { id: ana, name: Ana, github: ana-dev }
repos:
  - { id: shop, path: ., owner: ana }
```

```sh
npx --no guild init --answers answers.yaml
```

If a structural answer is absent and there is no terminal, the command fails and writes nothing.

## Complete the profile

Open Claude Code in the repository that holds the profile and run:

```text
/guild-setup
```

It reads the project, proposes each missing value and records it when you confirm. It asks before it runs
a command of your project. You can stop at any point: the next run continues with the first missing
value. `/guild-setup back` asks only for the data of the repository `back`.

The skill records the answers with `npx --no guild profile`, which also works without Claude Code:

| Command | Use |
|---|---|
| `next [--repo <id>]` | Print the next missing value as JSON |
| `set <key> <answer>...` | Record an answer; one argument for each item of a list, or `--none` |
| `pending <key> <person>` | Record who must answer a value that nobody knows yet |
| `skip <key> <reason>` | Record that a repository has no such command |
| `verify <key> [<command>]` | Run a command in its repository and record it if it starts; not for the one that starts the application |

The terms are written as `"SKU=One product"`, the dates as `"2027-01-31=Launch"` and the ports as `"WEB_PORT=4200"`.

## Check

Each developer says once who they are, with their identifier in the team. Git ignores the answer:

```sh
npx --no guild identity ana
```

Then this command says whether each repository is ready, what is missing, who must answer it and the
command that solves it:

```sh
npx --no guild check
```

`--repo <id>` checks one repository and `--json` prints the result for another program. The exit code is
zero only when everything that was checked is ready. A repository that is not on this machine, or that does not
have the files of Guild, is not ready. A tool that could not be checked counts as not
ready; an absent identity does not.

When a Claude Code session starts, Guild shows a message if a tool or a mandatory value is missing. It
never stops the session. It also gives Claude, without showing them, the values of the profile that the method
uses: the language, the examples of each size, the changes that need approval, the security surface, and the
branch and commands of the repository. If they are longer than the 10,000 characters that Claude Code accepts,
Claude receives the path of the profile instead.

## Specifications

Guild fixes a version of [OpenSpec](https://github.com/Fission-AI/OpenSpec) and runs it in the current
repository, without a global installation:

```sh
npx --no guild openspec new change add-cart-total
npx --no guild openspec validate add-cart-total --strict
npx --no guild openspec archive add-cart-total --yes
```

Claude does it with the `guild-spec` skill: it writes the specification, asks you to approve it before it changes
code, and archives it in the same pull request.

The specifications stay in the repository where the command runs, also when it is cloned inside another one.
Guild turns off the usage statistics of OpenSpec; to send them, set `OPENSPEC_TELEMETRY=1`.

## Merge and cleanup

When Claude opens a pull request, it asks whether it should merge it. With a yes, it waits for the checks, corrects
what fails and merges only when all of them pass. It needs [GitHub CLI](https://cli.github.com). With a no, you merge.

To remove the branches and worktrees whose pull request was merged:

```sh
npx --no guild prune        # Only prints the list
npx --no guild prune --yes  # Removes them, also in GitHub, and updates the main branch
```

A branch stays when it has other commits, changes that are not in a commit, another repository in its worktree, no
merged pull request, or when it is in use. A branch that receives pull requests or was merged more than once, such as
`develop`, also stays. Files that Git ignores, such as `.env`, are removed with their worktree, and the list names them.

## Board

The board holds the tasks of the team, who has each one, and the questions that somebody must answer before the work
starts. It works in projects with one repository.

### With Claude

| You say | Claude does |
|---|---|
| "Write down for later: filter the orders" | Writes the task with its size, its criteria and its open questions. It starts nothing |
| "Let's do the daily meeting" | Gives the state, asks the open questions one at a time, writes each answer and assigns the tasks |
| "Which doubts do my tasks have?" | Lists the open questions of your tasks |
| "Let's work on T-12" | Puts the task in progress for you and works in the branch `task/t-12`. After the review, marks the criteria that the reviewer confirmed |

A medium or complex request that you want now also gets a task. A minor one does not. If you say that Marta must answer
a question, the task stays blocked until that answer arrives, or until you say that the task no longer waits for Marta.

An answer can be a rule for later work, such as how prices are shown. Claude then asks whether it is one, and with a yes
it records a decision that the next tasks follow.

The skills are `guild-task` and `guild-daily`.

### Open it

In the terminal or in the browser:

```sh
npx --no guild board
npx --no guild board --web
```

While it is open, it shows the changes of the team and shares each edit in a few seconds. If you and another person
change the same task at the same time, the board keeps the version that was shared first and says where yours is. In a
narrow terminal, the cards can hide who has the task: use a wide one, the search `@name` or `--web`.

### With commands

The tasks are [Backlog.md](https://github.com/MrLesk/Backlog.md) files in the main branch. To read or change them from
any branch:

```sh
npx --no guild board run task list --plain
npx --no guild board run task create "Filter orders" -d "Only the orders that are not paid"
npx --no guild board run task ask T-1 "Does a partly paid order count as not paid?"
npx --no guild board run task answer T-1 1 "Yes" --author Marta
npx --no guild board run task edit T-1 --assignee @ana
npx --no guild board run task edit T-1 --plan - < plan.md
```

Guild runs its fixed version of Backlog.md on the last version of `origin`, and commits and pushes the change to the
main branch in the same command. It works in `.guild/board/`, a folder that Git ignores, so your branch and your files
stay as they are. If the change cannot be shared, it is not made.

Do not use a global `backlog` program or its MCP server in the project: they write in the copy of your branch, and
nobody else sees it.

To start a task, and to end those whose pull request was merged:

```sh
npx --no guild board start T-1
npx --no guild board sync
```

`start` puts the task in progress for you, and its branch must be `task/t-1`. It refuses a finished task and one with
a question that nobody has answered. If the task is of another person, it asks for `--take`.

`sync` moves a task to Done when GitHub says that the pull request of its branch was merged to the main branch after the
last start. A pull request from a fork does not count. It also runs when a session starts, and then Claude receives the
folder of the current tasks and the ones that you have in progress.

### What it needs

`guild init` creates the board, and its settings must be in the main branch before the first task. An existing board
needs the statuses To Do, Queued, In Progress, Blocked and Done, with Done as the last one, and
`check_active_branches: false`, so that an old copy of a task in another branch does not replace the shared one.
`guild check` says what is missing.

Guild does not use a board with `onStatusChange`, in its settings or in a task: Backlog.md would run that text as a
program on the machine of each person.

The team must be able to push to the main branch without a pull request, and `guild check` says when GitHub reports it
as protected. The commits have `[skip ci]`, so GitHub Actions does not run for them, and they do not run the Git hooks
of the project.

## Update

Install the new version in the repository that holds the profile, and run:

```sh
npx --no guild update
```

It replaces the files of Guild in every cloned repository. Then install the packages of each code
repository and commit the changes.

## What Guild writes

| File | Owner |
|---|---|
| `.guild/manifest.json`, `.guild/method.md`, `.guild/bootstrap.mjs`, `.guild/status-line.mjs` | Guild |
| `.claude/skills/guild-*` | Guild |
| `.guild/profile.yaml`, `.guild/link.yaml` | Your project |
| `backlog.config.yml`, `backlog/` | Your project |
| `.guild/local.yaml` | Each developer; Git ignores it |
| `.guild/board/`, `.guild/open-board/` | Guild; Git ignores it |

In `package.json`, `.gitignore`, `CLAUDE.md` and `.claude/settings.json` Guild changes only its own
entries. If your project already has a status line, Guild keeps it. These files must be UTF-8: Guild stops
before it writes when one has another encoding.

## License

[Apache License 2.0](LICENSE)
