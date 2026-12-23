# Agents · interface, jeu et contenu

Chargé pour écran, texte, traduction, geste, règle de jeu, contenu ou catalogue.

## Preserve contracts

- Before changing behavior, read relevant sections of [preserved agent contracts](../AGENT_CONTRACTS.md) and the owning product document. These remain mandatory; relocation does not weaken them. Investigate code/document disagreements.
- Preserve player data, stable IDs, rewards and active attempts. Catalogue metadata owns counts/order/boundaries/completion; never hardcode gameplay totals. The UI owns one live board/progress object; injected callbacks must read current state.
- Consult [GAMEPLAY](../GAMEPLAY.md), [PROGRESSION](../PROGRESSION.md) and [UX](../UX_AND_VISUAL_DIRECTION.md) for affected rules. Preserve same-run badges, challenge isolation and teaching milestones. Changes to rules, assistance, eligibility, gestures, progression, navigation or terminology require the onboarding impact check in the preserved contracts.
- **Astronomical source of truth — mandatory for all new content:** Never invent or hand-draw star coordinates. Generated content must meet [GRID_CATALOG](../GRID_CATALOG.md) and [astronomical generation](../GENERIC_ASTRONOMY_RENDERER.md) contracts: valid, unique, explainable grids, licensed real astronomical references and compatible saves.

## Checks

- Text changes: `node scripts/i18n-audit.mjs` (FR/EN/ES). Board input changes require mobile tap/drag verification. `src/ui/game-screen.js` is grep-only: see its module plan in [feature-map](../architecture/feature-map.md#game-screenjs-module-plan-1449).
