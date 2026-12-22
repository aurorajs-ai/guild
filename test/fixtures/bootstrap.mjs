const [event] = process.argv.slice(2);
process.stdout.write(
  JSON.stringify({
    systemMessage: `guild probe: ${event}`,
    hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: 'GUILD_PROBE=amber' },
  }),
);
