#!/usr/bin/env bash
set -Eeuo pipefail
# Release publisher: fail closed. Never enable --activate on cron until docroot
# is explicitly migrated to a symlink and rollback tested by an operator.
MODE="${1:---prepare}"
SOURCE="${HOME}/lumen-staging"
TARGET="${HOME}/lumen.nopuna.fr"
RELEASES="${HOME}/lumen-releases"
LOCK="${HOME}/.lumen-auto-release.lock"
LOG_PREFIX="[lumen-release]"
case "$MODE" in --prepare|--activate|--rollback) ;; *) echo "Usage: $0 --prepare|--activate|--rollback SHA" >&2; exit 2;; esac
for cmd in git curl python3 flock mktemp install readlink cmp; do
 command -v "$cmd" >/dev/null || { echo "Missing dependency: $cmd" >&2; exit 1; }
done
mkdir -p "$RELEASES"
exec 9>"$LOCK"
flock -n 9 || { echo "Already running"; exit 0; }
cd "$SOURCE"
# #742: a private repository needs an authenticated, read-only GitHub API token.
# It lives outside the repository and the docroot; it is never printed.
GITHUB_TOKEN_FILE="${HOME}/.config/lumen/github-token"
if [[ -z "${GH_TOKEN:-}" && ( -e "$GITHUB_TOKEN_FILE" || -L "$GITHUB_TOKEN_FILE" ) ]]; then
 [[ -f "$GITHUB_TOKEN_FILE" && ! -L "$GITHUB_TOKEN_FILE" && "$(stat -c %a "$GITHUB_TOKEN_FILE")" == 600 ]] || { echo "GitHub token file must be a regular file with mode 600" >&2; exit 1; }
 GH_TOKEN="$(tr -d '[:space:]' < "$GITHUB_TOKEN_FILE")"
 [[ -n "$GH_TOKEN" ]] || { echo "GitHub token file is empty" >&2; exit 1; }
 export GH_TOKEN
fi
[[ -d .git && "$(git branch --show-current)" == "main" ]] || { echo "Expected main checkout"; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo "Dirty checkout; refusing"; exit 1; }
export GIT_SSH_COMMAND="ssh -i $HOME/.ssh/lumen_github_pull -o IdentitiesOnly=yes -o BatchMode=yes"
if [[ "$MODE" == "--rollback" ]]; then
 SHA="${2:-}"
 [[ "$SHA" =~ ^[0-9a-f]{40}$ && -d "$RELEASES/$SHA" ]] || { echo "Unknown rollback release SHA"; exit 1; }
