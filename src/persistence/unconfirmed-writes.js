// @ts-check
// #1593 · The profiles this session sent without ever learning the outcome (lost reply).
//
// A lost reply often hides a write the server applied: the local baseline is then stale and
// every later save is refused, for the whole session. When the stored profile is exactly one
// of these, nobody else wrote since: the local progress comes from it, and it is the right
// baseline. Any other stored profile stays a real conflict. Memory only, for one account;
// never a source of progress.
import { sameCloudProfile } from './cloud-profile.js';

const KEPT = 4;

export function createUnconfirmedWrites() {
  /** @type {unknown[]} */
  let sent = [];
  /** @type {string | null} */
  let owner = null;
  return {
    /** @param {string} userId @param {unknown} profile */
    add(userId, profile) {
      if (owner !== userId) sent = [];
      owner = userId;
      sent = [profile, ...sent].slice(0, KEPT);
    },
    /** @param {string} userId @param {any} stored */
    includes(userId, stored) {
      return owner === userId && !!stored && sent.some((profile) => sameCloudProfile(profile, stored));
    },
    clear() {
      sent = [];
      owner = null;
    },
  };
}
