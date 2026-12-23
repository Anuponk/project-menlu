# Agents · modèle et effort par classe de tâche (#1451)

`npm run -s agent:context -- <issue>` proposes the class from the ticket text (`scripts/agent-route.mjs`). The agent may raise it, never lower it below what the evidence shows.

| Class | Typical task | Claude | Codex | Load |
|---|---|---|---|---|
| **light** | wording, translation, style, docs | default model, low or medium effort | default model, `model_reasoning_effort=low` | AGENTS.md + context sheet |
| **standard** | bounded bug or evolution, one domain, no schema | default model, medium effort | default model, `model_reasoning_effort=medium` | + the domain file |
| **critical** | migration, cloud persistence, progression, purchases, auth, production | most capable model available, high effort | most capable model available, `model_reasoning_effort=high` | + every domain file touched and the contracts they cite |

## Settings that exist, and the fallback

- **Claude Code**: the model is chosen with `/model` or `--model`; extended thinking depth with the effort setting when the installed version offers it. Claude in a chat app has no per-task setting: use the model selected in the app.
- **Codex CLI**: `-m <model>` and `-c model_reasoning_effort=low|medium|high` (or the same keys in `~/.codex/config.toml`).
- **Unavailable setting**: keep the session's model and effort; apply the class only to reading scope and tests. Never skip a check because the model is smaller.

## Escalation (one step up, never down)

- Uncertain class, or a second similar failed attempt → next class (`escalate()` in `scripts/agent-route.mjs`).
- Any risk of player data loss, a migration, a purchase or a sync path → **critical**, whatever the size of the diff.
- The cost of a ticket is counted to the accepted result: failed attempts, resumes and escalations included (see `docs/AGENT_TOKENS_1394.md`).
