/**
 * Hook entry that Guild adds to the Claude Code settings of a project. The `args` form starts Node
 * without a shell, so it behaves the same on Windows with or without Git Bash. It needs Claude Code
 * 2.1.139 or later.
 */
export const SESSION_START_HOOK = {
  type: 'command',
  command: 'node',
  args: ['${CLAUDE_PROJECT_DIR}/.guild/bootstrap.mjs', 'session-start'],
} as const;
