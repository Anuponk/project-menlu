// #752 — the Série de lumière is paused (product decision, 15/11/2026).
// Code and saved history are kept. To reactivate, set this to true AND enable
// the server flag (lumen_commands.feature_flags 'daily_light_streak'); see
// docs/PROGRESSION.md « Série de lumière en pause (#752) ».
export const DAILY_LIGHT_STREAK_ENABLED = false;

// #1109/#1115 — LUMEN V2 is the shipped interface for every account and guest; no
// network read, cache state or server flag can show V1 again. A return to V1 is an
// exact-SHA restoration of an earlier build (the UX_V2_RELEASED constant is gone).
// (The server flag ux_v2_public still gates the authenticated ranking RPCs.)
