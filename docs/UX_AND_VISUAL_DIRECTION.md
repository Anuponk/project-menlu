# UX and visual direction

## Analytics dashboards — #708

The unified administration is organised around two operator questions: where
players progress less easily, and which technical problems affect them. Overview
cards lead to quest evidence or player/session/incident detail. Journey filters
and review signals expose sample size and historical coverage; technical cards
separate hydration, queue age, individual observations and version/cause volumes.
Unknown data never looks like measured zero or a confirmed healthy state.

Primary analysis is visible first on an opaque, responsive desktop-first surface;
legacy counters/retention/catalogue/raw tables remain in closed disclosures.
Keyboard disclosure checks and existing support/preview actions remain. The
320/390 px layout stacks cards and contains horizontal table scrolling. No game
rule, learning step, badge eligibility, input gesture or player-facing gameplay
navigation changes; onboarding adaptation is not required.

## Localisation #754

The optional introduction, installed-app welcome and coach for the first two quests read from `src/ui/locales/{fr,en}/`. The learning engine supplies steps and allowed cells, and `src/ui/learning-copy.js` supplies their text. Chrome fixtures exercise the English onboarding through the public game entry point. The installed-app welcome keeps matching French text in the HTML shell so its actions retain labels if HTML and JavaScript load from different releases. Board controls, attempt prompts, cell labels and the rules dialog also read from the FR/EN board catalogues. The rules dialog retains its French labels in the HTML shell. Its teaching sequence, gestures and assistance penalties are identical in both languages.

To prepare an additional locale, use the French domain catalogue as a template, keep the same semantic keys and placeholder names, then register the canonical BCP 47 code, native name, availability, fallback and statically imported messages in `src/ui/i18n.js`. Use `t(key, params)` for complete messages and plural forms keyed by `Intl.PluralRules` categories with an `other` form. Use the translator’s number and date formatters for display. The French catalogue provides missing copy. Diagnostics report the key and locale. Player names and other user-provided values remain intact when inserted as parameters.

