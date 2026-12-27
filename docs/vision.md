# Aurora Guild: vision and decisions

Status: agreed in the exploration of 2026-12-22. Changes 1, 2 and 3 of the roadmap are
built; the rest is not.

## Goal

Aurora Guild is an installable development method for teams that build software with Claude Code.
It works with any technology. It brings triage, test-driven development, reviews, business rules,
a shared task board and a dispatcher. It does not bring an application architecture or a code
generator: each project declares its own.

Guild is a new design. It ports proven pieces of the Aurora Catalyst harness one by one, each with
its tests. A piece enters only if it makes sense without Catalyst, and its project-specific data
moves to the project profile.

## Terms

- **Profile**: `.guild/profile.yaml`, the file where a project declares what Guild must know.
- **Board**: the Backlog.md tasks of the project.
- **Dispatcher**: the process that gives queued tasks to an agent with no person present.
- **Coordination repository**: in a project with several repositories, the one that holds the
  board, the profile and the contracts.

## Decisions

| # | Decision | Reason |
|---|---|---|
| 1 | Guild ships as one npm package only | One version for the whole team, and the method is visible in the repository |
| 2 | Each file has one owner: Guild or the project | `guild update` replaces Guild files without a merge |
| 3 | Claude Code is the only supported agent | Hooks, skills and sub-agents need no abstraction layer |
| 4 | GitHub is the only host at first, behind one module | Another host can be added without touching the rest |
| 5 | A project has one board and one or more code repositories | One model covers a monorepo and several repositories |
| 6 | A task touches exactly one repository | One task keeps one branch, one pull request and one assignee |
| 7 | Backlog.md 2, OpenSpec and Superpowers are required | They cover the board, specifications and working discipline |
| 8 | Missing mandatory data blocks the start of a task that needs it | Without a test command, for example, TDD is not possible |
| 9 | Statuses: To Do, Queued, In Progress, Blocked, Done | An open pull request stays in In Progress |
| 10 | The dispatcher is automatic and uses frontier models only | No local-model lane to maintain |
| 11 | macOS, Linux and native Windows are supported; WSL is not required | Developers keep their current environment |
| 12 | Every change goes in its own worktree, and the flow stays as close to Catalyst as possible | Several agents can work at the same time, and that flow already works |

### Notes on the decisions

**Ownership (2).** Guild owns `.claude/skills/guild-*` and `.guild/method.md`. The project owns
`CLAUDE.md`, `.guild/profile.yaml` and its own skills. Hook logic stays in the package.

**Repositories (5, 6).** In a monorepo the list has one entry with path `.`. With several
repositories, the code repositories are cloned inside the coordination repository. Guild's
files are installed in every repository: measured with Claude Code 2.1.355, a session opened in a nested
repository reads the parent `CLAUDE.md` but not the parent skills or hooks. Work that crosses
repositories becomes a parent task with one subtask per repository.

**Dependencies (7).** Backlog.md and OpenSpec are npm dependencies with a pinned version.
Superpowers is a Claude Code plugin that each developer installs. A check at session start warns that
Guild will not work and prints the install command for whatever is missing. If Superpowers and Guild
disagree, Guild wins.

**Missing data (8).** The message names the missing value, who must answer and how to resolve it.
Exploration and planning stay available.

**Statuses (9).** Blocked means that a person must act; it always carries a reason. A task that waits
for another one stays in To Do. Only the assignee starts a task and works on it. Any session of the
team can prepare a task, answer its questions, assign it in the daily meeting, end one whose pull
request was merged, and move an abandoned In Progress task to Blocked.

**Dispatcher (10, 11).** The core is one Node program. Only the automatic start differs: `launchd`,
`systemd` and Windows Task Scheduler. Each machine runs only the tasks of its own developer. A person
always decides the merge.

**Worktrees (12).** Decided on 2026-12-27; until change 4 is built, the method asks only for a branch. The main checkout stays
in the main branch. How a worktree is prepared and which ports it uses depend on the technology, so they are in the
profile and `/guild-setup` studies them.

**Windows (11).** Hooks and commands are written in Node, not Bash. No feature requires symbolic
links. Tests run on the three systems.

## Defaults not explicitly confirmed

- An In Progress task with no activity for three working days moves to Blocked. Not built with the board: the daily
  meeting shows those tasks. The profile can change the period. Activity is a task edit, a commit on its branch or
  movement in its pull request.
- A task moves to Done when Guild detects, at session start or with `guild board sync`, that its pull
  request was merged.

## Roadmap

1. **Foundation**: `guild init`, `/guild-setup`, profile, `guild check`, `guild update`.
2. **Working method**: triage, TDD, reviews and a record in each pull request.
3. **Board**: statuses, several developers, functional questions settled before the work starts. One repository
   at first; several when a project needs it.
4. **Worktrees**: each change in its own folder, prepared and with its own ports, whatever the technology.
5. **Dispatcher**: queue, agent runs and automatic start on the three systems.
6. **Project knowledge**: business rules and processes.

Changes 1 to 4 are tried in a real project before change 5 is finished.

## Open questions

- License of any Superpowers text that is adapted. Catalyst has the same license as Guild, Apache 2.0.
