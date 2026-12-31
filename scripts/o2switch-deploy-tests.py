"""Deployment tests; publisher fixtures run only on disposable Linux files."""
import importlib.util
import http.server
import json
import os
from pathlib import Path
import shutil
import sys
import subprocess
import tempfile
import threading
import unittest

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("ci_status", ROOT / "scripts/o2switch-ci-status.py")
ci = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ci)
SHA = "a" * 40
REPOSITORY_ID = 1401296378
PUBLIC_PAGES = ("mentions-legales.html", "confidentialite.html", "cgv.html", "supprimer-compte.html", "legal-notice.html", "privacy-policy.html", "terms-of-sale.html", "delete-account.html", "decouvrir.html", "jeu-de-logique/index.html", "partenaires/index.html", "logic-puzzle.html", "juego-de-logica.html", "discover.html", "descubrir.html", "comment-jouer.html", "how-to-play.html", "como-jugar.html", "apprendre-constellations.html", "learn-constellations.html", "constellations/index.html", "constellations/en.html", "aviso-legal.html", "politica-privacidad.html", "condiciones-venta.html", "eliminar-cuenta.html", "aprender-constelaciones.html", "constellations/es.html", "manifest-en.webmanifest", "manifest-es.webmanifest", "robots.txt", "sitemap.xml")


def runs():
    return [dict(id=i, path=".github/workflows/" + name, status="completed", conclusion="success",
                 head_sha=SHA, head_branch="main", event="push",
                 head_repository={"id": REPOSITORY_ID, "full_name": "Anuponk/project-menlu"}) for i, name in enumerate(sorted(ci.REQUIRED), 1)]


rollback_spec = importlib.util.spec_from_file_location("rollback_check", ROOT / "scripts/release-rollback-check.py")
rollback = importlib.util.module_from_spec(rollback_spec)
rollback_spec.loader.exec_module(rollback)


class RollbackCompatibility(unittest.TestCase):
    """#1462: history c0 < c1 < ... < c5, newest last."""
    commits = [str(n) * 40 for n in range(6)]
    table = {"audited_since": commits[2], "known_breaks": [{"before": commits[1], "issue": 1279, "why": "format"}],
             "migrations": {"a.sql": {"older_client": "works", "why": "-"}, "b.sql": {"older_client": "breaks", "why": "colonne retirée"}}}

    def check(self, current, target, changed=(), table=None):
        order = {sha: n for n, sha in enumerate(self.commits)}
        return rollback.verdict(current, target, table or self.table,
                                contains=lambda a, b: a in order and b in order and order[a] <= order[b],
                                changed=lambda *_: None if changed is None else list(changed))[0]

    def test_only_a_proven_target_is_compatible(self):
        c = self.commits
        self.assertEqual(self.check(c[5], c[3]), 0)
        self.assertEqual(self.check(c[5], c[2], ["a.sql"]), 0)
        self.assertEqual(self.check(c[5], c[5]), 0)
        self.assertEqual(self.check(c[5], c[3], ["a.sql", "new.sql"]), 3, "an unclassified migration")
        self.assertEqual(self.check(c[5], c[3], ["b.sql", "new.sql"]), 4, "a breaking one wins")
        self.assertEqual(self.check(c[5], c[1]), 3, "before the audit")
        self.assertEqual(self.check(c[5], c[0]), 4, "a known break")
        self.assertEqual(self.check(c[3], c[5]), 3, "forward is not a rollback")
        self.assertEqual(self.check(c[5], c[3], None), 3, "unreadable migrations")
        for unknown in ("", None, "f" * 40, "main"):
            self.assertNotEqual(self.check(unknown, c[3]), 0)
            self.assertNotEqual(self.check(c[5], unknown), 0)

    def test_every_recent_migration_says_what_it_does_to_an_older_client(self):
        table = json.loads((ROOT / "scripts/release-compatibility.json").read_text(encoding="utf-8"))
        recent = {path.name for path in (ROOT / "supabase/migrations").glob("*.sql") if path.name > "20261227120000_~"}
        self.assertEqual(recent, set(table["migrations"]), "classify the migration in scripts/release-compatibility.json")
        for name, entry in table["migrations"].items():
            self.assertIn(entry["older_client"], ("works", "breaks"), name)
            self.assertGreater(len(entry["why"]), 20, name)