German, Italian and Brazilian Portuguese are published in the game (#1530, #1571) and loaded on demand: [LANGUAGES_1530](LANGUAGES_1530.md) holds the glossary, the loading, and what stays in English (mails, notifications, payment, legal and public pages, Google Play).

The service worker follows the static imports to cache the French and English catalogues. The French introduction keeps its existing timing, entry choices and accessibility. Guarded teaching steps begin in the game after the introduction.

The public discovery and rules pages, constellation guide and directory, legal
pages, credits and install manifests have FR, EN and ES editions. The manifests
share one application ID. The FR, EN and ES catalogues are available offline via
the existing static import cache.

The language selector in Mon espace changes the language without rebuilding the
board or restarting the attempt. The choice saved to the Lumen account takes
priority. With no explicit choice, Android 13+ uses the language selected for
Lumen, then the first supported system language. Earlier versions pass the
first supported system locale. Web and installed PWA use the ordered browser
languages and fall back to French. The Android launcher passes its display hint
in the URL fragment and preserves existing fragments. Detected languages only
affect the local display.

The Lumen signup and recovery function localises HTML, text and subjects. The
Stripe Checkout function localises seller copy and receipts. Runtime activation
follows the Edge deployment process. Play Console metadata is maintained
independently of the web release.

### Header and « Mon espace » (#959)

- **V2 header** (#1177) places Contact support immediately before Sound, Notifications and My space. The shortcut opens the existing feedback form directly and restores focus to its button on close.
- **My space** keeps session and sync status, sign-in and sync retry at the top. Account, Preferences, Help and support, Data and privacy, and About open exclusively and start folded on every visit. Share follows the sections. Administration and test tools retain their own access checks.
- **Help and support** contains the same contact form, existing report tracking and the rules. Guests read replies on the device used to send their report.
- **Preferences → Notifications** (#1349, signed-in accounts) is one row that opens a dedicated screen inside My space, with a title and a back button (Escape goes back one level). One switch, « Rappel du Défi du jour », is the account's choice. This phone's permission and registration are technical information below it, with one fitting action; no state invites an account whose reminder is already on. While the choice is loading or cannot be read there is no switch, only a message and « Réessayer ». The friends' notifications (#1035), when the account is served, follow in the same screen with one switch per category. States and wording: [DAILY_PUSH_1032](DAILY_PUSH_1032.md).
- **Explanations:** tips (`src/ui/toggletip.js`), never paragraphs next to actions.
  - A tip opens by tap, Enter or Space and is announced as a status.
  - Escape closes the tip first, then the menu; focus returns to the button that opened it.
- **Help:** the rules come first; gestures and timer sit in a folded section; learning replays stay available.

### Spanish (#945)

`src/ui/locales/es/` mirrors every French domain (1 387 keys, same keys,
placeholders and plural shapes; ordinals use the Spanish rule « 1.º »). Neutral
international Spanish with « tú », Spanish punctuation (¿ ¡), no regional slang.
The `es` registry entry stays `enabled: false` until the activation lot; while
disabled, Spanish devices keep the French fallback. Player nicknames, IDs and
protocol values (`SUPPRIMER` for account deletion) are never translated.

| FR | EN | ES |
|---|---|---|
| Gardien | Guardian | Guardián |
| territoire | territory | territorio |
| case écartée / cercle (#1241, plus « croix ») | excluded cell / circle | casilla descartada / círculo |
| Marquage auto | Auto-marking | Marcado automático |
| quête | quest | misión |
| aventure · constellation | adventure · constellation | aventura · constelación |
| Mon ciel | My Sky | Mi cielo |
| Indice · Vérifier · Contrôle guidé | Hint · Check · guided check | Pista · Comprobar · Control guiado |
| chrono · temps officiel · pénalité | timer · official time · penalty | cronómetro · tiempo oficial · penalización |
| tentative (qualifiante) | (qualifying) attempt | intento (clasificatorio) |
| Autonomie · Rapidité · Sans erreur · Maîtrise | Independence · Speed · Flawless · Mastery | Autonomía · Rapidez · Sin errores · Maestría |
| Éclats · Série de lumière | Shards · Light Streak | Fragmentos · Racha de luz |
| défi · Défi du jour | challenge · Daily Challenge | reto · Reto del día |
| classement · record | ranking · record | clasificación · récord |
| ami · cercle · pseudo | friend · circle · nickname | amigo · círculo · apodo |
| compte · boutique | account · shop | cuenta · tienda |

Choices to confirm in acceptance: « misión » for quête (rather than « búsqueda »);
« reto » rather than « desafío »; « apodo » rather than « seudónimo »; the masculine
generic for « creador » / « amigo » where French uses inclusive « ·e » (Spanish
neutral rewordings are used when natural); constellation names follow the usual
Spanish IAU names (Escorpio, Ofiuco, Vulpécula, Can Mayor…).

### Maintaining the translations

Add or edit the French and English entries in the same PR. Keep messages complete and preserve the named variables in each plural form. Format the data at render time. Player nicknames, quest IDs, scores and reward state keep their existing meaning and ownership.

Run `node scripts/i18n-audit.mjs --review <key>` after checking the pair in context. The record binds the review to both texts. Editing either catalogue invalidates the record for that key. Run `npm run i18n:check` before committing. The CI rejects missing keys, invalid plurals, inconsistent variables and visible copy newly detected outside a catalogue.

Run `node scripts/i18n-audit.mjs --list` for the current migration inventory. The inventory scans the game HTML shell and JavaScript in the UI, game, campaign, privacy and landing modules. Migrate confirmed player copy to a semantic key and run `node scripts/i18n-audit.mjs --prune` to remove cleared entries. CI compares the historical inventory with the target branch to prevent it from growing.

The scan follows common text destinations and can flag technical strings or miss text assembled at runtime. Exercise player journeys in both languages, including smaller screens. Static public pages, native resources, Play copy and server-generated e-mails and notifications need checks in their own release paths.

## Optional first welcome and story — #532

A fresh local campaign opens a celestial welcome with the existing LUMEN brand,
the approved tagline and two actions: **Commencer l’aventure** opens the actual
first board; **Découvrir l’histoire** plays the approved five scenes in 30 seconds.
**Passer** is available immediately and skips only the story. Quest 1 retains
SEE → UNDERSTAND → ACT and its existing independent tutorial opt-out.

The presentation uses the first catalogue quest's licensed astronomical reference,
without invented coordinates, reward effects or a second board. The final seven
seconds fade the celestial layer above the real board. One responsive DOM serves
mobile and desktop. The game is inert while the presentation owns focus.

`lumenIntroPresentedV1` is a local presentation marker, claimed and read back
before ordinary startup. Existing profiles, attempts, owners, remembered sessions,
recovery sources, tutorial visits and parameterized/deep-link contexts bypass the
automatic welcome. Denied/unverifiable storage also bypasses it. It never enters
the player profile or cloud commands. Storage removal/new devices can remove this
local preference; a known existing profile still bypasses automatic presentation.

**Revoir l’introduction** belongs in Aide. It pauses a running attempt through the
existing pause action, preserves its board/identity/rewards and returns to that
paused game, without forcing quest 1 or restarting the attempt. Escape and Passer
restore focus. A changed account/quest/attempt or pagehide cancels obsolete work.
Hidden tabs pause narrative time. Reduced motion suppresses animated effects;
an accessible, expandable transcript pauses playback and exposes the full text.
An animation failure releases the game immediately. An original, quiet Web Audio
score accompanies the story after an explicit story/replay action. It initially
reads the current sound preference at every opening; a visible music toggle changes only this
presentation's session choice, without writing a new preference or player field.
Music pauses with hidden tabs and the transcript, resumes at the current passage,
and stops on completion, skip, Escape, cancellation or pagehide. Audio refusal or
unavailability leaves the visual story usable. No remote audio asset is needed;
cold offline startup remains the existing PWA's scope.
The first service-worker acquisition does not reload that fresh document; an
actual replacement retains the existing upgrade reload and OAuth-return guards.
The return notification remains a passive, automatically dismissed status; it
must not intercept Help or board gestures now that first installation stays on
the original document. Its text, timing and player data remain unchanged.

Domain readiness (persistence lot 3): a current verified acquired replay may be
available during Wallet review. Account status distinguishes « Quêtes confirmées ·
historique à vérifier ». Assistance on that replay uses the official-time rules.
A pending replay shows performance awaiting
confirmation, never an extra star or earned badge. Initial hydration and other
domain holds retain their visible completion/disabled-replay explanation.
Onboarding impact: discovery, help milestones and badge rules are unchanged;
no new lesson or unlock is added. The changed status/pending copy is shared by
replay surfaces rather than duplicating rules in the teaching sequence.


## Quest convergence onboarding (#522, candidate)

Discovery covers the first six visible quests. Continuing beyond them requires
an account and verified cloud readiness; dismissing that offer opens Mon ciel.
It does not unlock quest 7. Completed quests and genuinely started campaign/
replay attempts retain their acquired access. READY or social play does not
prove campaign acquisition. The account copy states the discovery boundary.

For an acquired guest attempt beyond discovery, keep the resolved board and
paused attempt while requesting the account to confirm rewards. The message
states that the board is retained; it must never erase a win or silently credit
an unconfirmed authenticated reward.

Quest 2 success explicitly says **Découvrir Mon ciel**. The success backdrop
does not navigate. The first visit tours the real constellation list, quest
cards, performance area and constellation/stars in sequence before quest 3;
earlier manual browsing returns to the current quest without granting progress.
Quest launch and early tour close cannot bypass these steps. The tour mentions
future badges without introducing their conditions ahead of their milestones.

All four badges remain eligible from quest 1 (#529). The first victory explains
their conditions once, on its result screen (#1317), and the reversible guided-control choice remains at
quest 11. Controls and hint pricing use the active quest's visible ordinal,
including stable-only quests, rather than the dormant numeric frontier. Both
replay formats display the same cooldown warning and acquired badge labels.

The incident cockpit compares observed versions within its bounded optional
sample and filters episodes by version and last observed state. Counts are not
error rates and do not prove regressions. Mixed-version episodes retain context.
Each filter change revokes report review and its draft URL; a newly displayed
report must be reviewed again. No game, teaching or saved-player behavior changes.

The hidden Rapidité countdown retains its layout space. Showing/hiding it at
the qualification thresholds must not move a cell under an ongoing touch;
the clock, badge criteria and hidden accessibility state remain unchanged.

Guided correction (#548) filters only the handled gesture's release click.
There is no 700 ms cooldown across the board: a fresh tap works immediately.

**Board fluidity.** Placing a Guardian or a ring animates `transform` and `opacity` only
(glows are overlays that fade), never `filter` or `box-shadow`. Only the placed Guardian
bounces; those already on the board stay still. One move forces at most one layout per
pulse, and neither a move nor the clock tick reads the whole catalogue.
`board-feedback-tests.mjs` guards these points.

Touch shortcut (#531): a stationary 500 ms hold directly places/removes one
Guardian through the normal action rules, with a brief outline and optional
haptic feedback. Release never also short-clicks. Moving over 8 px cancels the
hold in favor of the existing drag; cancelled/multiple pointers and background
states cannot commit a pending hold. Short clicks and mouse/keyboard remain
unchanged. Constrained first-quest learning keeps its two-touch and drag lessons;
the help panel explains that the shortcut is available after that learning.
On short screens its card scrolls within the viewport, with a sticky close
header and the learning-replay action reachable at the bottom.

The diagnostic cockpit (#534 phase 2) groups the optional bounded timeline into
episodes, with filters for the last observed guided transition. Every view is
labelled partial; released input never means restored saves. Reports contain
fixed codes and cautious reproduction steps. An explicit review checkbox enables
a sanitised GitHub draft; the administrator validates publication on GitHub.
Existing issue search and local text export help investigation. No auto-ticket,
notification, live-resolution claim or player repair is introduced.

Optional diagnostics (#534) live in the existing account diagnostic panel.
Default off, explain purpose, pseudonymous account linkage, permitted technical
fields, seven-day detail period and withdrawal/erasure. A refusal never changes
gameplay or saves. Withdrawal stops locally immediately; say explicitly when
server deletion is pending offline. Existing minimal operational sync indicators
are separate. The same admin cockpit shows a bounded opt-in/incomplete sample,
using text rendering and no profile/email joins or repair action. No teaching,
assistance, eligibility or gameplay milestone changes.

## Account access (2026-10-18)

Offer **Continuer avec Google**, email plus password (create account / existing account), and **Continuer sans compte**. Remove code-email login. Former passwordless players use **Créer ou réinitialiser mon mot de passe** with the same email, preserving their existing account. Recovery opens a visible password editor. Distinguish an authenticated account still restoring its save from a guest; a restore failure offers **Réessayer la synchronisation**, never a destructive reset. During initial session restoration, show a connection check with the account action disabled; offer sign-in only after the SDK confirms a guest session. The early guest discovery and learning sequence remain unchanged.

The account menu also exposes **Crédits et sources** (#740) for every player, collapsed by default; see [ASTRONOMY_DATA_ATTRIBUTION](ASTRONOMY_DATA_ATTRIBUTION.md#attribution-visible-dans-lapp--740).

The account menu always exposes **Diagnostic de synchronisation**, independently
of administration permissions and victory dialogs. The existing bounded local
cloud diagnostic report is readable in a read-only field and can be copied;
when the clipboard is unavailable or denied, manual selection remains possible.
Opening/copying the report changes no save, retry state or server data and uploads
nothing. It includes no account identity, token or whole player profile. This
support action does not alter gameplay onboarding.

The same panel shows LUMEN's storage by category, with approximate sizes and no
account identities, keys or save contents. Browser quota is not presented as
free phone capacity; a quota refusal says LUMEN lacks storage space. An explicit
**Libérer l’espace des anciennes copies** action archives older backups after
verified read-back, keeps two recent copies per eligible family and preserves
the live profile and pending operations. **Exporter mes sauvegardes** includes
archives. Show success, partial failure or interruption without claiming sync
is repaired. The mobile panel scrolls so maintenance/export remain reachable.
These support actions change no gameplay or learning milestones.

## Visual identity

Mon ciel distinguishes a completed quest from a temporarily unavailable replay.
Completed cards retain their completion styling and accessible label, with the
specific authentication/synchronization reason when needed. The constellation
detail also shows that completed quests are preserved, so touch users do not
depend on a tooltip. Pending replay stays disabled until the existing guard
permits it; an unfinished quest still displays its actual progression lock.

Constellation detail uses the same verified drawing and canonical reward total
for historical, inserted and generated catalogue entries. On small phones the
SVG takes the remaining detail space after text and controls; it has no fixed
190px height that can push real or secondary stars outside the window.
Short screens compact gaps, badge-legend padding and quest tiles first. Source
geometry and uniform scaling remain intact. This layout correction adds no new
interaction or reward rule. The #504 tour wording below covers the new lights.
On short overview screens, drawing and name share the top card row, with full
rows for progress and badges. Wrapped aliases no longer reduce the drawing to
a thin strip; text remains complete and uses its existing font sizes.

Mon ciel reserves space for each constellation name, progress and badge
percentage. The drawing and name can share a row; short screens retain all
six cards and readable text. Finale layout reserves the measured banner height
and fits the square board against the complete game stack, including wrapped
action labels and CSS safe-area insets. Buttons keep their readable/touch sizes.

## Accepted sky reward presentation (#504, 2026-10-22)

The gold crowns from #512 were rejected by user feedback. They are removed from
overview, detail and victory reveal. If the reference has enough real stars for
all victories, only those stars illuminate progressively. If it has fewer,
illuminate its real stars first, then one small lavender four-point light per
remaining victory. Only the actual shortfall is added: five real stars and five
secondary lights for ten victories in Delphinus, no secondary lights in Orion
when its real points suffice. All counts derive from catalogue/reference data.

Secondary lights are scattered through free sky, smaller than source circles,
unlinked, and separate from source points/segments. They remain invisible before
being earned. Their layout is deterministic and identical across views; a replay
adds no light or arrival animation. The tour explains real stars first and then
"étoiles de lumière" for small constellations. Reduced motion disables arrival
animation. Rewards, badge eligibility and saved data remain unchanged.

Before choosing the preferred secondary-star option, compare it against dust
and a subtle nebula with `node scripts/preview-quest-secondary-stars.mjs`. The
self-contained [comparison](validation/issue504-comparison.html) supports both
Delphinus and Orion at every earned state. Separate stars are easy to count;
dust is more diffuse on small views and a nebula makes individual gains less clear.

LUMEN should feel like a celestial/energy-map puzzle rather than a reskinned Queens board:
- dark space/energy-map atmosphere;
- luminous Guardians/orbs;
- organic or light territory boundaries;
- constellation/celestial reward language;
- restrained animation that clarifies state/reward rather than distracting.

Avoid generic pastel territory styling as the default visual direction.

## Board ergonomics

Hint emphasis fills the cell interior in gold, clipped to the padding box below
symbols and territory borders. Preserve all border widths/colors and territory
backgrounds. Group proofs use a brighter target and name its coordinate. The
fill is static, including with reduced motion. Halfway feedback belongs to
actual placements, never a redraw, restore or victory render (#515/#516/#521).
The next real board mutation removes the hint's emphasis and card, without a
full board render or stale gold cells after the explained action is played.
Mobile play is primary. Marking many impossible cells one-by-one was identified as unnecessary friction, which led to drag-to-exclude. Pointer interaction must remain responsive and incremental.

Board rows/cells must not visually jump when exclusion markers appear. Exclusion appearance should remain consistent between manual and automatic marking.

## Learning UX

Phones (≤ 700 px, #687, 14 November 2026): the learning coach is laid out
**above the board, never over it**, for every learning step including the quest-1
intro. Its full text stays visible (no internal clipping). Since #690 the coach
reserves **one height for the whole lesson** (its longest step at the current
screen size), so the board keeps the **same size on every « Suivant »** and guided
step. The board only gives back what that reserve pushes past the bottom of the
screen: free space below the actions is used first (390×844 keeps a full-size
board), down to a playable minimum of 180 px. The fit is measured in content
coordinates (a header scrolled out of view counts) and is re-run when controls
around the board change size, never on a step change. On short phones
(height ≤ 700 px) the attempt controls (Pause/Abandonner) and the progress line
are hidden during the guided lesson so the reserve fits (360×640: stable 219 px
board); « Passer le tutoriel » stays in the coach. On very small screens (320×568) the action row may
then extend below the fold; those actions are disabled during guided learning and
the coach's own « Suivant » stays visible. Since #749, tablets and desktop use the same
placement above the board, because they use the phone layout; the wide-screen placement described below is no longer reachable. Account screens (#688) always win: the coach stays below them,
is hidden while one is open, and resumes at the same step when it closes.

On short screens, the compact coach for learning quests 1–2 reserves the
interactive header before measuring available space above the board. Its
height may shrink and scroll internally; it must not intercept the help button,
its focus ring, puzzle cells or normal actions. Teaching steps and eligibility
remain unchanged. The placement regression reproduces the 360x640 geometry;
the UX browser suite retains real help open/close/focus checks.
The compact coach is anchored to the board wrapper, so restoring an off-screen
help control into view moves both in the same coordinate space immediately.
It must not remain fixed over the header until a later animation frame.
The onboarding has a protected **SEE -> UNDERSTAND -> ACT** order. “Learn by playing” does not mean “act immediately”: before the first board interaction, quest 1 gives the player a short visual model of what the board is and what success means.

**SEE:** show the real quest-1 board without accepting board input. Temporarily number the five colored territories 1–5 so a new player can perceive that color/shape defines distinct territories. These numbers are teaching scaffolding only and must disappear from ordinary play.

**UNDERSTAND:** still before the first move, explain on the real board that the goal is to place Guardians and that there is exactly one Guardian per territory, one per row, one per column, and that Guardians cannot touch even diagonally.

**ACT:** only after those concepts have been presented, teach the real cell cycle: first tap/click = exclusion mark, second tap/click = Guardian. Then continue with the interactive deductions and drag lesson.

This ordering is a regression guard. A tutorial redesign may shorten copy or improve presentation, but must not require a deduction or board action before SEE and UNDERSTAND are complete.

The player should learn by playing rather than reading a large rule dump. Early quests progressively demonstrate consequences of Guardians. Guidance should explain *why* a move conflicts.

The intended progression:
1. early scripted Guardian placement;
2. visual consequences/exclusions;
3. guided reasoning;
4. optional assistance;
5. autonomous play.

Quest 1 uses the same board, cell marks, controls and input handlers as ordinary play. A compact contextual bubble stays outside the board and normal action buttons. Spotlight the central singleton for the first Guardian, then whole territories for subsequent deductions. Dim unrelated cells gently; ignore unrelated taps. Keep guidance through the fifth Guardian with increasingly shorter prompts, as requested for issue #57.

The player marks exclusions manually. Row, column and corner neighbors are taught separately, in that order, for every Guardian (#1241; territory leftovers are a further separate step); introduce the real touch/mouse drag only after the second Guardian. There are no tutorial Next/Previous buttons or automated marking animations. Quest 2 guides a first singleton placement, then requires practicing the real mouse/touch drag across its first row before free play with dismissible advice at the first actual need and a short Mon ciel tour. The shared responsive board sizing on short mobile screens reserves room for advice while retaining visible controls and avoiding scroll. Reduced-motion preferences suppress coach transitions.

## In-game confirmations — #921
Player decisions never use the browser's native `alert`/`confirm`/`prompt` (on
Android they read « lumen.nopuna.fr indique », often in the wrong language). They
use the shared Lumen dialog (`src/ui/lumen-dialog.js`): a title asking the
question, one sentence stating the consequence, a safe action that has focus
(« Continuer à jouer », « Garder dans mes amis ») and an explicit action named
after what happens (« Recommencer », « Retirer »). Escape, the backdrop and the
system Back gesture cancel; Tab stays in the dialog; focus returns to the button
that opened it. Copy speaks with « tu », never blames, and never hides a
consequence (the grid reset still states that time, hints and mistakes count).

Inventory (2026-11-21): grid reset, friend removal, QA progress reset (internal)
and Abandonner (#908, same component, unchanged copy). No `alert`, `prompt` or
`beforeunload` prompt exists. Information and real errors keep their inline
status lines; Google Play « aucun droit pour cet achat » is a separate issue.
## Contextual hints — #1084 (V2)
Two hints at most, one at a time, never over the grid, a victory or a dialog, shown once
per account (intro flags `badgesHintSeen`, `dailyHintSeen`, monotonic, no reward):
1. **Badges**: in a constellation detail once a quest is solved, under « Badges ⓘ »;
   closed by ✕ or by opening the badge rules.
2. **Daily challenge**: on Mon ciel or the Jouer home while today's challenge is still to
   play (the Défis dot), above the Défis tab; closed by ✕ or by touching Défis.
A tip is non-modal: taps go through it to what it covers, only ✕ is interactive. The
tutorial is unchanged.

## Reward hierarchy — #1086 (V2)
From strongest to most discreet: a mastered constellation is the only full-screen gold
moment (#627); a new record is the only gold element of the result block, static (no
animation of its own); a badge earned in this run pulses once (#682), already-held badges
stay calm; a star lights in the constellation drawing and reads as progress (cyan, never
gold); Mon ciel progress is cyan and its percentage turns gold only for a mastered
constellation. One strong animation per screen, no blocking wait, and reduced motion
replaces pulses with an instant state change.

## Badges readable without colour — #1123
The app declares its dark theme (`<meta name="color-scheme" content="dark">` before the
stylesheets and `color-scheme: dark` on `:root`; `theme-color` unchanged) so browsers
such as Samsung Internet with dark sites do not lighten it. This does not stop every
forced recolouring, so in the V2 constellation detail the badge state never relies on
colour: earned = filled medallion with a solid edge, missing = hollow medallion with a
dotted edge, the pictogram readable in both, 22 px, four on one line from 320 px, same
order and accessible labels. No user-agent detection, accessibility settings untouched.

## Menus pause the quest — #925
Opening a top menu (Social, Account, Help, Report, Share, their sub-panels including
« Mes cercles ») or an
in-game confirmation during a quest uses the Pause button's own mechanism: the
grid disappears behind the opaque attempt mask and is inert, the official clock
stops. Closing the last menu brings the grid back and restarts the clock once.
A grid the player had paused stays paused; after leaving the app it waits for an
explicit resume. One-shot challenges and the Défi du jour already allow the pause
button, so no exception applies. Mon ciel is a navigation, not a menu: unchanged.
In the shipped V2 (#1115), the bottom-bar tabs (Mon ciel, Défis, Social) are
navigations: leaving Jouer pauses the quest and it waits for Reprendre. Mon espace,
the ••• menu (Règles), Signaler and « Partager Lumen » stay menus with the single
resume above; the Mon espace share falls back to a dialog anchored to Mon espace.

## Private circles — #929 (EPIC #928 V1)
« Mes cercles » sits in the social hub after « Mes amis » (no new header icon);
pending invitations join the hub's badge. One modal: my circles and received
invitations, then a circle's members, its private ranking (quest selector, podium
of 3, my place, members without a time) and, for its owner, invitations (friends
only), private links (7 days, revocable, shown once — with a manual copy when the
device can neither share nor copy), renaming and deletion. Leaving, deleting and
removing a member are confirmed with the Lumen dialog (#921) and state that
official times never change. A `?circle=` link shows who invites, the circle name
and size, and what members will see before joining; the token leaves the address
once used or declined. Guests see why an account is needed. Empty states explain
what to do next; offline errors offer a retry. Only nicknames are shown, never an
e-mail. Minors: no free-text messaging, no public circle, invitations only from
accepted friends or a private link, leave at any time, owner can remove a member.
Opening circles during a quest pauses it (#925).

## Error UX
No lives system. When guidance is active, illegal/conflicting Guardian reasoning should identify the relevant rule and source cells. A correction should be persistent enough to be understood rather than disappearing on an accidental outside tap.

## Navigation
The campaign should answer “what do I play now?” without requiring the player to interpret multiple competing counters. The current unsolved quest is the path forward. Solved content can be replayed intentionally.

### Mon ciel: Ciel → Aventure → Constellation (#96)

Use **Aventure** in player-facing text; `pack` remains the content-model term. Mon ciel has a compact Ciel selector, a horizontal Adventure rail and exactly one detailed Adventure. The selected Adventure shows its name, completed/total constellations and state. Other Adventures stay compact, including locked ones; their notice explains that the unlock method will be announced later. No store, currency price or new unlock mechanism is introduced here.

Show at most six constellation cards per page: 2×3 at every width since #749, using the same DOM/component and pagination. Cards show silhouette, name, earned/total stars, progression lock/completion and an optional mastery indicator for all mastery-eligible quests in that constellation. Previous/Next and horizontal touch swipe change the page without changing progression. The final partial page contains only actual cards. The main modal height remains bounded even with dozens of Adventures and hundreds of constellations; use horizontal navigation rather than vertical stacking.

Every constellation, including canonical-only entries such as Dauphin, uses the same quest grid, four-slot badge cards, current-quest treatment, lock icons, shared badge legend and star card. Resolve cards from the selected stable constellation ID, never a dormant numeric index. Canonical star cards use the licensed atlas and completed canonical quest count. The two rows of cards stay compact on desktop so the legend, star card and challenges action remain inside the sheet. Hidden panels stay visually hidden after refresh.

Selecting an unlocked constellation opens its detail in the same sheet: quests, performance badges and stars, with a **Toutes les constellations** back button. Touching a completed quest opens its **bilan** (#695): the read-only review described under the victory screen. Its « ↻ Rejouer » keeps the previous replay behavior, including the badge cooldown dialog. Mes défis stays reachable from the main sheet. Keyboard navigation is contained in the modal, Escape closes the appropriate notice/sheet, and notices restore focus. Long current-quest labels truncate on mobile so Mon ciel remains reachable.

Fiches des constellations (#853). An independent information button on each
overview card and beside the constellation name in its detail opens the same
modal. Closing with the explicit button or Escape returns keyboard focus to the
trigger. The selector inside the modal gives offline access to all educational
entries, including those in locked Adventures. Reading a fiche does not open a
constellation or grant access to its quests. (#1115 lot 7: the dead introductory
sky tour that used to hide these controls is gone.)

Browsing and progression are separate: opening Mon ciel from a board or its victory returns to that played quest's Adventure, constellation and page. Its stable constellation identity takes priority over a dormant legacy index or an earlier browsing choice. Explicit teaching destinations remain supported. Consulting a previous Adventure does not change the board, current attempt, unlocked quest or rewards. A refreshed access model must invalidate an inaccessible viewed Adventure and return to an accessible view. Browsing preference is intentionally not persisted across reloads.

The first guided visit after quest 2 now teaches five real zones in order: Ciels/Aventures, constellations, quests, performances, constellation drawing. Each step reveals the corresponding overview/detail pane. The first tour cannot be skipped by closing the sheet or touching the backdrop; only its final step offers **Jouer la quête 3**.

Finishing an Adventure shows a brief summary of its constellations, stars and earned performance badges. **Découvrir l’Aventure suivante** opens the next available Adventure for consultation, or its lock notice when unavailable; it never grants access or advances an unsolved quest. The actual final campaign quest retains its full-sky celebration.

## Success/reward UX
Victory should feel meaningful: quest accomplishment, stars and constellation reveal/milestones. The sky/constellation is the long-term progress visualization, not a collection of legacy rank names.

## PWA/share friction
Do not ask for installation before the player has experienced value. Outside Android, the threshold (`maybeOfferInstall`) is after 12 solved quests, outside onboarding, account invitations and other dialogs, at most once a week after « Plus tard ». Exception (#748): a visitor who chose « Installer sur mon téléphone » or scanned the QR code on `decouvrir.html` arrives with `?install=1`. The request is removed from the URL before the first-visit welcome reads it. The sheet is offered once after that welcome and after any open account invitation or sign-in screen closes. On iPhone and iPad it gives the Safari steps. On other non-Android browsers it uses the native prompt or the browser menu instructions. It stays tappable during the scripted tutorial. Do not re-prompt standalone installs. The account menu offers « Inviter des amis » to guests and signed-in players. « Partager ma réussite » is available on the confirmed victory screen alongside the separate challenge action. Both share the public discovery page, with a copy and manual selection fallback. They are optional and do not introduce a learning milestone. See the [sharing audit and release checks](marketing/PARTAGE_LUMEN.md).

### Installation Android et vérification de la progression (#877)

Les pages de présentation proposent « Installer depuis Google Play » sur Android et gardent « Jouer sur le web » accessible aux invités, y compris si Play est inaccessible. L’action Play est un lien vers la [fiche publique Lumen](https://play.google.com/store/apps/details?id=com.nopuna.lumen). Sur iPhone et iPad, ouvrir Lumen dans Safari, toucher Partager, puis « Sur l’écran d’accueil » et « Ajouter ».

Depuis une PWA Android déjà installée, « Jouer sur le web » reste l’action principale sur la page de présentation. Le badge Google Play reste visible en dessous pour qui souhaite ouvrir la fiche. Dans l’application distribuée par Play, la page masque le badge d’installation.

Si tu joues déjà depuis une icône Lumen ajoutée à l’écran d’accueil sur Android, ouvre d’abord cette version avec une connexion Internet. Dans « Mon espace », vérifie que tu es connecté au compte Lumen que tu souhaites retrouver. Si tu joues en invité, garde cette version et sa progression locale. Pour retrouver ton ciel dans l’application Play, utilise le parcours de compte depuis cette version et attends la fin de la synchronisation.

Si une sauvegarde est signalée en attente ou à vérifier, garde l’ancienne version ouverte ou reviens-y en ligne. Tu peux conserver une copie privée via « Exporter ma sauvegarde » si cette action est proposée. Avant de changer d’app, ouvre Lumen dans un autre navigateur avec le même compte, sans créer un second compte, et vérifie que tes dernières quêtes, tes badges et tes records sont visibles. Une fois dans l’application Play, reconnecte-toi au même compte et compare à nouveau. Si des éléments manquent, reprends depuis la PWA d’origine. Conserve son icône et ses données locales.

Sur Android, les liens directs et QR en `?install=1` ouvrent le panneau existant avec le lien Play et « Jouer sur le web ». L’offre automatique de PWA après 12 quêtes est désactivée sur Android. L’invitation ciblée #1194 renvoie à la fiche publique. Une invitation de compte ou un écran de connexion est prioritaire sur les offres d’installation. Les manifestes conservent leur identité, leur URL de démarrage et le mode autonome. L’effet de `prefer_related_applications` sur les invites Chrome et sur les installations existantes reste à vérifier sur appareil avant de l’envisager.

### Sauvegarde en attente : jamais sur l'écran de jeu (1er janvier 2027)

Décision du propriétaire : une victoire gardée sur l'appareil n'affiche aucun message technique pendant le jeu.
« Mon espace » porte le message, « Réessayer la synchronisation », l'export et le signalement ; son bouton montre un
point. Seule une victoire **non protégée** sur l'appareil reste signalée à l'écran (`renderSyncStatus`).

## Installed iPhone app status bar (#1331)
The installed app declares `apple-mobile-web-app-status-bar-style` = `black`, an opaque bar: the page starts below the status bar. With `black-translucent` the page ran under the bar, WebKit saw no obscured top inset and dropped the fixed header's colour extension (`_updateFixedColorExtensionViews`), so iOS 26 painted its scroll-edge blur over the header's title and icons. No CSS can lift that blur while the bar is translucent. `env(safe-area-inset-top)` is 0 in the installed app now, and the header keeps its 6 px minimum. Safari tabs and Android ignore this tag. `mobile-responsive-contract-tests.mjs` pins it.

## Performance perception
Touch interaction should feel immediate. Full board rerenders during drag are specifically prohibited because they create unnecessary mobile work and visual instability. Performance tests around cell and board painting protect this.

## UX cleanup #16/#17/#19

Missing direct exclusions use “Marquage manquant” and “écarter”, replacing the obsolete water-themed message. Remaining hint instructions also use “écarter” instead of “éteindre”. Hint pedagogy follows a simplest-valid-explanation rule: a forced single in a territory is preferred first, then row/column singles, before locked/group deductions. Generated French must stay natural and grammatically correct. After victory, “Quête suivante” is the highlighted primary action; sharing remains secondary. The success card scrolls within the viewport on compact screens so the action stays reachable.

Detailed rules are available through “? Revoir les règles” instead of a permanent paragraph below the board. The modal supports its close button, Escape and a backdrop click, then restores focus to the help button. Consultation preserves board/progress and the scripted teaching step; clicks in the modal must never advance onboarding.


## One responsive game UI

Lumen uses one game DOM, one game state and one set of gameplay handlers across phones, tablets and desktop. **Since #749 there is also one layout:** computers and tablets show the phone layout in a centered column of at most 520 px. The board grows up to the column width but leaves room for the header and actions on short screens; « Mon ciel » stays in the same column, except its V2 overview (#1165, product decision): from about 750 px of window width the overview is one page-wide scroller whose banner, filter and cards share a centred column as wide as the bottom bar (three cards a row), wider on large screens (four cards from about 1 750 px); the constellation detail, the board and the phone layout are unchanged. There is no left journey workspace, no right message workspace, and no 3×2 constellation page. CSS keeps a single wide-screen block (`@media (min-width:701px)`, the #749 column). Phone width conditions apply at every width, except the rules for landscape phones. Do not reintroduce desktop-only layout rules without a product decision.

JavaScript must not re-parent gameplay or progression components based on viewport width. A breakpoint may change presentation, but not which implementation is active. Interaction differences must be capability-driven: for example, drag-to-exclude is implemented with Pointer Events and ignores mouse pointers rather than assuming that a narrow viewport is touch-capable.

Do not introduce parallel `MobileX` / `DesktopX` gameplay components. If a compact presentation is needed, adapt the canonical component with CSS and preserve the same state, semantics and handlers.

## Social challenge UX

**Espace social (#898, Lot 4).** (V1 history: since #1115 lot 7 the V2 Social tab
opens this panel directly and `#openSocial` is gone.) One 👥 icon at the top right of the game header
(`#openSocial`, accessible name « Espace social », `aria-expanded`) opens a single
panel with, in order: Défi du jour (only when #882 reports it available), Mes
défis, Classements, Mes amis, Notifications, Inviter des amis. The panel only
routes to existing screens; it never opens by itself and nothing animates. One
global badge adds the two validated #35 counters (pending friend requests and
received friend challenges; unread link-challenge results), which now sit inside
the panel rows, so nothing is counted twice. « Classements » keeps the quest
rankings (#638, opened from a completed quest in Mon ciel) apart from the Défi du
jour rankings (général / mes amis). The Défi du jour keeps its direct entry in
« Mes quêtes ». Guests keep link challenges and the invitation and read why
friends and notifications need an account. Copy lives in the `social.*` domain
(`src/ui/locales/{fr,en}/social.js`, reviewed by `i18n-audit.mjs`). Captures:
`docs/validation/social-hub-*.png`.

**Notifications (#898 PR B).** In-app only, no push, no toast, never during a
grid: the « Notifications » row lists, newest first, a friend request received,
a friend challenge received, a result available on one of my challenges and a
friend request accepted. Each row opens its screen directly (Mes amis, the
challenge link, or Mes défis focused on that challenge). Rows carry « Nouveau »
until viewed (kept highlighted during that viewing) and « À traiter » while an
action is pending. The global badge stays the #35 counters plus only the
acceptances not seen yet, so nothing is counted twice. Offline, the last known
list stays visible with a short notice; reconnection refreshes it.

**Readable duels (#896).** Every finished duel shows, right in the list, « Défi
contre {pseudo} », « Mon temps » and the opponent's time, then one verdict: « Tu
as gagné ! », « {pseudo} a gagné » or « Égalité », with the gap (« 14 secondes
d’avance / de retard ») or the autonomy reason. The verdict is the existing
#18/#35 rule (autonomy first, then time) and is computed **only when both
performances are terminal**; otherwise the row states « En attente de… », « …
relève le défi », « À toi de jouer », « … a abandonné » or « Comparaison
indisponible », never a winner. « Voir le duel » opens one card (verdict and both
times first, two balanced players, a small crown on the winner, no animation)
with « Fermer » and, for my own challenge, « Copier le lien ». Participation
actions read « Relever le défi » / « Reprendre »; « Voir tous mes défis »
replaces « Mes défis par lien ». Notes stay honest: qualifying-replay reference
(#889), an opponent who already knew the grid, original grid version (#887).
Copy: `duel.*` (FR/EN). Captures: `docs/validation/duel-*.png` (before:
`duel-before-*`).

**« Mes défis » in sections (#1570, owner-validated 30/12/2026; successor of the #896 compact list).** The list is for finding the latest duel; the detail card (unchanged) is for reading.
- Sections in this order: « À jouer », « Résultats » (newest result first, sent and received together, 10 then « Afficher plus »), « En attente », « Archivés (n) » folded.
- One compact card per duel: the opponent's nickname first, « ↗ Envoyé » / « ↙ Reçu », quest and date (hour up to six days), then « Gagné », « Perdu » or « Égalité » with both times side by side. For an unfinished duel, the honest #896 state and only my own time, never a `0:00`.
- A finished card is one button that opens the detail card; nothing in the list starts an attempt except « Relever le défi » / « Reprendre » under « À jouer ».
- State by label and icon; the colour (left edge) only underlines it. No reference line, participant count or technical wording.
- « Partager ▾ » (copy, send to a friend) stays folded on waiting and archived invitations; « Archiver » and « Tout archiver » only on invitations nobody has played; « Remettre dans la liste » under « Archivés ». Rules: `docs/PLAYER_DUELS_1547.md`, section « Mes défis » (#1570).
- Implemented in `renderChallengeHistory` (`src/campaign/duel-view.js`, `.history-*` styles) over `buildChallengeHistory` (`src/campaign/challenge-history.js`). `renderDuelRow` (« Amis et défis ») and `renderDuelCard` are untouched.

« Amis et défis » (#35, row « Mes amis » of the panel) stays an optional screen,
never on the game screen and never inside a grid. Guests see why friends need an account and
keep playing link challenges. Friends are found by full or partial nickname
(#972: « Rechercher » or Enter, 3 letters/digits minimum, case and accents
ignored, 8 compact rows with Ajouter / Accepter / Demande envoyée / Ami, « Voir
plus » up to 24 results; one request per submitted search, never while typing); « Envoyer à un
ami » appears in the challenge share dialog and on each « Mes défis » row. Statuses
read « En attente / Commencé / Terminé / Abandonné ». The four intents stay
distinct: Partager (show an achievement), Défier (play this grid), Inviter
(discover Lumen), Ajouter un ami (persistent relation).

The « Défi du jour » (#882) has its own recognisable skin — deep night-sky
blue/violet background with static stars, a gold « Défi du jour · date ·
1 tentative officielle » banner above the grid and a gold frame around it — while
the grid itself (cells, Guardians, territories, marks, hints, errors) keeps the
campaign look and meaning. No permanent animation, no badge promise in this mode,
« Continuer » stays the primary action of its result. Details and captures:
[DAILY_CHALLENGE.md](DAILY_CHALLENGE.md).

Keep the challenge loop celestial and performance-led, not leaderboard-heavy. Before play, show who sent the challenge and the one-attempt rule, but hide the sender's time/badges. After play, reveal both performances side by side and describe differences factually.

A remarkable Mastery on a qualifying run deserves stronger visual emphasis around “Défier”, while “Quête suivante” remains the primary campaign continuation. Since #889 a qualifying replay may challenge; its wording never claims a first try (« Maîtrise en rejeu qualifiant ») and the reference shows « Rejeu qualifiant ».

The current social RPC protocol supports historical numeric quest identities.
For a first victory on a canonical-only quest, show the challenge action disabled
with “Les défis sont disponibles uniquement sur les quêtes historiques.” This
existing limit is explicit, not a Mastery requirement. Do not substitute the new
visible ordinal for a historical grid identity. A replay inside the qualification
cooldown hides the action and explains it (« Défier demande une tentative
qualifiante… Réessaie dans N min »); a qualifying replay, including an old save
without performance metadata, may challenge (#889). On a constellation/Adventure scene at
heights up to 700 px, « Partager ma réussite » shares the 38 px height of the other
celestial actions and the card spacing tightens, so « Défier » + « Partager » still
fit without scrolling at 360×640 (#705).
Repeated activation while creating a link sends one request; reopening that
victory's sharing flow reuses its link and never awards campaign rewards again.
Sharing leaves the victory behind the dialog, including at an Adventure boundary;
the pending completion remains available through the normal Next action.

The Adventure rail scrolls independently of the page and the constellation swipe
area. Selecting a partly visible chip reveals its entire label and retains keyboard
focus across rendering. Arrow keys, Home and End move focus (including RTL);
Enter/Space retain native button activation. Long future labels wrap inside the
rail rather than requiring smaller fonts. Opening Mon ciel keeps its existing
destination based on the active quest.

“Mes défis” belongs to the Espace social panel (#898). New results use a small unread indicator. Push permission must be requested contextually (“Préviens-moi quand quelqu'un relève mes défis”), never as an unexplained first-launch permission prompt.


### Fluid onboarding (#569 / #576, product decision 25 October 2026)
Quest 1 retains SEE → UNDERSTAND → ACT and real manual exclusions. Its result
recalls manual marking. Quests 2–5 are free play:
dismissible contextual advice explains drag (2), badges (3), then long press (4).
No automatic generic tutorial or mandatory sky tour interrupts this chain.
Help and Mon ciel remain available voluntarily. Ordinary victories retain one
shared result with earned stars/badges, primary **Quête suivante**, secondary
**Mon ciel**. Advancing requires an explicit action and existing catalogue access.
Constellation/adventure/finale handling is preserved; #575 remains separate.

### Progressive assistance choices
Marquage auto is retired (#647); all marks remain manual. Historical preferences
are preserved but ignored. No quest-six checkbox lesson or blocking unlock remains.
Assistance prevents Autonomie, Sans erreur and Maîtrise; Rapidité remains possible.
This is independent of the unchanged guest boundary: six visible quests may be
completed before registration is required to continue. No lock is bypassed.

When the player reaches the autonomy milestone (quest 11), explain the **Contrôle guidé** choice. The player may turn it off and may re-enable it later. The important distinction is intervention, not the visual toggle alone: keeping guided control enabled does not invalidate an attempt unless it actually prevents/corrects an error. An intervention counts as assistance and removes Autonomie/Sans erreur/Maîtrise; Rapidité remains available. Teach trade-offs without shaming assisted play.


### Badge learning milestones
All four performance badges are available from quest 1 (#529). Say nothing of them during the tutorial; explain the four conditions once, on the result screen of the first victory, without announcing an unlock (#1317). Missing badges are discreet/grayed, earned badges are illuminated; neither uses a lock. Rapidité means less than 60 seconds; Autonomie means no effective assistance; Sans erreur means no effective assistance and no confirmed wrong Guardian; Maîtrise requires those three on the same qualifying run. Immediate correction/undo of a pending wrong Guardian does not commit the mistake. Keep the existing fifteen-minute qualification cooldown. Assisted play remains a valid choice.


## Onboarding is coupled to product rules
Treat learning content as a live projection of the product, not static copy. A change to when or how a mechanic becomes available must trigger a review of every place that teaches that mechanic: rules, gestures, assistance, badge eligibility, unlocks, progression, Mon ciel, success flows and terminology.

Where possible, compute a teaching milestone from the same rule used by gameplay rather than copying a quest number into onboarding. If a mechanic deliberately needs a fixed pedagogical delay, document that exception. Every rule-changing PR must state its onboarding impact.

Milestone dialogs must respect `hidden` even when their visible layout uses `display:flex` or an inline display value. A hidden badge/assistance introduction must neither cover the board nor receive pointer input. Keep a visible/hidden browser regression for both dialogs.


### Sans erreur feedback rule
Sans erreur must never become an implicit correctness assistant. A wrong Guardian may be tracked internally as pending, but the UI must not change its color, sound, message, haptics or badge-state indicator. If the player removes or immediately undoes that Guardian before another logical board mutation, the pending error disappears. Otherwise it becomes a committed error for that badge run.

Reset is a game action: a small ↺ icon button first in the command row under the grid (#858), narrower than Annuler, Vérifier and Indice, with the accessible name « Réinitialiser la grille »; the header keeps only technical controls. It only clears the placements, in every mode (#851): elapsed time, assistance and committed errors stay counted, as stated by its confirmation. « Rejouer » is the only fresh run. On the result screen, the private record and the best ranked time are shown side by side when they differ (« Record personnel : 0:54 · Meilleur temps classé : 1:11 »), with the current run's proven status: confirmed, not better than the ranked best, outside the 15-minute window, not qualifying, or pending. No cause is invented.

On a short landscape screen (height ≤ 500 px, e.g. iPhone Safari with its bars) the game uses two columns: information and controls on the left, the grid on the right, sized to the real height (#830).


## End-of-campaign celebration
The final currently available quest is not a normal success. Its global ending
has priority over Adventure, constellation and ordinary quest results, in the
same single celestial scene. Explicit copy confirms completion of all currently
available content, with catalogue-derived quests, constellations, stars and all
four badge counts. Post-game actions retain access to Mon ciel and missing
badges. No second finale opens after the player chooses an action.

### Sign-up confirmation (#814)

After the mail service accepts sign-up, announce the confirmation in the live status and tell the player to check their inbox and spam folder. A pending or rejected request keeps the form visible with its own feedback. Keep one submission in flight when the player changes tabs or closes the dialog. Confirmation does not imply mail delivery or a cloud save. A separate resend would need a dedicated provider operation under the existing server limits.

### E-mail link verdict (#820)

After an e-mail link, show one full-screen verdict. Success says « Adresse
e-mail confirmée ! Ton compte Lumen est prêt. » with « Continuer mon aventure »
when signed in, otherwise « Se connecter ». An expired, reused or invalid link
says « Ce lien n’est plus valide » and offers sign-in or a new recovery link;
it never mentions success. Recovery failures name the cause (rate limit,
network, unconfirmed sending) with the same copy for unknown addresses.

A recovery link opens its own full-screen step: « Choisis ton nouveau mot de
passe », « Ton lien de réinitialisation a été vérifié », fields « Nouveau mot de
passe » and « Confirmer le mot de passe », button « Enregistrer mon nouveau mot de
passe » and a quiet « Plus tard ». Errors appear under the fields without
clearing them. Success reads « Mot de passe modifié ! » and stays on screen until
the player continues or signs in.

### Installed app first opening (#832)

An installed app opened on empty storage asks first: « J’ai déjà joué —
Retrouver ma progression » (primary, sign-in) or « Commencer une nouvelle
aventure » (secondary, confirmed by a second tap). A folded help explains the
five steps for a Safari guest without promising automatic recovery. An iOS
guest's install sheet warns to create an account and sync first, with « Créer
un compte d’abord », never blocking the install. Loading copy is « Chargement
de ton ciel… ».

### Adventure offer and progress (#811)

Inside « Le savais-tu ? », give the 100% mastery rule and the remaining work on separate lines. Show only the measures that remain. If the profile is loading or unavailable, explain the status without showing counts. Once both measures reach zero, offer the existing sign-in or server verification action. A verified mastery entitlement confirms that free access is available. Keep the paid options separate and retain the existing height limit of the mobile notice.

### Full adventure mastery celebration (#886)

Only the first real crossing to full mastery (`adventure-mastery`,
`campaign-mastery`; an adventure end reached at the same time is merged into it)
plays the golden variant; refresh, review, sync and later visits never replay it.
The admin preview uses the same scene. Sequence (≈ 6–8 s for ten constellations):
each constellation of the adventure appears large and alone, its lines drawn in
gold (step 260–700 ms, adapted to the count); the parade fades into the existing
mosaic, which gathers with a golden wave and a few discrete sparks; title,
valorising message (« Chaque étoile brille : tu as maîtrisé chaque quête, jusqu’au dernier badge. »),
statistics, badges and podium are revealed in place, without layout jump. The
recap keeps golden lines and labels (Mon ciel keeps its cyan lines, #519).
A first tap/click accelerates; a second tap, « Passer », Escape or Enter skips.
Reduced motion: no parade, final golden mosaic at once. Transform/opacity only,
a single filtered SVG at a time for Android. No score, badge, record, ranking or
synchronised data changes.

### Celestial milestones and progressive mastery (#575 / #519)

Audit: `showSkyReveal` owns the shared quest result, licensed astronomy and
explicit Next/Sky actions. The old Adventure notice and global ending could
follow that result as another popup. Completion now projects a before/after
confirmed victory over stable catalogue membership: global ending > Adventure
> constellation > ordinary victory. Missing badges never prevent completion.
Artwork comes from `astronomicalPrimarySvg`, preserving HIP geometry, cyan
lines and secondary earned lights. No introduction or cockpit changes belong
to this lot; #588/#590 ordinary continuation and account preferences remain.

Constellation: last light (0–0.6 s), cyan trace (0.6–1.8 s), gentle breathing
(1.8–2.8 s), resting final state by 4 s. Copy: “[Name] brille à nouveau !” and
“Une nouvelle lumière a retrouvé sa place dans le ciel.” Adventure: the last
constellation leads, existing figures appear in cascade (1.5–3.5 s), then a
subtle Milky Way (3.5–5.5 s), resting by 7 s. Copy: “Aventure accomplie” and
“Chaque étoile retrouvée a repoussé l’obscurité. Ensemble, elles ont redonné vie
à ce ciel.” Reliable scope recaps use acquired quests/stars and named badges.
Narrative copy fades in during the conclusion (2.8–4 s / 5.5–7 s), with its
layout reserved from the start; actions stay available until the player chooses. “Passer
l’animation” stops decoration; reduced motion shows the final state immediately.
Next-constellation / next-Adventure requires an existing access decision and a
real unfinished quest. Otherwise return to Mon ciel. Reviewing an Adventure
uses existing map/replay navigation, without replaying its cinematic.

Mastery in Mon ciel is separate: acquired eligible badges / currently possible
badges, continuously scaled from 0 to 1. Empty scopes yield 0; catalogue growth
recomputes the denominator without revoking historical awards. Versioned legacy
and canonical badges retain existing qualification semantics; Mastery is never
inferred from three separate historical facts. A fixed bounded dust composition
seeded by stable constellation ID sits behind cyan geometry. At 0 there is no
added layer; 25% reveals dust, 50% richer light, 75% an identifiable band and
100% a subtle signature. No crowns, opaque clouds or permanent animation.
Only real badge additions queue a short owner-scoped in-memory pulse; opening,
reload, Auth, restored acquisitions or catalogue changes cannot queue one. It is
consumed by the next visible rendering and is not a persisted reward.
Repeated map refreshes retain the same short playhead rather than restarting
the animation. Recovered receipts, retrying old durable intents and remote
acquisition batches remain visually silent.

Comparable previews: [0/25/50/75/100%](validation/celestial-preview.html), generated
from the shared SVG components for a small figure, a large figure and an
additional-light figure. Native mobile and desktop milestone captures accompany
the PR; physical-device artistic acceptance remains separate.


Canonical board identity: the header and any challenge/finale presentation must
refer to the active stable quest. A new canonical constellation never displays
a bonus or finale from the dormant numeric legacy index. Starting it does not
claim an old quest's qualification. Victory success remains gated by a durable
intention and verified server acknowledgement; repeated renders cannot create
parallel captures with different evidence. Existing learning milestones, badge
eligibility and rewards are unchanged.

A solved canonical board restored before the account is ready shows account
restoration pending rather than claiming local storage failed. After verified
restoration, validation resumes for that same attempt without requiring another
board gesture. Success still requires a confirmed cloud save. No onboarding,
controls, eligibility or reward rules change.

Resuming an already committed canonical attempt restores its confirmed result
from the exact server receipt and current profile. It must not display another
XP/star grant. A recognized later duplicate capture is retained in a verified
archive before active-pending status clears; unrecognized evidence stays pending.
No rule, badge eligibility, control or onboarding milestone changes.

Canonical victory celebrations display the shared animated reward panel after
server acknowledgement, using only badges earned by the confirmed operation
and present on the verified profile. First completion shows its one star;
replay shows only newly gained badges, without another star. Previously owned
badges are not announced again. Legacy achievement copy remains separate from
canonical identity. Eligibility, controls and learning milestones are unchanged.

The account menu must state **Progression synchronisée** explicitly for a
verified, ready account without pending work or failure; a nickname supplements
that verdict instead of replacing it. Pending local writes, offline mode,
restoration, recovery, failure and pending victories must not show success.
The diagnostic remains accessible in healthy states: show a readable **État
actuel** above the technical journal and explain that historical incidents may
already be resolved. This summary follows current state, never the mere presence
of older error events. Opening the panel refreshes the summary without a server
request. The copied report remains privacy-safe and excludes nickname/identity.


### Shared quest celebration
P0 synchronization presentation distinguishes confirmed, transient/durably pending,
persistent/protected and unconfirmed local preservation. A recoverable failure
does not open a technical modal. A durably captured solved grid may celebrate
with an explicitly pending star; newly owned badges, balances and rights still
require server confirmation. Persistent status becomes actionable after the
actual celebration ends; failed local preservation is explicit immediately.
The next known quest can use the durable navigation view under existing access
rules, without crediting the pending reward locally.
The shown clock freezes at local victory detection on the official time
(penalties included); network work never moves it, and editing the board again
resumes it (#698). When a durably captured win is still unconfirmed after
2.5 s, the pending result is shown while the command continues, then
upgraded in place to the confirmed celebration (#697). Pending copy stays calm:
reconnection is requested only for an authentication hold. Existing hint prices,
assistance teaching and badge qualification milestones remain unchanged.
Historical and canonical campaign quests share the constellation reveal and
confirmed star/badge panel. Only first completion announces a new star; replays
show the constellation and newly earned badges without awarding another star.
Previously owned acknowledged badges remain visible with « déjà obtenu »;
this does not claim they qualified on the current run. Overview cards and reveal
completion use the actual canonical quest membership, including constellations
without historical numeric slots. Finishing the numeric catalogue alone never
announces completion of all Adventures.
The reveal uses the played quest's constellation and the licensed astronomical
figure. Newly illuminated atlas points and links animate. The difficulty survey
is hidden from victory cards to keep rewards and the next-quest action visible.
Learning quest 2 retains its intentional Mon ciel CTA, and badge introduction
milestones and reward eligibility remain unchanged. Challenge and learning-only
replays retain their isolated reward rules.

For small play viewports, an open hint participates in the layout and scrolls
within its own card. The board fits the remaining space; short landscape views
place it beside the controls and hint. Territory rendering and cell input stay
unchanged. Closing the hint restores the ordinary layout.

At the catalogue-driven guest discovery boundary, the account dialog explicitly
asks for a free account to continue and recover progress. Creating an account
and signing in remain available through the existing form and Google action.
Dismissal allows browsing; trying an account-locked quest opens that explanation
again without starting it. Access and guest transfer rules are unchanged.

A completed quest in its ready replay state offers « Quête suivante » when its
immediate catalogue successor is accessible. Starting the replay hides this
shortcut. Navigation rechecks live access and grants no completion or reward.
Challenge and learning-only replays retain their existing navigation; notably,
the quest-2 victory still introduces Mon ciel.
## Aides hors ligne (#803)

Indice et Vérifier restent accessibles sur une quête ouverte hors ligne.
Le chrono officiel affiche la pénalité aussitôt et la tentative conserve le
compte d’aides. La récupération de l’historique de synchronisation reste visible
dans le diagnostic du compte.
## Records personnels (#600)

### Aides sur la grille (#791)

Contrôle guidé, Indice et Vérifier affichent leur texte sous la grille, à
partir de son bord inférieur. La taille et la position de la grille restent
stables pendant l’ouverture et la fermeture. Le panneau occupe
temporairement la zone des commandes et respecte la zone de sécurité
inférieure. Le texte défile dans le panneau et le bouton reste accessible.
Fermer l’explication du Contrôle guidé rend les commandes accessibles et
laisse la correction du Gardien à effectuer.

### Classement (#638)

Écran unique de victoire (#682), dans un ordre constant : constellation et
progression (« 6 / 10 étoiles »), cinq badges sur une ligne (+étoile, Autonomie,
Rapidité, Sans erreur, Maîtrise ; un badge non obtenu reste visible, atténué),
bloc « Ta performance et ton classement » (temps final, record, rang, podium),
puis « Quête suivante » pleine largeur et une rangée Mon ciel | Défier | Rejouer.
Chaque zone a sa place dès la première image : le podium arrive dans un
emplacement réservé (squelette de même gabarit), sans déplacer les autres zones.
Le podium apparaît dès la fin de l’animation des badges (#794). Le toucher
et le clavier peuvent accélérer cette transition. Les animations du ciel
continuent dans le même écran. La lecture du classement peut commencer en
parallèle. Si elle est encore en cours, l’emplacement indique son chargement.
#984 : tant que la capture de la victoire attend le serveur, le même emplacement
dit « Synchronisation en cours… Ton résultat est conservé » (`data-sync` =
`syncing` ou `retrying`), sans rang. Hors ligne : attente du réseau (`offline`).
« La synchronisation n’aboutit pas encore… » (`failed`) n’apparaît qu’après trois
échecs consécutifs (une relance rapide à 5 s puis le réveil existant de 30 s,
aucun nouveau polling). Le podium remplace l’attente dès la confirmation, sans
réouvrir l’écran.
Le rang personnel, le motif de non-classement et l’explication du défi suivent
le podium dans le flux. La hauteur s’adapte aux textes longs et au zoom.
Podium à trois marches 2–1–3 de hauteurs décroissantes 1 > 2 > 3 ; seule la
marche du joueur est mise en évidence. Hors podium : « Classement : Ne place ».
Aucun compteur de joueurs (réels, virtuels ou total) n'est affiché. Les messages
« 1re/2e/3e place ! » n'apparaissent que pour un rang confirmé par le serveur ;
« Tu prends la tête du classement ! » seulement si aucun Écho n'est sur le podium.
« Nouveau record ! » suit une amélioration confirmée.

Victoire en attente (#682 périmètre I, #699) : une victoire locale durable dont
le serveur n'a pas encore confirmé la commande utilise **le même écran unique**,
jamais l'ancienne carte `successOverlay` « Quête résolue ! ». Même ordre et même
géométrie. Le surtitre « QUÊTE RÉSOLUE » est accompagné de « Victoire conservée
sur cet appareil ». La progression affiche l'étoile attendue en « 1 en attente ».
Les cinq badges sont en pointillés « en attente », sauf ceux déjà confirmés.
La tuile de rang indique « Classement après confirmation ». L'emplacement réservé
du podium porte le statut (« confirmation cloud en attente » ou « Hors ligne ») et
« Réessayer la sauvegarde ». « Réessayer la sauvegarde » renvoie la même opération figée sur place, sans recharger la page ; la confirmation met l’écran à jour. Si la session cloud ne peut pas relancer ici (non prête, profil en écriture) ou si d’autres victoires restent en file, la resynchronisation complète précédente (rechargement) s’applique ; hors ligne, rien n’est tenté et la reconnexion relance automatiquement. « Quête suivante » et « Mon ciel » restent actifs ;
« Défier » et « Rejouer » restent à leur place mais désactivés jusqu'à la
confirmation. Rien n'est crédité, aucun rang ni défi n'est annoncé avant
l'accusé serveur. À la confirmation, le même écran est mis à jour sur place,
sans relancer l'intro ni l'animation d'étoile, sans déplacer de zone. La
célébration ne fait que s'amplifier si le niveau monte.
Badge Étoile (#706) : une quête accomplie possède toujours son étoile. Sur un
rejeu ou une victoire récupérée, l'emplacement est « déjà obtenu », jamais grisé.

Célébration graduée partagée (#682) : un seul moteur pour toutes les quêtes et
rejeux, sans condition sur le numéro de quête. Niveau 1 victoire, 2 record ou
badges remarquables (Maîtrise nouvelle ou deux nouveaux badges), 3 podium #2/#3
confirmé (ou #1 avec Échos), 4 première place confirmée sans Écho ; une
constellation terminée ajoute un accent céleste. Un rang tardif ne fait
qu'amplifier, sans relancer ni déplacer. Calibration centralisée dans
`CELEBRATION_CONFIG` (`src/ui/victory-celebration.js`) ; aucune particule
en mouvement réduit. Lumen est joué en portrait (manifeste `portrait-primary`).

Constellation maîtrisée (#1333, demande propriétaire du 15/12/2026) : quand toutes les
quêtes d'une constellation sont maîtrisées, l'écran de victoire dessine son tracé
en doré et le sous-titre dit « Constellation maîtrisée ». La victoire qui obtient
le dernier badge manquant joue l'arrivée une seule fois : l'or traverse le tracé
de gauche à droite, puis un halo et quelques éclats (environ 2 s). Une victoire
suivante dans une constellation déjà maîtrisée garde l'or, avec un simple reflet.
Le bilan l'affiche en doré sans aucun mouvement. S'il reste un seul badge à
gagner, ou si la victoire attend encore le serveur, le tracé reste cyan (sauf
maîtrise déjà confirmée). Si la dernière quête est réussie et maîtrisée du même
coup, la constellation réveillée est dorée elle aussi. En mouvement réduit : le
même doré, immédiat. Rien n'est déplacé ni retardé, « Quête suivante » reste
disponible tout de suite ; aucun droit, badge ou gain n'est calculé ici.

Bilan d'une quête terminée (#695, décision du 14/11/2026) : toucher une quête
terminée dans Mon ciel ouvre son bilan sur la même surface que la victoire, dans
sa composition finale, mais en **lecture seule** et **sans aucun effet** :
- en-tête « TON BILAN · QUÊTE N » et constellation ;
- record officiel de la révision de grille courante, ou « Pas encore de temps
  officiel sur cette version de la grille » ;
- étoile et badges enregistrés à l'état « déjà obtenu » (jamais « nouveau ») ;
- podium lu sans envoi ni animation, avec des messages neutres hors ligne ou en
  erreur.

« Défier un ami » (#1547, décision du 29/12/2026) occupe la première ligne : il envoie le meilleur temps
classé déjà obtenu, sans rejouer. Dessous, « ↻ Rejouer » (entrée de rejeu existante, délai des badges
compris) et « ✦ Mon ciel » (refermer). Pas de « Quête suivante ». Hors création d'un défi confirmé,
rien n'est écrit (`src/ui/quest-review.js`). Les égalités et l'ordre déterministe restent calculés sur tous
les scores côté serveur. Aucun défilement de liste ou de page.

Depuis #1545, plus aucun Écho n'occupe le podium : il montre les seuls humains, un à trois.
Dans la liste de comparaison d'une quête, des temps simulés complètent jusqu'à dix lignes, podium compris
s'il manque des joueurs (#1580) : mêmes lignes que les joueurs, une seule phrase générale sous la liste, et
le rang officiel du joueur écrit à part (`docs/VIRTUAL_COMPANIONS_1545.md`).
Aucun faux effectif humain ou percentile. Participation automatique sous pseudo
unique après activation juridique et information ; opposition persistante et
réinscription explicite depuis Compte. Réseau/API indisponible : classement
en attente, jamais de blocage de Quête suivante/Mon ciel. Réduction des mouvements :
position finale immédiate. Les contrôles annoncent Vérifier +5 s, Indice +15 s
et Contrôle guidé +5 s par intervention. Le chrono augmente aussitôt, avec un
bref +5 s / +15 s sans déplacement de grille ; il continue à compter normalement.
La durée réelle reste une donnée technique ; les anciennes préférences de
marquage automatique restent inertes.
Sur mobile, le Contrôle guidé et l’indice utilisent le même panneau sous
la grille. Le Gardien à corriger reste visible pendant la lecture.

Afficher un seul meilleur record officiel comparable à la révision de grille
dans le masque de départ d’une quête déjà réussie. À la victoire confirmée,
le récapitulatif montre la tentative officielle et le meilleur record officiel.
Une amélioration strictement inférieure annonce une seule fois « Nouveau record ! »
après preuve serveur ; égalité et amélioration du seul temps réel ne suffisent pas.
La carte du classement ne répète pas cette annonce. Une courte lueur accompagne
le nouveau record ;
aucune fenêtre supplémentaire. La lueur respecte reduced-motion. Les victoires
en attente ne revendiquent pas de record confirmé. Les essais non qualifiants
restent utiles pour améliorer le temps, sans changer les badges.

## Catalogue complet et final du ciel

Les neuf aventures utilisent les mêmes cartes et la même pagination ; la dernière
affiche huit constellations, sans cases manquantes. Les intitulés et récits des
aventures 6–9 viennent du catalogue. La dernière s’intitule « Le ciel réuni ».
La célébration existante annonce séparément toutes les quêtes terminées et tous
les badges éligibles acquis (« Le ciel pleinement maîtrisé »). Une seule priorité
visuelle s’affiche si les deux seuils coïncident. Une restauration, un réessai de
reçu ou une ouverture de carte ne rejoue pas ces événements. Le panorama reste
borné aux constellations de l’aventure jouée ; le bilan global et Mon ciel donnent
accès au catalogue complet. Le composant conserve clavier, animation réduite,
tap de la surface pour accélérer et retour à Mon ciel. Aucun tutoriel ni règle d’aide ne change.


## Reconnaissance de la maîtrise d’aventure (#627)

Le panorama existant annonce « Une aventure pleinement maîtrisée » avec une lumière dorée discrète ; Mon ciel conserve un fond doré rempli, ✦ et le libellé visible et accessible « Maîtrisée » sur l’aventure. Le fond reste doré quand une autre aventure est sélectionnée ; un bord cyan indique la sélection, indépendamment de la maîtrise. Les aventures simplement terminées conservent leur aspect habituel. Le marqueur reste statique après rechargement. Une seule scène apparaît lorsque les seuils coïncident. Clavier, tap de la surface, mouvement réduit et retour à Mon ciel restent disponibles.

Fin d’aventure (#705) : les célébrations de constellation, d’aventure et de ciel n’offrent plus « Revoir mon aventure », qui doublait la navigation vers Mon ciel. Un seul retour au ciel reste proposé (« Admirer mon ciel », ou « Mon ciel » à côté de « Découvrir l’aventure suivante »). L’explication d’indisponibilité d’un défi n’apparaît que si un défi est proposé. Sur téléphone (360×640, 390×844), tout l’écran tient sans défilement vertical : sous 700 px de hauteur, les espacements, le titre, le récapitulatif et le panorama sont resserrés. La hauteur de la carte tient compte des zones de sécurité iOS/Android.

Impact onboarding #627/#629/#632 : les règles, tarifs et seuils pédagogiques restent inchangés. Le glissement devient continu ; les aides hors ligne respectent les preuves et réservations existantes. Aucun nouvel enseignement nécessaire.

## Victoire et podium compact

Une seule surface attend la fin effective des animations finies, sans attendre les
effets ambiants infinis. Un tap/clic sur toute sa surface ou Entrée/Espace/Échap
consomme la première activation et révèle le résultat sans action derrière. Aucun
bouton Passer n'est ajouté. Reduced-motion présente le résultat immédiatement.
Le podium montre trois temps (premier au centre), puis la position personnelle
et le nombre réel de participants, sans répéter la ligne du joueur du podium.
Les récompenses restent accessibles. Les apparitions durent environ 2,3 secondes
sans déplacer les commandes. Les petites hauteurs réorganisent la scène en
colonnes ; podium, résultat et page ne défilent pas. Le choix de participation et
le pseudo unique se gèrent depuis Compte. L'étape Découvrir Mon ciel en quête 2
et les enseignements des badges gardent leurs destinations et conditions.

Enchaînement sans attente (#1316) : sur une victoire ordinaire, le résultat et
« Quête suivante » sont utilisables dès que la progression est enregistrée selon le
flux existant (aussitôt pour un invité, à la confirmation du serveur pour un compte).
Ils n'attendent ni une animation ni le classement. La nouvelle étoile naît sur l'écran
de résultat pendant que le bouton est déjà actif ; l'ancienne étoile volante, qui
retardait le résultat de 2,25 s, ne subsiste que pour une victoire en attente de
confirmation, sans mouvements réduits. La grille annonce « Quête réussie. » et réserve
« Constellation complète. » à la victoire qui résout la dernière quête manquante de sa
constellation. Les célébrations de fin de constellation, d'aventure et de chapitre et
leur relecture ne changent pas. Quitter le résultat arrête ce qui en reste : aucune
étoile ni aucun son tardif sur la quête suivante. Une sauvegarde lente reste annoncée
comme en attente, sans récompense ni rang confirmés.

Changement de compte (#711) : tant que la progression du compte qui vient de se connecter n’est pas installée, un écran plein « Changement de compte — Chargement de la progression de ce compte… » remplace l’application ; on ne voit ni ne joue jamais la progression du compte précédent. Hors ligne ou en cas d’échec, il explique la situation et propose « Réessayer » et « Se déconnecter ». Animation coupée en mouvement réduit. Écran de chargement V2 (#1187) : un ciel vivant sous le logo fixe (étoiles qui scintillent à des rythmes différents, points qui apparaissent et disparaissent, trois constellations qui se tracent puis s’estompent), en CSS seul, visible dès la première image, sans durée minimale, sans pourcentage ni texte technique ; en mouvement réduit le ciel est complet et immobile. Pendant un chargement normal, seul « Ton ciel s’éveille… » est affiché : « Se déconnecter » n’y figure plus (il reste dans Mon espace) et ne revient que dans l’état d’échec ou hors ligne, avec « Réessayer ».
Après une déconnexion explicite, un écran neutre « Tu es déconnecté » (« Se connecter », « Créer un compte ») remplace la progression du dernier compte, y compris après un rechargement. La fenêtre de connexion s’ouvre au-dessus. Rien n’est effacé de l’appareil. Une session simplement expirée, le jeu hors ligne et un nouvel invité ne sont pas concernés. On ne propose pas de jouer en invité : ce mode utiliserait le même cache local que le compte précédent.
Démarrage impossible (#1343) : si le jeu ne se charge pas ou s’arrête sur une erreur, l’écran d’ouverture ne reste jamais figé. Il devient « LUMEN n’a pas pu démarrer — Le jeu n’a pas pu se charger sur cet appareil. Ta progression n’est pas touchée. Réessaie ; si cela ne suffit pas, répare l’application. », avec « Réessayer », « Réparer l’application » et une ligne « Détail technique » sélectionnable (version, erreur, statut HTTP) que le joueur peut transmettre. Après 30 s sans démarrage : « Le démarrage est plus long que prévu », mêmes boutons ; la carte se retire seule si le jeu finit par démarrer. Jamais de « Se déconnecter » sur cette carte. Même texte pour un invité. FR, EN et ES.

Outil de test admin (#705) : le cockpit admin (« Outils de test ») propose « Aperçu : aventure pleinement maîtrisée ». Il ouvre la vraie célébration de maîtrise pour l’aventure de la quête en cours, sans défi proposé et sans rien écrire (progression, badges, tentative, sauvegarde). Il est refusé pendant une victoire ou une victoire en attente. Comme une vraie victoire finale, l’aperçu remplit lui-même le bloc de performance : meilleur temps enregistré de la quête en cours (ou « Pas encore de temps officiel… » en texte réduit), badges enregistrés et vrai classement de cette quête (podium compris), sans jamais reprendre l’état d’un écran précédent. Avec le podium, l’écran de maîtrise tient sans défilement en 360×640, 390×844 et 412×915 : sous 700 px de hauteur, podium compact (118 px), titre « Ta performance et ton classement » réservé aux lecteurs d’écran et panorama limité à 23 % de la hauteur.

## Offre d'une aventure verrouillée (#731, #1029)

Le panneau présente « Tout le ciel » au-dessus de l’achat unitaire quand
cette offre est disponible. Les quêtes, constellations et aventures
supplémentaires sont calculées à partir des grilles livrées et des droits
déjà acquis. Le prix affiché vient du catalogue Stripe ou de l’offre
Google Play applicable. « Continuer gratuitement » ferme le panneau et
ramène à Mon ciel. La voie de maîtrise, les CGV et la restauration Play
restent accessibles.

La progression d’achat utilise les achats confirmés existants. Le taux de
conversion depuis la consultation de l’offre n’est pas mesurable avec les
données actuelles, faute de mesure des consultations. La refonte ne
déclenche aucune collecte supplémentaire.

Dans la TWA Play, les prix viennent exclusivement de Google : « Chargement du
prix… » pendant la requête, puis montant et devise localisés. Une erreur ou un
produit absent affiche « Prix indisponible », une explication et « Réessayer ».
La carte ouverte se rafraîchit à réception ; un CTA sans prix, canal ou contenu
valide reste désactivé, y compris après le paiement d'une autre carte. Aucune
redirection Stripe en cas d'échec Play. Voir le diagnostic dans `android/PLAY.md`.

Toucher une aventure verrouillée (cadenas) dans Mon ciel ouvre la même fenêtre qu'avant, qui présente désormais l'offre au lieu de « déverrouillage annoncé plus tard » :
- Les boutons d’achat restent désactivés si le fournisseur, le prix ou le contenu applicable est indisponible. Pour un compte qui possède déjà une partie du ciel, le serveur détermine l’offre qui reste disponible (#865).
- Le chemin gratuit : « Gratuit : maîtrise « X » à 100 % (il te reste N quêtes et M badges) ». Ces chiffres viennent du catalogue et de `celestialScope`. Quand la maîtrise est atteinte, un bouton « Débloquer gratuitement » demande au serveur de vérifier (#728). Un invité est invité à se connecter.
- « Sans pub, financé par les joueurs ✨ », avec « Pourquoi ? » qui déplie le texte du petit studio indépendant. La formulation exprime une intention, jamais une promesse d'absence de profit (#732).
- Un verrou de constellation garde sa raison (quêtes précédentes) ; les sessions QA ne proposent jamais de créer un compte.
- **Accord exprès avant de payer (#732)** : là où un achat peut démarrer (joueur connecté, paiement disponible), une case **jamais pré-cochée** « Je demande l’accès immédiat à mon achat et je renonce à mon droit de rétractation de 14 jours. » précède les boutons. Sans elle, toucher un bouton d’achat n’ouvre pas le paiement : un message invite à cocher la case et le focus y est placé. Un lien « Conditions générales de vente » (`/cgv.html`) reste visible sous l’offre dans tous les cas.
- **Restauration** : lors d’une hydratation vérifiée, Lumen revérifie les achats Google Play ou paiements Stripe en attente selon le canal. Les joueurs connectés dans l’application Play peuvent aussi demander une vérification depuis « Restaurer mes achats ». Les droits sont rechargés après confirmation du serveur.
- **Remerciement après achat (#730)** : une fois l'achat confirmé par le serveur et les droits rechargés (jamais sur la seule URL de retour Stripe), une fenêtre « Merci pour ton soutien ✨ » nomme l'aventure débloquée (ou « Tout le vrai ciel »), rappelle que l'achat est lié au compte et retrouvé sur tous les appareils connectés, et explique en une phrase que les achats aident à financer l'hébergement et les prochaines aventures (une intention, jamais une promesse). Boutons « Explorer l'aventure » (ou « Explorer mon ciel ») et « Plus tard » ; Échap ou un toucher hors de la carte ferment la fenêtre.
- **Entrée indépendante (#783)** : « Explorer l'aventure » ouvre le détail de sa première constellation. Une aventure possédée commence immédiatement ; ses propres quêtes restent séquentielles. Pendant le chargement des droits, Mon ciel indique « Vérification des droits… » ; une erreur indique des droits indisponibles, sans proposer un nouvel achat. L'apprentissage initial et les jalons existants restent inchangés.

## Bilans et offres — #784 / #786

Le bilan permet de consulter la quête canonique immédiatement voisine avec un
swipe horizontal (gauche : suivante, droite : précédente) ou les flèches du clavier.
La cible doit passer les mêmes gardes que Mon ciel ; aucun saut de quête verrouillée.
Une quête disponible mais inachevée affiche « À jouer », sans record ni récompense.
Seul le bouton Jouer/Rejouer lance une grille. Les réponses de classement et de
record devenues obsolètes sont ignorées. La consultation ne relance aucune fête,
préserve les gestes depuis les bords et respecte la réduction des mouvements.
Le swipe peut partir du podium, pendant ou après son chargement. Un appui simple
garde sa cible, les boutons gardent leur propre geste et le défilement vertical
reste possible si le bilan dépasse la hauteur disponible. Le classement est
consultable au swipe dès le bilan combiné affiché.
Le bilan change sur place, avec une carte qui reste fixe et opaque au
relâchement. En mode compact, le podium réserve dès le chargement la place d’une
ligne de rang personnel hors podium, pour éviter un saut des boutons.

La boutique distingue l’aventure et « tout le vrai ciel » (les autres ciels ne sont
pas inclus). Les prix viennent du catalogue partagé avec la graine serveur, ou des
prix localisés Play lorsqu’ils sont disponibles. Les compteurs portent sur les
quêtes publiées disposant d’une grille, dans les aventures rendues accessibles par
l’offre, hors aventures déjà accessibles. Elles restent à parcourir dans l’ordre ;
un achat ne termine ni ne débloque toutes leurs quêtes à la fois. Les compteurs
attendent la vérification des droits. L’astuce gratuite indique les quêtes et
badges encore manquants de l’aventure précédente selon les règles de maîtrise.

Impact onboarding : les apprentissages et leurs destinations restent valables ;
la consultation latérale ajoute un raccourci sans changer les jalons ni les droits.

## Boutique d'aventure (#863)

Ordre : case d'accès immédiat / renonciation (avant les boutons, jamais pré-cochée),
offres « Choisir » (aventure sélectionnée et son prix) puis « Tout débloquer » (une seule
offre, celle du joueur, #865), état de l'achat, progression vers les 5 aventures, encart
de déblocage gratuit, puis un pied compact : CGV et « Un achat n'apparaît pas ?
Restaurer mes achats » (action secondaire, Google Play uniquement). Un clic sur un achat
sans la case cochée n'ouvre aucun paiement : message rouge « Cochez cette case pour
poursuivre votre achat. » sous la case (`role="alert"`, `aria-describedby`,
`aria-invalid`, bordure en plus de la couleur), focus sur la case ; le message
disparaît dès qu'elle est cochée. Aucun bandeau permanent de succès de restauration
pendant le jeu.

## Recette V2 du 30/11 : indice, fenêtres, son, langue, Défis
- **Indice (#1098)** : en V2, un indice ouvert ne bloque plus la grille. Le premier appui
  sur une case joue cette case et ferme l'indice dans le même geste, sans deuxième appui ni
  déplacement de la grille ; règles et pénalités inchangées. La V1 garde sa fermeture
  explicite.
- **Fenêtres sous l'en-tête (#1094)** : en V2, les fenêtres `.social-overlay` (Mes amis,
  défis, Ma semaine…) commencent sous l'en-tête fixe ; le titre et Fermer restent visibles.
  Les confirmations, qui recouvrent l'en-tête, ne changent pas. La fermeture extérieure
  reste celle de #1094.
- **Menu ⋯ avant le premier geste (#1170)** : le menu de partie passe au-dessus du masque
  « Touchez la grille pour commencer ». L'ouvrir, consulter « Aide et règles » ou le fermer
  par un appui extérieur ne dévoile pas la grille et ne lance ni chrono ni tentative, y
  compris sur une grille de Défi ; l'appui qui ferme le menu n'est pas transmis au masque.
- **Son** : bouton dans l'en-tête V2, immédiatement à gauche de la cloche, sur tous les
  écrans qui ont cet en-tête. Il pilote le réglage existant (`lumenSound`) ; l'icône montre
  l'état et le libellé accessible l'action (« Couper les sons » / « Activer les sons »).
- **Langue (#1021, #1023)** : un choix fait sur un autre appareil s'applique au lancement
  suivant (une lecture fraîche du compte par lancement, sans interrogation répétée ; un
  choix local plus récent l'emporte). Un changement de langue retraduit tout de suite
  l'écran V2 ouvert (Mon ciel, Défis) sans perdre son état.
- **Pastille Défis (PR #1111)** : elle repose sur la même complétion officielle que l'écran
  Défis. Un résultat officiel lu dans Défis l'éteint aussitôt pour la journée, même s'il a
  été obtenu sur un autre appareil ; un entraînement ne l'éteint jamais.
- **Analytics (#1044)** : toucher, cliquer, survoler ou atteindre au clavier une barre d'un
  graphique quotidien affiche sa date et sa valeur exacte sous le graphique.

## Invitation to the Android application (#1194)

A full-screen starry dialog over Mon ciel, for an account an administrator chose: title « Ton ciel t'attend dans l'application », one sentence telling to sign in with the same account, then three actions in this order: « Installer depuis Google Play » (gold, the public Play listing), « J'ai déjà l'application : l'ouvrir » (outlined), « Continuer sur le Web » (plain text, always present; Escape does the same). It never appears over a grid, never twice in a session, never on iOS, desktop, for a guest or inside the application, and it installs nothing by itself.

## Validated figures of the Real Sky (#1212)

Nineteen constellations of Chapter I are drawn with the figure the owner validated on
4 December 2026 (board of the 88): Mensa, Antlia, Fornax, Sextans, Telescopium, Apus,
Caelum, Chamaeleon, Horologium, Pyxis, Microscopium, Indus, Aries, Camelopardalis, Leo
Minor, Norma, Ophiuchus, Piscis Austrinus and Tucana. The 69 others keep their figure.
One choice serves every surface (`verifiedAstronomicalFigure`): the cards and the
detail of Mon ciel, the quest reveal, the constellation, adventure and mastery
celebrations, the end of Chapter I and the shared image.

- The number of lights and the tiers still come from the quests won. A richer figure
  shows more real stars and fewer decorative reward lights; the total is unchanged.
- Stars the figure already had are lit first, so a returning player finds what they
  knew; the added stars come next. Mensa: γ and μ first, then η, then α.
- Nothing is animated differently: arrival, reduced motion and victory tiers are the
  existing ones.
- Sources and licences: `docs/ASTRONOMY_DATA_ATTRIBUTION.md`; credits in Mon espace.

## Chapter II in Mon ciel and the chapter transition (#1175, Jalon 1)

Until Chapter I is complete, the adventure index includes only the real sky.
Mon ciel always names the chapter at the top of its header, for example « Chapitre I ·
Le Ciel réel », with the adventure's place in that chapter (« Aventure 1 / 9 »). The
rest of the game keeps its existing navigation.

- **Since #1315 (12 December 2026)** the chapter is chosen on « Chapitres et aventures »
  and Mon ciel shows one adventure: where the three items below speak of the adventure
  band, of its arrows or of the chapter list in the header, read the section
  « Chapitres et aventures » further down. The celebration, its replay and its choices
  are unchanged.
- **Mon ciel V2 (#1228, superseded by #1255).** There is no longer a chapter page
  between adventures 9 and 10: the adventure arrows and the constellation carousel
  continue from the end of Chapter I to the start of Chapter II when the map holds
  it (see below). Until every canonical quest of Chapter I is complete, Chapter II
  is absent from the map: the carousel ends there and the chapter list states the
  access condition. After completion the chapter list offers to replay the
  celebration on the finished chapter's row. Les Abysses is « Chapitre II · Aventure
  1 / 10 » under the chapter selector and uses the existing Premium access and
  offer. Direct access, resume and the first celebration's Explore action keep
  their destinations. The voluntary replay starts from the opening scene. Skip,
  Close, Escape and system Back return to Mon ciel, without updating the
  first-announcement marker. Gold on an adventure requires all its quests and all
  eligible badges.
- **V2 touch portrait (#1235, #1255).** A horizontal swipe on the adventure band
  changes adventure; on the constellation carousel and the quest panel (padlocked
  in a locked adventure) it steps the constellation carousel. Quests follow a
  winding path whose rows adapt to the free height so that nothing scrolls (see
  #1255 below). Quests, records and badge dots share one view. « Badges ⓘ » opens
  the rules dialog.
- **V2 filter (#1238, named « À maîtriser » since #1319).** A single button, with the
  quests it filters, applies to both the constellations of the carousel and the quest
  rows. Its pressed state follows the carousel.
  « Quête suivante » uses the same completion criterion and existing access
  checks. The adventure and constellation statistics use the full scope.
- **« Maîtriser mon ciel » (#1303, renamed by #1319).** After the celebration of every chapter (and
  when it is seen again), a second choice sits between « Explorer … » and « Plus tard »
  (« Revenir à Mon ciel » for chapter X) as long as a solved quest of the open sky
  lacks a badge. It opens Mon ciel on the first such quest in catalogue order, with
  « À maîtriser » on, one amber line under the filter (« Le filtre « À maîtriser » est
  activé. Touche-le pour revoir toutes tes quêtes. ») and the real quest button
  highlighted. Nothing is launched. The line leaves when the filter is touched, a
  quest is opened or Mon ciel is left; no other help is stacked with it. With no
  badge left to earn the choice is absent.
- **Imaginary cards** keep their name, state and percentage. The drawing is replaced
  by a few dim lights until a first quest of that constellation is won; the card's
  accessible name says « tracé à révéler ». Gold stays reserved to mastery.
- **Transition.** A full-screen dialog of about 24 seconds (owner storyboard,
  3 December 2026), whose high point is the real sky rebuilt with the real drawings
  of the finished constellations, not dots:
  - 0–3 s: the constellation of the last won quest is drawn star by star, close up;
  - 3–16 s: the camera pulls back (whole sky in view by about 6 s) while the other
    constellations appear one at a time, about every 130 ms, anywhere in the sky
    and in no reading order (a fixed shuffle, the same at every showing). For each
    one the stars fade in one after the other, in their own shuffled order, the
    lines follow, a ring of sparks opens around it and the whole drawing shines
    brighter than its neighbours for about a second before coming back to the
    common brightness (owner request, 4 December 2026); a drawn constellation stays;
  - 16–20 s: the complete sky, still, with « Chapitre I terminé · Le Ciel réel »;
  - 20–24 s: the sky mirrors in the water and a first light appears under the
    surface, with « Chapitre II · Le Ciel imaginaire »; no imaginary drawing.
  Places: a deterministic jittered grid in play order, computed for the shape of
  the screen (the repository holds each drawing but no celestial coordinates).
  When the last victory is unknown (admin preview, chapter finished earlier), the
  last constellation of the last adventure opens. « Passer l’animation » is
  there from the first frame and leads straight to the final screen, where the two
  choices appear.
  « Explorer Les Abysses » opens adventure 10 in Mon ciel; « Plus tard » and Escape
  close it and leave the player where they were.
- **Sounds**, deep and aquatic, under the player's sound setting (owner, 4 December
  2026: no high beeps). Everything goes through a low-pass filter and a long
  reverberation, with slow attacks and bending pitches: a low swell and a few drops
  for the opening constellation, a drop falling in the water (or a faint bubble) for
  each constellation that appears, a deep wave with a warm low chord when the sky is
  complete at 16 s, and a slow descent with rising bubbles at 20 s. « Passer
  l’animation » cancels the sounds still to come.
- **Reduced motion** shows the final screen at once, with no skip button and no sound.
- **When.** After the victory screen of the last unsolved quest of the chapter, in
  place of « Tu as terminé toute l’aventure disponible » ; and at the opening of
  Mon ciel for a player who had finished earlier, or whose progress arrived by
  synchronisation. Once per device and account.
- **Admin preview.** Analytics → « Outils de test » → « Aperçu : fin du Chapitre I et
  Chapitre II dans Mon ciel » plays the transition and, on « Explorer », shows the
  staged adventure in Mon ciel until Mon ciel is opened again. Nothing is written.

## Mon ciel V2 · « Chapitres et aventures », two counters and « À maîtriser » (#1315 · #1318 · #1319)

Owner board of the four mastery states and navigation spec revised on 12 December 2026.
V2 only. No rule, acquired badge, score, clock, unlocking or Premium right changes, and
no grid or stored data is touched: everything below is presentation of the progress
as it is. In the #1255 section that follows, the chapter drop-down, the adventure band
and the crossing of adventures by the arrows and the carousel are superseded; one
screen on every device, the winding path, the height tiers and the position memory stay.

- **Mon ciel shows one adventure.** One landmark at the top, a button « ‹ Chapitre II ·
  Les Abysses » (accessible name « Retour à Chapitres et aventures, … »): the chapter's
  numeral and the adventure's name. The name alone turns champagne once every quest of
  the adventure is mastered, and says so to assistive technologies; a locked adventure
  keeps its small padlock there (#1302). Then, named once: « Constellation n / N » with
  « Carte », the constellation's name with **its own rank**, the drawing between two
  arrows, then on one line the sheet **named in words** (« Fiche astronomique », or
  « Fiche et légende » for an invented constellation of chapters III to X; never an icon
  alone, which the owner did not find on 12/12) and the two counters, which stack on
  two lines under 410 px wide; then the filter, « Maîtrise ⓘ » and the quest path. An
  imaginary constellation of chapter II has no sheet (#1175). The arrows and a horizontal swipe step the constellations of the
  adventure shown and stop at its ends (no wrap, no other adventure). « Carte » lists
  the constellations of the adventure to go straight to one of them; it never opens a
  quest, and a constellation hidden by the filter cannot be chosen there.
- **« Chapitres et aventures ».** Reached from the landmark. Ten sober lines, one per
  chapter (numeral, name, state « Terminé », « En cours », « À jouer », « Verrouillé »
  or « Maîtrisé »). **Double progression (#1329, validated mock-up of 13/12/2026):**
  every chapter line and every adventure card says two whole percentages of its quests,
  locked and unplayed ones included: « Terminé X % » in cyan for the solved quests and
  « Maîtrisé Y % » in champagne for the mastered ones (`progressShares`). One bar
  under them: champagne for the mastered quests, cyan for the solved ones that are not
  mastered, grey for the rest; champagne is part of « Terminé », never added to it, and
  the bar keeps the exact proportions whatever the rounding of the labels. A share says
  0 only for no quest, 100 only for all of them, and never less than 1 once a quest
  counts; a chapter adds up quests, never the percentages of its adventures. One legend
  under the title, « Terminé · Maîtrisé », replaces « Progression : quêtes résolues ».
  Colour is never the only cue: both shares are written in words, and the accessible
  name of each line and card says « X % des quêtes terminées, Y % maîtrisées ». The
  cards use the short forms « Term. » / « Maît. » (EN « Done » / « Mast. », ES
  « Term. » / « Dom. ») and the whole words where a card is wide enough (a computer);
  on a 320 px screen a card may stack its two labels. A chapter to come (not published)
  has no quest to count and shows no bar. Nothing is recomputed or stored: the screen
  reads the existing solved and mastered quests. A tap unfolds, under the line, the illustrated cards of the chapter's
  adventures on a two-column path (01 02 / 04 03 / …, `adventureCardPlace`); a second
  tap folds them; opening another chapter closes the previous one. A closed chapter
  says how it opens instead. A card shows the adventure's number, the drawing of its
  first constellation as the player has revealed it (a few dim lights when locked), its
  name and its state. **The adventure's rank and the link to its ranking stay on the
  card** (read only when the adventure holds a solved quest; « Voir le classement »
  without a rank, never an invented place); the ranking closes back on the list where
  it was. The celebration of a finished chapter is replayed from its unfolded group
  (« ✦ Revoir la célébration », #1228) and the Premium strip closes the list (#1240).
- **Opening an adventure** from its card shows Mon ciel on it and never starts a quest:
  the adventure just left comes back on the constellation it was left on, another one
  on the constellation to resume or the next one to play. A locked adventure opens in
  place under its Premium strip (#1240), every quest padlocked.
- **Coming back** unfolds the chapter that was left; the card of the adventure says
  « Aventure actuelle » inside a thin cyan outline. A card that is off screen is
  scrolled just enough to be seen; a visible one does not move.
- **Two ranks, two perimeters.** The constellation's rank (beside its name) opens
  « Classement de la constellation »; the adventure's rank (on its card) opens
  « Classement de l’aventure ». Each reads its own perimeter of the existing bounded
  ranking and returns to where it was opened, constellation and filter kept.
- **Four states, in the foreground (#1318).** A quest shows one state on the path:
  « Maîtrisée » (✦, gold), « Résolue » (✓, blue), to play (« Jouer » or « Reprendre »,
  attached to the quest it starts) or locked. The constellation shows two separate
  counters, « n/N résolues » and « n/N maîtrisées », never a composite percentage; a
  mastered quest also counts among the solved ones. Touching the counters opens what
  stays available without leading: the adventure's counters, the four badge counters
  with their legend and, on the circles, the badge dots, the personal place and the
  best time.
- **Gold is mastery only.** The path between two mastered quests stays neutral; each
  mastered quest colours the stars and lines its own step revealed, nothing else; the
  constellation's name turns champagne once all its quests are mastered.
- **Mastery conditions before and after playing (#1318).** « Maîtrise ⓘ », beside the
  quests, opens « Conditions de maîtrise »: without help, without error and under 60
  seconds, on one admissible attempt; badges earned on different attempts do not make a
  mastery; a weaker replay never removes anything. On the victory screen one line under
  the result reads the attempt that just ended (« ✦ Quête maîtrisée sur cette
  tentative », « Maîtrise : il manque … », « Déjà maîtrisée : ce rejeu ne retire rien »,
  « Tentative non admissible : badges inchangés ») and opens the same dialog on « Cette
  tentative »: the three conditions, met or not, and what to do next time. The line is
  read from the real rule (`performanceAttempt`, `mergeEarnedBadges`, the replay
  cooldown) by `ui/mastery-attempt.js`; nothing is computed apart from it.
- **« À maîtriser » (#1319).** The filter and its help, accessible name and empty states
  speak of mastery in FR/EN/ES (« À maîtriser », "To master", « Por dominar »); what it
  keeps is unchanged (the quests not played yet and the solved ones still lacking a
  badge). The celebrations offer « Maîtriser mon ciel »: it turns the filter on, explains
  it and highlights the first accessible solved quest lacking a badge, without opening a
  grid or starting the clock. « Quête suivante » follows the filter.
- **Small portrait screens.** At 320 × 568 the screen still fits without scrolling (the
  drawing keeps a lower minimum height there). On the victory screen the drawing gives
  32 px to the mastery line under 860 px of height, so that « Quête suivante » keeps its
  place.
- **Short victory screens (#1531).** From 620 px of height the actions stay whole above
  the navigation. The « Ta performance et ton classement » title is visually hidden up to
  860 px; up to 780 px the kicker goes and the podium tightens; up to 700 px the title
  already given by the header goes too. The trophy opening the Adventure ranking is always
  a 28 px disc beside the times, never over them.
- **Trophy under the finger (#1531, owner 30/12).** The trophy disc keeps its place and
  size, and its 44 px target is never under the actions: a ranked victory hides the
  constellation title (named by the header) up to 860 px, the kicker up to 860 px, and the
  repeated record line under a personal line up to 860 px; the drawing gives the rest of
  the height (as for the attempt line, #1318), down to 32 px at 640 px. Its tap opens the
  Adventure ranking above the result (the dialog sits over the result surface and below
  the V2 header, also in a quest review). Below 640 px the target can still touch the
  actions; the verdict line under the trophy can still pass under them by a few pixels.
- **Full quest ranking from a victory (#1569, owner 30/12).** A guest ranked under its
  temporary session gets the same rank tile as an account. The whole tile opens « Classement
  de la quête »: podium, own position, places 4 to 13 then pages of 10, the virtual
  companions as time marks with their note, general board only (no friends tab, no
  points scale). Closing it returns to the summary, focus on the tile. Reading writes
  nothing; a quest review keeps its own list under the podium.

## Mon ciel V2 · chapter selector, continuous navigation and compact badges (#1255)

Owner spec of 6 December 2026, reworked on 7 December after the owner's test of the
first version (merged header + explorer, rejected: changing chapter was not
discoverable) and validated on a mock-up before any interface change. Starts from
the production V2 (no redesign from scratch; V1 unchanged). Hierarchy: chapter >
adventure > constellation > quest, one level per line of the same screen; every
count and position comes from the map model (`skyPlace`, `neighbourConstellation`).

- **One screen on every device (owner's review of 8 December).** Phone, tablet and
  computer show the same single screen: chapter list, adventure band, constellation
  carousel, then the quests of the selected constellation. The former grid of
  constellation cards and the separate constellation screen (with its « ‹ Mon
  ciel » back) no longer exist; Mon ciel opens on the current constellation. On a
  wide window the same column is centred (46 rem at most) and the carousel shows
  two neighbours on each side instead of one. The adventure band keeps the look it
  had on each device (narrow portrait window or not).

- **Chapter selector.** In Mon ciel the app header shows, in place of the « Mon
  ciel » title, a drop-down button with the current chapter (« Chapitre I » over
  « Le Ciel réel », aria-expanded). Its list holds every published chapter: the
  current one (✓), an open one (quests and integer %; one tap goes to the
  adventure last seen there, otherwise its first), a closed one (lock and access
  condition, not a button). The list has one line per chapter and two columns
  (owner's mock-up, 8 December 2026): « Chapitre » (name and progress) and
  « Célébration », where a finished chapter carries « ✦ Revoir » on its own line
  (accessible name « Revoir la célébration · chapter »); the column heading is
  shown only when a celebration can be seen again. The eight mystery chapters
  III–X (#1240) follow, one dimmed line each, then the Premium strip closes the
  list. On a small screen the list scrolls inside its frame. Escape, a tap outside and
  a choice close it and return focus to the button. Under 600 px the header has no
  room for the chapter name: the selector is then the first line of Mon ciel, on
  one full-width line (also when the QA banner covers the header).
- **Adventure band (as in production).** Adventure name, ‹ › arrows, « Chapitre I
  · Aventure n / N », integer progress with its explanation, rank and ranking
  link, quests and badges counters, « ✦ Maîtrisée »; page dots and the « Balaye
  pour changer d’aventure » hint in portrait. The arrows now cross chapters: after
  the last adventure of a chapter comes the first one of the next, and back. At
  the last adventure of the map, › opens the chapter list when a published chapter
  is still closed, and is disabled otherwise; ‹ is disabled on the first adventure.
- **Constellation carousel (as in production, continuous).** In portrait, ‹ ›
  around three slides step one constellation of one continuous sky: after the last
  constellation of an adventure comes the first one of the next adventure, also
  across chapters; symmetric backwards; disabled at both ends of the sky (no
  wrap). A neighbour from another adventure has a dashed edge; landing in another
  adventure or chapter replays a short transition of the band (none under reduced
  motion), updates the chapter selector and is announced politely to assistive
  technologies. A horizontal swipe on the band changes adventure; anywhere else on
  the screen it steps the carousel. Browsing unlocks nothing.
- **Locked adventures.** Reached by the arrows or the carousel, a catalogue
  adventure stays in place: its « Découvrir Premium » strip under the band (the
  only shop entry, as a dialog), then the same carousel and constellation sheet as
  an open adventure: every quest padlocked (a touch shows why, in place), no fact
  sheet or legend, nothing playable (#1240, revised 10/12). A temporarily unverifiable adventure keeps its existing notice.
  Its band carries a small padlock right after the adventure name (#1302): a state
  read with the name by screen readers (« Verrouillée »), never a control nor a way
  to the shop. It takes no room, so the name and the arrows keep their place; an
  open adventure shows none.
- **Replay hourglass (#1122, #1284).** While a replay cannot qualify for badges, a
  small orange hourglass sits on the upper right edge of that quest's own circle (the
  synchronisation mark of a held quest on the upper left edge), never on the path
  between two circles, with or without « À compléter ». The minutes are in the quest's
  accessible label; the sheet redraws when the window ends and the hourglass leaves,
  also on return to the foreground. A quest abandoned before its first victory shows it
  too (#1337); a run in progress, which « Reprendre » resumes, does not.
- **Winding quest path.** The quests of the constellation are circles
  on one path that snakes from row to row (left to right, then right to left), lit
  up to the last solved quest. The number of rows adapts to the free height so
  that the screen never scrolls when a shape fits: ten quests use 2 per row on a
  tall screen, 4/3/3 at 390×844, 5/5 on a short one and, where the panel is wide
  enough (a computer with little height, 1280×720), all ten on one row
  (`questJourneyShapes`, `questJourneyRows`; the tallest shape that fits wins,
  recomputed on resize).
- **No scrolling by construction (owner's mock-up, 8 December 2026).** The screen
  is a column whose quest panel takes the height that is left. On a phone-shaped
  window (`data-band="compact"`) that runs short of height, the screen sheds
  secondary content by tiers instead of scrolling. *Tight* (under 700 px high):
  lower constellation tiles (drawing still at least 30 px), no badge legend, no
  first-visit swipe hint, the « n/N quêtes » count left out of the panel title,
  and « Fiche astronomique » as a book icon in place of the small drawing.
  *Very small* (under 600 px high): the adventure band keeps its name, arrows and
  progress bar (ranking link and counters left out), constellations are labels
  without a drawing (two lines at most), « À compléter » is its icon, quest ranks
  and times are left out. Touch targets keep their size, the adventure title is
  never cut, every control keeps its accessible name. Scrolling remains the last
  resort (very large text, an unusually long title), never a clipped screen.
- **Position memory.** The selected constellation is kept between tabs and after a
  quest; the filter skips mastered constellations everywhere. When it hides a whole
  adventure, the arrows still reach the nearest visible constellations.
- **Badge dots.** Each quest circle carries exactly four dots on its lower arc, at
  fixed symmetrical positions, in the V2 order Rapidité, Autonomie, Sans erreur,
  Maîtrise (the four categories of `PERFORMANCE_BADGES`). Gold filled = earned,
  grey filled = missing; an earned dot is also larger and brighter, so the state
  does not rest on colour (#1123). The circle is gold only at 4/4, blue for a
  solved quest that is not mastered; ready and locked keep their look, and a lock
  shows no record. Rank and best time stay under solved quests. The row's
  accessible name gives « n badges sur 4 » and each badge's state. A discreet
  legend follows the quests; « n/N badges ⓘ » opens the four real counters and the
  dot order; « Badges ⓘ » keeps the rules dialog.

## Daily challenge decors (#1353)

The Défi du jour gets a visual rendezvous: one decor a week (Monday to Sunday, the 52
themes of the yearly calendar, every year until 2036) and a few day editions
(Christmas, New Year), chosen by the official day of the challenge. During the Advent
(every year, 1–24 December) the Advent title and look stay and the week decor only
dresses the game banner.
Two moments only, never the grid: the counters banner of the game screen (gradient,
accent edge, one small drawing between the guardians and the clock, the decor name
under the guardians) and the victory (a chip in the day's heading of Défis or a line
in the guest result card, with one short animation). The banner keeps its height and
the board its size on every screen; the challenge keeps its name; territory colours,
commands and timer are untouched. Reduced motion gets the fixed name and drawing and
no animation. A day without a drawn decor looks exactly as before. Calendar, rules and
how to add a week: `docs/DAILY_CHALLENGE.md` (« Habillages du Défi du jour »).