else
 git fetch --quiet origin main
 git merge --ff-only origin/main
 SHA="$(git rev-parse HEAD)"
 [[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || exit 1
 # A successful PR workflow is NOT a proof that the merge commit passed CI.
 # The GitHub API request (authenticated when a token is installed) fails closed on network/rate-limit errors.
 LUMEN_SHA="$SHA" python3 - <<'PY'
import json,os,sys,urllib.request
sha=os.environ["LUMEN_SHA"]
url="https://api.github.com/repos/Anuponk/lumen/actions/workflows/quality.yml/runs?branch=main&event=push&per_page=100"
headers={"Accept":"application/vnd.github+json","User-Agent":"lumen-o2switch-deployer"}
if os.environ.get("GH_TOKEN"):
    headers["Authorization"]="Bearer "+os.environ["GH_TOKEN"]
request=urllib.request.Request(url,headers=headers)
try:
    with urllib.request.urlopen(request,timeout=20) as response:
        data=json.load(response)
except Exception as exc:
    sys.exit("Cannot verify CI: "+str(exc))
runs=[r for r in data.get("workflow_runs",[]) if r.get("head_sha")==sha and r.get("event")=="push" and r.get("head_branch")=="main"]
if not runs or not any(r.get("status")=="completed" and r.get("conclusion")=="success" for r in runs):
    sys.exit("CI is not green for exact main push SHA "+sha)
print("GitHub quality gate passed for",sha)
PY
fi
if [[ "$MODE" != "--rollback" ]]; then
 RELEASE="$RELEASES/$SHA"
 if [[ ! -d "$RELEASE" ]]; then
  TMP="$(mktemp -d "$RELEASES/.staging.XXXXXXXX")"
  trap 'rm -rf "$TMP"' EXIT
  for asset in index.html sw.js manifest.webmanifest icon.svg icon-maskable.svg; do
    [[ -s "$asset" ]] || { echo "Missing $asset"; exit 1; }
    install -m 644 "$asset" "$TMP/$asset"
  done
  # Publish only reviewed public pages; older revisions can omit them.
  for page in mentions-legales.html confidentialite.html cgv.html supprimer-compte.html legal-notice.html privacy-policy.html terms-of-sale.html delete-account.html decouvrir.html jeu-de-logique/index.html partenaires/index.html logic-puzzle.html juego-de-logica.html discover.html descubrir.html comment-jouer.html how-to-play.html como-jugar.html apprendre-constellations.html learn-constellations.html constellations/index.html constellations/en.html aviso-legal.html politica-privacidad.html condiciones-venta.html eliminar-cuenta.html aprender-constelaciones.html constellations/es.html manifest-en.webmanifest manifest-es.webmanifest robots.txt sitemap.xml; do
    if [[ -f "$page" ]]; then install -D -m 644 "$page" "$TMP/$page"; fi
  done
  for dir in src content; do
    [[ -d "$dir" ]] || { echo "Missing $dir"; exit 1; }
    cp -R "$dir" "$TMP/$dir"
  done
  # #1057: public mini-puzzle pages; older revisions omit them.
  for dir in mini d studio; do
    if [[ -d "$dir" ]]; then cp -R "$dir" "$TMP/$dir"; fi
  done
  rm -f -- "$TMP/content/generated/daily-schedule.json" "$TMP/content/social/"official-????-??-??.jpg
  printf '%s\n' "$SHA" > "$TMP/.lumen-release-sha"
  find "$TMP" -type d -exec chmod 755 {} +
  find "$TMP" -type f -exec chmod 644 {} +
  mv "$TMP" "$RELEASE"
  trap - EXIT
 fi
fi
if [[ "$MODE" == "--prepare" ]]; then
 echo "$LOG_PREFIX Prepared $SHA; no live files modified"
 exit 0
fi
# Atomic activation requires an explicitly bootstrapped document-root symlink.
# Never delete/rename an existing physical docroot in an unattended task.
[[ -L "$TARGET" ]] || { echo "Refusing activation: docroot is not a symlink. Manual migration/rollback test required."; exit 1; }
CURRENT="$(readlink -f "$TARGET")"
case "$CURRENT" in "$RELEASES/"*) ;; *) echo "Docroot points outside managed releases"; exit 1;; esac
if [[ "$CURRENT" == "$RELEASES/$SHA" ]]; then
 echo "$LOG_PREFIX Already live $SHA"; exit 0
fi
ln -s "$RELEASES/$SHA" "$TARGET.next.$$"
mv -Tf "$TARGET.next.$$" "$TARGET"
# Lightweight post-activation smoke test. Revert symlink on an HTTP failure.
if ! curl -fsS --retry 2 --connect-timeout 5 --max-time 20 "https://lumen.nopuna.fr/?release=$SHA" | grep -q 'src/' || {
  [[ -f "$RELEASES/$SHA/constellations/index.html" ]] &&
  ! curl -fsSL --max-redirs 2 --connect-timeout 5 --max-time 20 "https://lumen.nopuna.fr/constellations?release=$SHA" |
    cmp -s - "$RELEASES/$SHA/constellations/index.html"
} || {
  [[ -f "$RELEASES/$SHA/constellations/en.html" ]] &&
  ! curl -fsS --connect-timeout 5 --max-time 20 "https://lumen.nopuna.fr/constellations/en.html?release=$SHA" |
    cmp -s - "$RELEASES/$SHA/constellations/en.html"
} || {
  [[ -f "$RELEASES/$SHA/jeu-de-logique/index.html" ]] &&
  ! curl -fsSL --max-redirs 2 --connect-timeout 5 --max-time 20 "https://lumen.nopuna.fr/jeu-de-logique/?release=$SHA" |
    cmp -s - "$RELEASES/$SHA/jeu-de-logique/index.html"
} || {
  [[ -f "$RELEASES/$SHA/partenaires/index.html" ]] &&
  ! curl -fsSL --max-redirs 2 --connect-timeout 5 --max-time 20 "https://lumen.nopuna.fr/partenaires?release=$SHA" |
    cmp -s - "$RELEASES/$SHA/partenaires/index.html"
}; then
  echo "HTTP smoke test failed. Restoring previous release $CURRENT" >&2
  ln -s "$CURRENT" "$TARGET.rollback.$"
  mv -Tf "$TARGET.rollback.$" "$TARGET"
  exit 1
fi
echo "$LOG_PREFIX Activated $SHA (previous: $CURRENT)"
# Keep previous releases. Rollback: bash script --rollback <known 40-char SHA>