class Gates(unittest.TestCase):
    def test_all_required(self):
        self.assertEqual(ci.check_runs(runs(), SHA)[0], 0)

    def test_repository_identity_is_independent_of_its_name(self):
        for name in ("Anuponk/lumen", "Anuponk/project-menlu", "Anuponk/renamed-again", None):
            rows = runs()
            for row in rows:
                row["head_repository"]["full_name"] = name
            self.assertEqual(ci.check_runs(rows, SHA)[0], 0)

    def test_missing_or_wrong_repository_id_fails_closed(self):
        for repository in (None, {}, {"full_name": "Anuponk/project-menlu"}, {"id": REPOSITORY_ID + 1}):
            rows = runs()
            rows[0]["head_repository"] = repository
            self.assertEqual(ci.check_runs(rows, SHA)[0], 75)

    def test_status_check_authenticates_when_a_token_is_present(self):
        seen = []
        def refuse(request, timeout):
            self.assertTrue(request.full_url.startswith(
                f"https://api.github.com/repositories/{REPOSITORY_ID}/commits/"))
            seen.append(request.get_header("Authorization"))
            raise OSError("fixture stop")
        original, ci.urllib.request.urlopen = ci.urllib.request.urlopen, refuse
        argv, sys.argv = sys.argv, ["o2switch-ci-status.py", SHA]
        saved = os.environ.get("GH_TOKEN")
        try:
            for token, expected in (("fixture-token", "Bearer fixture-token"), (None, None)):
                os.environ.pop("GH_TOKEN", None)
                if token:
                    os.environ["GH_TOKEN"] = token
                with self.assertRaises(OSError):
                    ci.main()
                self.assertEqual(seen.pop(), expected)
        finally:
            ci.urllib.request.urlopen, sys.argv = original, argv
            os.environ.pop("GH_TOKEN", None)
            if saved is not None:
                os.environ["GH_TOKEN"] = saved

    def test_release_scripts_load_the_private_token_file_safely(self):
        for script in ("o2switch-cron-publish.sh", "o2switch-safe-release.sh"):
            text = (ROOT / "scripts" / script).read_text()
            self.assertIn('GITHUB_TOKEN_FILE="${HOME}/.config/lumen/github-token"', text)
            self.assertIn('== 600 ]]', text)
            self.assertIn('headers["Authorization"]="Bearer "+os.environ["GH_TOKEN"]', text)
            self.assertNotRegex(text, r'echo[^\n]*\$GH_TOKEN')

    def test_missing_or_pending(self):
        self.assertEqual(ci.check_runs(runs()[:-1], SHA)[0], 75)
        rows = runs()
        rows[0]["status"] = "in_progress"
        self.assertEqual(ci.check_runs(rows, SHA)[0], 75)

    def test_failed_gate(self):
        for outcome in ("failure", "cancelled", "skipped", "timed_out"):
            rows = runs()
            rows[0]["conclusion"] = outcome
            self.assertEqual(ci.check_runs(rows, SHA)[0], 1)

    def test_reject_wrong_sha_pr_branch_or_fork(self):
        for key, value in (("head_sha", "b" * 40), ("head_branch", "dev"), ("event", "pull_request"),
                           ("head_repository", {"id": REPOSITORY_ID + 1, "full_name": "Anuponk/project-menlu"})):
            rows = runs()
            rows[0][key] = value
            self.assertNotEqual(ci.check_runs(rows, SHA)[0], 0)

    def test_latest_failure_cannot_hide_behind_old_success(self):
        rows = runs()
        rows.append({**rows[0], "id": 999, "conclusion": "failure"})
        self.assertEqual(ci.check_runs(rows, SHA)[0], 1)

    def test_verified_squash_merge_reuses_green_pr_checks(self):
        head = "b" * 40
        base = "c" * 40
        merged = SHA
        pr = {"number": 663, "merged_at": "2026-11-12T20:00:00Z",
              "merge_commit_sha": merged, "base": {"ref": "main", "sha": base, "repo": {"id": REPOSITORY_ID}},
              "head": {"sha": head, "repo": {"id": REPOSITORY_ID, "full_name": "Anuponk/project-menlu"}}}
        trusted_run_repository = {"id": REPOSITORY_ID, "full_name": "Anuponk/renamed-again"}
        run_repository = trusted_run_repository
        names = {1: "ledger-sql", 3: "reconciliation", 5: "quality"}
        verified_jobs = {run_id: [{"name": name, "status": "completed", "conclusion": "success"}]
                         for run_id, name in names.items()}
        jobs_by_run = verified_jobs.copy()
        def fetch(path):
            if path.endswith("/commits/" + merged):
                return {"parents": [{"sha": base}]}
            if path.endswith("/commits/" + merged + "/pulls"):
                return [pr]
            if path.endswith("/attempts/1/jobs?per_page=100"):
                run_id = int(path.split("/actions/runs/", 1)[1].split("/", 1)[0])
                jobs = jobs_by_run[run_id]
                return {"total_count": len(jobs), "jobs": jobs}
            if "actions/runs?" in path:
                return {"workflow_runs": [
                    {"id": i, "path": ".github/workflows/" + name,
                     "status": "completed", "conclusion": "success",
                     "head_sha": head, "event": "pull_request",
                     "head_repository": run_repository}
                    for i, name in enumerate(sorted(ci.PR_REQUIRED), 1)]}
            raise AssertionError(path)
        self.assertEqual(ci.validated_merged_pr(merged, fetch)[0], 0)
        scope_skipped = {"name": "scope", "status": "completed", "conclusion": "skipped"}
        for run_id, name in names.items():
            for bad_jobs in (
                [],
                [{"name": name + "-deferred", "status": "completed", "conclusion": "skipped"}, scope_skipped],
                [{"name": name, "status": "completed", "conclusion": "skipped"}, scope_skipped],
                [{"name": name, "status": "completed", "conclusion": "failure"}],
            ):
                jobs_by_run[run_id] = bad_jobs
                self.assertEqual(ci.validated_merged_pr(merged, fetch)[0], 1)
            jobs_by_run[run_id] = verified_jobs[run_id]
        # Historic presentation-only PRs skipped both suites after base classification.
        scope_ok = {"name": "scope", "status": "completed", "conclusion": "success"}
        for run_id in (1, 3):
            jobs_by_run[run_id] = [scope_ok, {"name": names[run_id], "status": "completed", "conclusion": "skipped"}]
        self.assertEqual(ci.validated_merged_pr(merged, fetch)[0], 0)
        for run_repository in (None, {"full_name": "Anuponk/project-menlu"}, {"id": REPOSITORY_ID + 1}):
            self.assertEqual(ci.validated_merged_pr(merged, fetch)[0], 75)
        run_repository = trusted_run_repository
        for field in ("base", "head"):
            repo = pr[field]["repo"]
            for bad_repo in (None, {}, {"id": REPOSITORY_ID + 1}):
                pr[field]["repo"] = bad_repo
                self.assertEqual(ci.validated_merged_pr(merged, fetch)[0], 1)
            pr[field]["repo"] = repo
        pr["merge_commit_sha"] = "d" * 40
        self.assertEqual(ci.validated_merged_pr(merged, fetch)[0], 1)

    def test_historical_pr_base_requires_exact_tested_tree_and_ancestry(self):
        base, parent, head, tree = "c" * 40, "d" * 40, "b" * 40, "e" * 40
        pr = {"number": 1062, "merged_at": "2026-11-27T09:40:52Z",
              "merge_commit_sha": SHA, "base": {"ref": "main", "sha": base, "repo": {"id": REPOSITORY_ID}},
              "head": {"sha": head, "repo": {"id": REPOSITORY_ID}}}
        parents = [parent]
        trees = {SHA: tree, head: tree}
        ancestry = {(base, parent): "ahead", (parent, head): "ahead"}
        conclusion = "success"
        names = {1: "ledger-sql", 3: "reconciliation", 5: "quality"}
        def fetch(path):
            for commit_sha, commit_tree in trees.items():
                if path.endswith("/commits/" + commit_sha):
                    return {"parents": [{"sha": p} for p in parents], "commit": {"tree": {"sha": commit_tree}}}
            if path.endswith("/commits/" + SHA + "/pulls"):
                return [pr]
            for pair, status in ancestry.items():
                if path.endswith("/compare/" + "...".join(pair)):
                    return {"status": status}
            if path.endswith("/attempts/1/jobs?per_page=100"):
                run_id = int(path.split("/actions/runs/", 1)[1].split("/", 1)[0])
                return {"total_count": 1, "jobs": [{"name": names[run_id], "status": "completed", "conclusion": conclusion}]}
            if "actions/runs?" in path:
                return {"workflow_runs": [{"id": i, "path": ".github/workflows/" + name,
                    "status": "completed", "conclusion": conclusion, "head_sha": head,
                    "event": "pull_request", "head_repository": {"id": REPOSITORY_ID}}
                    for i, name in enumerate(sorted(ci.PR_REQUIRED), 1)]}
            raise AssertionError(path)
        for shape in ([parent], [parent, head]):
            parents[:] = shape
            self.assertEqual(ci.validated_merged_pr(SHA, fetch)[0], 0)
        for bad_tree in ("f" * 40, None, ""):
            trees[head] = bad_tree
            self.assertEqual(ci.validated_merged_pr(SHA, fetch)[0], 1)
        trees[head] = tree
        trees[SHA] = None
        self.assertEqual(ci.validated_merged_pr(SHA, fetch)[0], 1)
        trees[SHA] = tree
        for pair in ancestry:
            for bad_status in ("behind", "diverged", None):
                ancestry[pair] = bad_status
                self.assertEqual(ci.validated_merged_pr(SHA, fetch)[0], 1)
            ancestry[pair] = "ahead"
        parents[:] = [parent, "f" * 40]
        self.assertEqual(ci.validated_merged_pr(SHA, fetch)[0], 1)
        parents[:] = [parent]
        conclusion = "failure"
        self.assertEqual(ci.validated_merged_pr(SHA, fetch)[0], 1)

    def test_verified_regular_merge_reuses_green_pr_checks(self):
        base, head, merged = "c" * 40, "b" * 40, SHA
        pr = {"number": 808, "merged_at": "2026-11-18T20:08:07Z",
              "merge_commit_sha": merged, "base": {"ref": "main", "sha": base, "repo": {"id": REPOSITORY_ID}},
              "head": {"sha": head, "repo": {"id": REPOSITORY_ID, "full_name": "Anuponk/project-menlu"}}}
        outcome = {"conclusion": "success"}
        parents = [base, head]
        def fetch(path):
            if path.endswith("/commits/" + merged):
                return {"parents": [{"sha": value} for value in parents]}
            if path.endswith("/commits/" + merged + "/pulls"):
                return [pr]
            if path.endswith("/attempts/1/jobs?per_page=100"):
                run_id = int(path.split("/actions/runs/", 1)[1].split("/", 1)[0])
                check = {1: "ledger-sql", 3: "reconciliation", 5: "quality"}[run_id]
                return {"total_count": 1, "jobs": [
                    {"name": check, "status": "completed", "conclusion": "success"}]}
            if "actions/runs?" in path:
                return {"workflow_runs": [
                    {"id": i, "path": ".github/workflows/" + name,
                     "status": "completed", "conclusion": outcome["conclusion"],
                     "head_sha": head, "event": "pull_request",
                     "head_repository": {"id": REPOSITORY_ID, "full_name": "Anuponk/project-menlu"}}
                    for i, name in enumerate(sorted(ci.PR_REQUIRED), 1)]}
            raise AssertionError(path)
        self.assertEqual(ci.validated_merged_pr(merged, fetch)[0], 0)
        for bad_parents in ([head, base], [base, "d" * 40], [base, head, "e" * 40]):
            parents[:] = bad_parents
            self.assertEqual(ci.validated_merged_pr(merged, fetch)[0], 1)
        parents[:] = [base, head]
        outcome["conclusion"] = "failure"
        self.assertEqual(ci.validated_merged_pr(merged, fetch)[0], 1)
        outcome["conclusion"] = "success"
        pr["head"]["sha"] = "d" * 40
        self.assertEqual(ci.validated_merged_pr(merged, fetch)[0], 1)

    def test_reject_unreviewed_commit(self):
        def fetch(path):
            if path.endswith("/pulls"):
                return []
            return {"parents": [{"sha": "c" * 40}]}
        self.assertEqual(ci.validated_merged_pr(SHA, fetch)[0], 1)

    def test_dispatcher_rejects_arbitrary_commands(self):
        shell = os.environ.get("LUMEN_BASH", "bash")
        if not shutil.which(shell):
            self.skipTest("Bash unavailable locally; exercised by CI")
        for command in ("", "true", "deploy main", "deploy " + SHA + "; id", "deploy " + SHA + " extra"):
            result = subprocess.run([shell, str(ROOT / "scripts/o2switch-ssh-deploy.sh")],
                                    env={**os.environ, "SSH_ORIGINAL_COMMAND": command}, capture_output=True)
            self.assertEqual(result.returncode, 2)


