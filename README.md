# Claude Counter

Monitors your Claude AI session (5h window) and weekly usage directly in the VSCode status bar — the same data shown on [claude.ai](https://claude.ai).

Works regardless of whether you use Claude via browser, Claude Code, or the API — all usage is tracked centrally by your Anthropic account.

## Status Bar

```
Session: 42.1% [█████░░░░░░░] resets in 2h 30m    Weekly: 66% [████████░░░░] resets in 2d 11h
```

- Turns **orange** at ≥75% usage
- Turns **red** at ≥90% usage
- Auto-refreshes every 60 seconds (configurable)

## Setup

1. Open [claude.ai](https://claude.ai) in your browser
2. Press **F12** → **Application** → **Cookies** → `https://claude.ai`
3. Find and copy the value of the **`sessionKey`** cookie
4. In VSCode: `Ctrl+Shift+P` → **"Claude Counter: Configurar Session Token"** → paste the value

Your session key is stored securely in VSCode's built-in Secret Storage (never in plain text).

## Commands

| Command | Description |
|---|---|
| `Claude Counter: Configurar Session Token` | Set or update your session token |
| `Claude Counter: Atualizar Agora` | Force an immediate refresh |
| `Claude Counter: Mostrar Detalhes` | Show detailed usage in Output panel |
| `Claude Counter: Limpar Credenciais` | Remove stored credentials |

## Settings

| Setting | Default | Description |
|---|---|---|
| `claudeCounter.refreshIntervalSeconds` | `60` | Auto-refresh interval (30–300 seconds) |

## Notes

- The `sessionKey` cookie from claude.ai can expire. If the status bar shows a warning, re-run the setup command.
- This extension only contacts `claude.ai` — no third-party servers.

## Credits

Inspired by [claude-counter](https://github.com/she-llac/claude-counter) Chrome extension by she-llac.