@unittest.skipUnless(os.name == "posix", "Real Bash/git/tar publisher fixtures run on Linux CI")
class Publisher(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="lumen-deploy-test-")
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name)
        self.source = self.home / "lumen-staging"
        self.target = self.home / "lumen.nopuna.fr"
        self.source.mkdir()
        self.target.mkdir()
        self.env = {**os.environ, "HOME": str(self.home), "GIT_CONFIG_NOSYSTEM": "1"}
        self.env.pop("GH_TOKEN", None)
        self.git("init", "-b", "main")
        self.git("config", "user.name", "Isolated fixture")
        self.git("config", "user.email", "fixture@example.invalid")
        for folder in ("scripts", "src", "src/ui", "content"):
            (self.source / folder).mkdir()
        for name in ("index.html", "sw.js", "manifest.webmanifest", "icon.svg", "icon-maskable.svg", "src/main.js", "src/ui/game-screen.js", "src/ui/styles.css", "content/data.json"):
            (self.source / name).write_text('<meta name="lumen-build" content="fixture"><script src="src/main.js"></script>')
        (self.source / "scripts/merge-assetlinks.py").write_bytes((ROOT / "scripts/merge-assetlinks.py").read_bytes())
        # The gate selector is tested above; stub only its network boundary here.
        (self.source / "scripts/o2switch-ci-status.py").write_text('import os,sys;open(os.environ["HOME"]+"/gate-token","w").write(os.environ.get("GH_TOKEN",""));sys.exit(int(os.environ.get("TEST_GATE_STATUS","0")))')
        self.git("add", ".")
        self.git("commit", "-m", "baseline")
        self.old = self.git("rev-parse", "HEAD").strip()
        for name in PUBLIC_PAGES + ("internal-preview.html",):
            page = self.source / name
            page.parent.mkdir(parents=True, exist_ok=True)
            page.write_text("Reviewed page: " + name)
        (self.source / "partenaires/index.html").write_bytes((ROOT / "partenaires/index.html").read_bytes())
        (self.source / ".well-known").mkdir()
        self.debug_dal = [{"relation": ["delegate_permission/common.handle_all_urls"],
                           "target": {"namespace": "android_app", "package_name": "fr.nopuna.lumen.debug",
                                      "sha256_cert_fingerprints": ["AA:" * 31 + "AA"]}}]
        (self.source / ".well-known" / "assetlinks.json").write_text(json.dumps(self.debug_dal))
        (self.source / "admin").mkdir()
        (self.source / "admin" / ".htaccess").write_bytes((ROOT / "admin/.htaccess").read_bytes())
        (self.source / "sw.js").write_text("new version")
        self.git("add", ".")
        self.git("commit", "-am", "new release")
        self.sha = self.git("rev-parse", "HEAD").strip()
        self.git("remote", "add", "origin", ".")
        (self.target / "index.html").write_text("original site")
        (self.target / ".lumen-release-sha").write_text(self.old)
        bin_dir = self.home / "bin"
        bin_dir.mkdir()
        curl = bin_dir / "curl"
        curl.write_text('''#!/bin/bash
endpoint="${@: -1}"
if [[ "$endpoint" == *build-info.json* ]]; then
 printf '{"sha":"%s"}\\n' "$TEST_HTTP_SHA"
elif [[ "$endpoint" == *'/assetlinks.json?'* ]]; then
 [[ "${TEST_DAL_FORBIDDEN:-0}" != 1 ]] || exit 22
 asset="${endpoint#https://lumen.nopuna.fr/}"
 cat "$HOME/lumen.nopuna.fr/${asset%%\\?*}"
elif [[ "$endpoint" == *'/src/'* ]]; then
 [[ "${TEST_STATIC_FORBIDDEN:-0}" != 1 ]] || exit 22
 asset="${endpoint#https://lumen.nopuna.fr/}"
 cat "$HOME/lumen.nopuna.fr/${asset%%\\?*}"
elif [[ "$endpoint" == *'/admin/analytics?'* ]]; then
 [[ "${TEST_ADMIN_FORBIDDEN:-0}" != 1 ]] || exit 22
 cat "$HOME/lumen.nopuna.fr/index.html"
elif [[ "$endpoint" == *'/constellations?'* ]]; then
 [[ "${TEST_CONSTELLATIONS_FORBIDDEN:-0}" != 1 ]] || exit 22
 cat "$HOME/lumen.nopuna.fr/constellations/index.html"
elif [[ "$endpoint" == *'/go/?'* ]]; then
 [[ "${TEST_GO_FORBIDDEN:-0}" != 1 ]] || exit 22
 cat "$HOME/lumen.nopuna.fr/go/index.html"
elif [[ "$endpoint" == *'/partenaires?'* ]]; then
 [[ "${TEST_PARTNERS_FORBIDDEN:-0}" != 1 ]] || exit 22
 cat "$HOME/lumen.nopuna.fr/partenaires/index.html"
elif [[ "$endpoint" == *'/jeu-de-logique?'* ]]; then
 [[ "${TEST_LOGIC_LANDING_FORBIDDEN:-0}" != 1 ]] || exit 22
 cat "$HOME/lumen.nopuna.fr/jeu-de-logique/index.html"
elif [[ "$endpoint" == *'.html?'* || "$endpoint" == *'.txt?'* || "$endpoint" == *'.xml?'* || "$endpoint" == *'.webmanifest?'* ]]; then
 [[ "${TEST_PAGE_FORBIDDEN:-0}" != 1 ]] || exit 22
 asset="${endpoint#https://lumen.nopuna.fr/}"
 cat "$HOME/lumen.nopuna.fr/${asset%%\\?*}"
else
 echo '<script src="src/main.js"></script>'
fi
''')
        curl.chmod(0o755)
        self.env.update(PATH=str(bin_dir) + os.pathsep + self.env["PATH"], TEST_HTTP_SHA=self.sha)
        (self.home / "lumen-private").mkdir()
        (self.home / "lumen-private" / ("ci-check-" + self.sha)).touch()

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.source, env=self.env, text=True, stderr=subprocess.DEVNULL)

    def publish(self, sha=None, mode="--deploy", mask=-1):
        return subprocess.run(["bash", str(ROOT / "scripts/o2switch-cron-publish.sh"), mode, sha or self.sha],
                              env=self.env, text=True, capture_output=True, timeout=30, umask=mask)

    def test_https_private_umask_keeps_static_assets_public(self):
        secret = self.home / "lumen-private" / "deploy-webhook-secret"
        secret.write_text("synthetic-private-secret")
        secret.chmod(0o600)
        result = self.publish(mask=0o077)
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        for directory in (self.target / "src", self.target / "content"):
            self.assertEqual(directory.stat().st_mode & 0o777, 0o755)
            for path in directory.rglob("*"):
                self.assertEqual(path.stat().st_mode & 0o777, 0o755 if path.is_dir() else 0o644)
        self.assertEqual(secret.stat().st_mode & 0o777, 0o600)

    def test_analytics_route_is_published_without_overwriting_root_configuration(self):
        (self.target / ".htaccess").write_text("existing hosting configuration")
        result = self.publish(mask=0o077)
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertEqual((self.target / ".htaccess").read_text(), "existing hosting configuration")
        self.assertEqual((self.target / "admin/.htaccess").read_bytes(), (ROOT / "admin/.htaccess").read_bytes())
        self.assertEqual((self.target / "admin").stat().st_mode & 0o777, 0o755)

    def test_broken_analytics_route_rolls_back_the_release(self):
        self.env["TEST_ADMIN_FORBIDDEN"] = "1"
        result = self.publish()
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.target / "index.html").read_text(), "original site")
        self.assertFalse((self.target / "admin/.htaccess").exists())

    def test_reviewed_public_pages_are_published_without_other_html(self):
        result = self.publish(mask=0o077)
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        for name in PUBLIC_PAGES:
            self.assertTrue((self.target / name).is_file(), "Missing public page: " + name)
            self.assertEqual((self.target / name).read_bytes(), (self.source / name).read_bytes())
            self.assertEqual((self.target / name).stat().st_mode & 0o777, 0o644)
        self.assertFalse((self.target / "internal-preview.html").exists())

    def test_directory_index_unavailable_at_public_route_rolls_back(self):
        self.env["TEST_CONSTELLATIONS_FORBIDDEN"] = "1"
        result = self.publish()
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.target / "index.html").read_text(), "original site")
        self.assertFalse((self.target / "constellations").exists())

    def test_partners_unavailable_at_public_route_rolls_back(self):
        self.env["TEST_PARTNERS_FORBIDDEN"] = "1"
        self.assertNotEqual(self.publish(self.sha).returncode, 0)
        self.assertEqual((self.target / "index.html").read_text(), "original site")
        self.assertFalse((self.target / "partenaires").exists())

    def test_logic_landing_unavailable_at_public_route_rolls_back(self):
        self.env["TEST_LOGIC_LANDING_FORBIDDEN"] = "1"
        result = self.publish()
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.target / "index.html").read_text(), "original site")
        self.assertFalse((self.target / "jeu-de-logique").exists())

    def test_dal_published_with_correct_certificate_and_other_app_preserved(self):
        existing = [{"relation": ["delegate_permission/common.handle_all_urls"],
                     "target": {"namespace": "android_app", "package_name": "org.example.another",
                                "sha256_cert_fingerprints": ["BB:" * 31 + "BB"]}}]
        (self.target / ".well-known").mkdir()
        (self.target / ".well-known" / "assetlinks.json").write_text(json.dumps(existing))
        result = self.publish(mask=0o077)
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        published = json.loads((self.target / ".well-known" / "assetlinks.json").read_text())
        self.assertEqual(published, existing + self.debug_dal)
        self.assertEqual((self.target / ".well-known" / "assetlinks.json").stat().st_mode & 0o777, 0o644)

    def test_dal_http_rejection_rolls_back_entire_site(self):
        self.env["TEST_DAL_FORBIDDEN"] = "1"
        result = self.publish()
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.target / "index.html").read_text(), "original site")
        self.assertFalse((self.target / ".well-known" / "assetlinks.json").exists())

    def test_forbidden_public_page_restores_previous_site(self):
        self.env["TEST_PAGE_FORBIDDEN"] = "1"
        result = self.publish()
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.target / "index.html").read_text(), "original site")
        for name in PUBLIC_PAGES:
            self.assertFalse((self.target / name).exists())

    def test_historical_release_without_public_pages_removes_stale_copies(self):
        # Unversioned static site: exercise activation, not the same-SHA no-op.
        (self.target / ".lumen-release-sha").unlink()
        for name in PUBLIC_PAGES:
            page = self.target / name
            page.parent.mkdir(parents=True, exist_ok=True)
            page.write_text("stale candidate")
        self.env["TEST_HTTP_SHA"] = self.old
        result = self.publish(self.old)
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        for name in PUBLIC_PAGES:
            self.assertFalse((self.target / name).exists())

    def test_forbidden_static_module_rolls_back_even_with_correct_marker(self):
        self.env["TEST_STATIC_FORBIDDEN"] = "1"
        result = self.publish(mask=0o077)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.target / "index.html").read_text(), "original site")
        self.assertEqual((self.target / ".lumen-release-sha").read_text().strip(), self.old)
        self.assertEqual((self.target / "index.html").stat().st_mode & 0o777, 0o644)

    def test_exact_sha_bypasses_cooldown_and_publishes_valid_json(self):
        result = self.publish()
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertEqual(json.loads((self.target / "build-info.json").read_text())["sha"], self.sha)
        self.assertEqual((self.target / ".lumen-release-sha").read_text().strip(), self.sha)
        self.assertTrue(list((self.home / "lumen-deploy-backups").glob("*.tar.gz")))
        self.assertEqual(self.publish().returncode, 0, "duplicate deployment is idempotent")

    def test_failed_or_pending_gates_never_publish_an_older_fallback(self):
        for status in ("1", "75"):
            self.env["TEST_GATE_STATUS"] = status
            self.assertEqual(self.publish().returncode, int(status))
            self.assertEqual((self.target / "index.html").read_text(), "original site")

    def test_unknown_or_newer_deployment_is_protected(self):
        self.assertNotEqual(self.publish("f" * 40).returncode, 0)
        (self.target / ".lumen-release-sha").write_text(self.sha)
        self.assertNotEqual(self.publish(self.old).returncode, 0)

    def test_wrong_public_version_restores_backup(self):
        self.env["TEST_HTTP_SHA"] = self.old
        self.assertNotEqual(self.publish().returncode, 0)
        self.assertEqual((self.target / "index.html").read_text(), "original site")
        self.assertEqual((self.target / ".lumen-release-sha").read_text(), self.old)

    def test_rollback_restores_a_known_release_and_stops_the_daily_window(self):
        # #1498: only a release this server already published, static files only.
        self.assertEqual(self.publish(self.old, mode="--rollback").returncode, 2, "never published here")
        self.assertFalse((self.home / "lumen-private/release-stop").exists())
        self.env["TEST_HTTP_SHA"] = self.old
        (self.target / ".lumen-release-sha").unlink()
        first = self.publish(self.old)
        self.assertEqual(first.returncode, 0, first.stderr + first.stdout)
        self.env["TEST_HTTP_SHA"] = self.sha
        self.assertEqual(self.publish().returncode, 0)
        self.assertNotEqual(self.publish(self.old).returncode, 0, "a publication never goes back by itself")
        self.env["TEST_HTTP_SHA"] = self.old
        self.env["TEST_GATE_STATUS"] = "75"
        # #1462: without the control, or when it proves nothing, the public site does not move.
        for code in (None, 3, 4):
            check = self.source / "scripts/release-rollback-check.py"
            if code:
                check.write_text("import sys; print('verdict', len(sys.argv)); sys.exit(%d)" % code)
                (self.source / ".git/info/exclude").write_text("scripts/release-rollback-check.py\n")
            refused = self.publish(self.old, mode="--rollback")
            self.assertNotEqual(refused.returncode, 0)
            self.assertEqual((self.target / ".lumen-release-sha").read_text().strip(), self.sha)
        self.env["LUMEN_ROLLBACK_ACCEPTED"] = "essai"
        self.assertEqual(self.publish(self.old, mode="--rollback").returncode, 4, "a known break is never accepted")
        check.write_text("import sys; sys.exit(3)")
        back = self.publish(self.old, mode="--rollback")
        self.assertIn("accepted by the operator: essai", back.stdout)
        self.assertEqual(back.returncode, 0, back.stderr + back.stdout)
        self.assertEqual((self.target / ".lumen-release-sha").read_text().strip(), self.old)
        self.assertEqual(json.loads((self.target / "build-info.json").read_text())["sha"], self.old)
        self.assertTrue((self.home / "lumen-private/release-stop").exists())

    def test_smart_link_directory_is_published_and_checked(self):
        # #1507: shared links lead to /go/: a release where it does not answer is not kept.
        (self.source / "go").mkdir()
        (self.source / "go/index.html").write_text("smart link")
        self.git("add", ".")
        self.git("commit", "-m", "smart link")
        sha = self.git("rev-parse", "HEAD").strip()
        self.env.update(TEST_HTTP_SHA=sha, TEST_GO_FORBIDDEN="1")
        self.assertNotEqual(self.publish(sha).returncode, 0)
        self.assertEqual((self.target / "index.html").read_text(), "original site")
        self.assertFalse((self.target / "go").exists())
        self.env["TEST_GO_FORBIDDEN"] = "0"
        result = self.publish(sha)
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertEqual((self.target / "go/index.html").read_text(), "smart link")

    def test_a_newer_publisher_received_with_the_release_takes_over_once(self):
        script = self.source / "scripts/o2switch-cron-publish.sh"
        script.write_text('echo "newer publisher $* restarted=$LUMEN_PUBLISHER_RESTARTED"\n')
        self.git("add", ".")
        self.git("commit", "-m", "newer publisher")
        sha = self.git("rev-parse", "HEAD").strip()
        result = self.publish(sha)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("newer publisher --deploy %s restarted=1" % sha, result.stdout)
        # The same version goes on in the same process; a restarted one never loops.
        script.write_bytes((ROOT / "scripts/o2switch-cron-publish.sh").read_bytes())
        self.git("commit", "-am", "same publisher")
        sha = self.git("rev-parse", "HEAD").strip()
        self.env["TEST_HTTP_SHA"] = sha
        result = self.publish(sha)
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertNotIn("starting again", result.stdout)

    def test_dry_run_changes_no_public_files(self):
        self.assertEqual(self.publish(mode="--dry-run").returncode, 0)
        self.assertEqual((self.target / "index.html").read_text(), "original site")

    def install_token(self, mode=0o600):
        folder = self.home / ".config" / "lumen"
        folder.mkdir(parents=True)
        (folder / "github-token").write_text("fixture-token\n")
        (folder / "github-token").chmod(mode)

    def test_private_repository_token_reaches_the_exact_gate(self):
        self.install_token()
        result = self.publish()
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertEqual((self.home / "gate-token").read_text(), "fixture-token")
        self.assertNotIn("fixture-token", result.stdout + result.stderr)

    def test_without_token_file_the_gate_stays_anonymous(self):
        result = self.publish()
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertEqual((self.home / "gate-token").read_text(), "")

    def test_exposed_token_file_is_refused_before_any_change(self):
        self.install_token(0o644)
        result = self.publish()
        self.assertEqual(result.returncode, 1)
        self.assertIn("mode 600", result.stderr)
        self.assertNotIn("fixture-token", result.stdout + result.stderr)
        self.assertEqual((self.target / "index.html").read_text(), "original site")

    def test_fallback_cron_authenticates_its_github_query(self):
        self.install_token()
        (self.home / "lumen-private" / ("ci-check-" + self.sha)).unlink()
        seen, sha = [], self.sha
        class Handler(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                seen.append(self.headers.get("Authorization"))
                body = json.dumps({"workflow_runs": [{"head_sha": sha, "status": "completed", "conclusion": "success",
                                                      "event": "push", "head_branch": "main"}]}).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(body)
            def log_message(self, *args):
                pass
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        env = {**self.env, "LUMEN_GITHUB_API": "http://127.0.0.1:%d" % server.server_port, "NO_PROXY": "127.0.0.1"}
        result = subprocess.run(["bash", str(ROOT / "scripts/o2switch-cron-publish.sh"), "--deploy"],
                                env=env, text=True, capture_output=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertEqual(seen, ["Bearer fixture-token"])
        self.assertEqual((self.target / ".lumen-release-sha").read_text().strip(), self.sha)

    def test_fallback_cron_retains_its_cooldown(self):
        result = subprocess.run(["bash", str(ROOT / "scripts/o2switch-cron-publish.sh"), "--deploy"],
                                env=self.env, text=True, capture_output=True, timeout=30)
        self.assertEqual(result.returncode, 75)
        self.assertIn("Waiting before retrying", result.stdout)
        self.assertEqual((self.target / "index.html").read_text(), "original site")


@unittest.skipUnless(os.name == "posix", "Firewall shell fixtures run on Linux CI")
class Firewall(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="lumen-firewall-test-")
        self.addCleanup(self.tmp.cleanup)
        self.folder = Path(self.tmp.name)
        curl = self.folder / "curl"
        curl.write_text('''#!/bin/bash
endpoint="${@: -1}"
case "$endpoint" in
 *api.ipify.org) echo 203.0.113.5;;
 */list) printf '%s' "$TEST_LIST";;
 *) echo "$endpoint" >> "$RUNNER_TEMP/requests"; printf '{"status":%s}' "${TEST_API_STATUS:-1}";;
esac
''')
        curl.chmod(0o755)
        self.env = {**os.environ, "RUNNER_TEMP": str(self.folder), "CPANEL_SERVER": "fixture.invalid",
                    "CPANEL_USERNAME": "fixture", "CPANEL_API_TOKEN": "fake-test-token",
                    "PATH": str(self.folder) + os.pathsep + os.environ["PATH"]}

    def invoke(self, mode):
        return subprocess.run(["bash", str(ROOT / "scripts/o2switch-runner-firewall.sh"), mode],
                              env=self.env, capture_output=True, text=True)

    def test_cleanup_preserves_existing_direction(self):
        self.env["TEST_LIST"] = json.dumps({"status": 1, "data": {"list": [
            {"address": "203.0.113.5", "direction": "in", "port": 22}]}})
        self.assertEqual(self.invoke("add").returncode, 0)
        self.assertEqual((self.folder / "lumen-firewall-created").read_text(), "203.0.113.5 out\n")
        self.assertEqual(self.invoke("remove").returncode, 0)
        requests = (self.folder / "requests").read_text()
        self.assertIn("direction=out", requests)
        self.assertNotIn("direction=in", requests)
        self.assertNotIn("remove_all", requests)

    def test_lost_add_response_still_retains_cleanup_intent(self):
        self.env.update(TEST_LIST='{"status":1,"data":{"list":[]}}', TEST_API_STATUS="0")
        self.assertNotEqual(self.invoke("add").returncode, 0)
        self.env["TEST_API_STATUS"] = "1"
        self.assertEqual(self.invoke("remove").returncode, 0)
        requests = (self.folder / "requests").read_text()
        self.assertIn("direction=in", requests)
        self.assertIn("direction=out", requests)

    def test_no_run_owned_exception_means_no_cleanup(self):
        self.assertEqual(self.invoke("remove").returncode, 0)
        self.assertFalse((self.folder / "requests").exists())


if __name__ == "__main__":
    unittest.main()
