#!/usr/bin/env python3
"""#1498: the daily publication window, on disposable repositories and a fake clock."""
import calendar
import datetime
import importlib.util
import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "scripts/o2switch-release-window.py"
spec = importlib.util.spec_from_file_location("window", SCRIPT)
window = importlib.util.module_from_spec(spec)
spec.loader.exec_module(window)

spec = importlib.util.spec_from_file_location("watch", ROOT / "scripts/release-window-watch.py")
watch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(watch)

A, B, C = "a" * 40, "b" * 40, "c" * 40


def utc(text):
    return calendar.timegm(tuple(int(x) for x in text.replace("T", "-").replace(":", "-").split("-")) + (0,))


class Rules(unittest.TestCase):
    def test_paris_time_across_both_clock_changes(self):
        # Winter 04:05 UTC, summer 03:05 UTC; the last Sundays of March and October included.
        for at, day in (("2026-12-26T04:05", "2026-12-26"), ("2027-07-01T03:05", "2027-07-01"),
                        ("2027-03-27T04:05", "2027-03-27"), ("2027-03-28T03:05", "2027-03-28"),
                        ("2027-10-30T03:05", "2027-10-30"), ("2027-10-31T04:05", "2027-10-31")):
            with self.subTest(at=at):
                self.assertEqual(window.paris(utc(at)), (day, window.START))
                self.assertEqual(window.next_window(utc(at) - 60), utc(at))
        self.assertEqual(window.next_window(utc("2027-03-27T04:05")), utc("2027-03-28T03:05"))
        self.assertEqual(window.next_window(utc("2026-12-31T04:05")), utc("2027-01-01T04:05"))

    def test_nothing_starts_outside_the_window(self):
        for at in ("2026-12-26T00:00", "2026-12-26T04:04"):
            self.assertEqual(window.decide({}, utc(at), B, A, "daily"), ("idle", None))
        before = {"day": "2026-12-25", "result": "unchanged"}
        for at in ("2026-12-26T05:30", "2026-12-26T14:00"):
            self.assertEqual(window.decide(before, utc(at), B, A, "daily"), ("close", "missed"), "a late cron never publishes")
            self.assertEqual(window.decide(before, utc(at), A, A, "daily"), ("close", "unchanged"))
            self.assertEqual(window.decide({}, utc(at), B, A, "daily"), ("idle", None), "installed after the window")
        opened = {"day": "2026-12-26", "sha": B, "attempts": 0}
        self.assertEqual(window.decide(opened, utc("2026-12-26T05:30"), B, A, "daily"), ("close", "postponed"))
        self.assertEqual(window.decide(dict(opened, attempts=1), utc("2026-12-26T05:30"), B, A, "daily"), ("close", "publish_failed"))

    def test_a_closed_day_stays_closed(self):
        for result in window.CLOSED:
            state = {"day": "2026-12-26", "sha": B, "result": result}
            self.assertEqual(window.decide(state, utc("2026-12-26T04:35"), C, A, "daily"), ("idle", None))
            self.assertEqual(window.decide(state, utc("2026-12-27T04:05"), C, A, "daily"), ("attempt", None))

    def test_emergency_stop(self):
        self.assertEqual(window.decide({}, utc("2026-12-26T04:05"), B, A, "stopped"), ("close", "stopped"))


class Server(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="lumen-window-test-")
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        self.main = self.home / "github"
        self.env = dict(os.environ, HOME=str(self.home), GIT_CONFIG_NOSYSTEM="1", LC_ALL="C")
        self.env.pop("GH_TOKEN", None)
        self.main.mkdir()
        self.git("init", "-q", "-b", "main")
        self.git("config", "user.name", "Isolated fixture")
        self.git("config", "user.email", "fixture@example.invalid")
        (self.main / "scripts").mkdir()
        (self.main / "scripts/o2switch-release-window.py").write_bytes(SCRIPT.read_bytes())
        # Network boundary and publisher are stubs: gates per commit, published commits listed.
        (self.main / "scripts/o2switch-ci-status.py").write_text(
            "import json,os,sys\nh=os.environ['HOME'];v=json.load(open(h+'/gates')).get(sys.argv[1],0)\n"
            "open(h+'/asked','a').write(sys.argv[1]+'\\n')\n"
            "if v=='net':print('Cannot verify release gates: URLError',file=sys.stderr);sys.exit(1)\nsys.exit(v)\n")
        (self.main / "scripts/o2switch-cron-publish.sh").write_text(
            'echo "$1 $2" >> "$HOME/published"; [ -f "$HOME/broken" ] && exit 1\n'
            '[ -f "$HOME/merge-now" ] && (cd "$HOME/github" && git commit -q --allow-empty -m "merged meanwhile")\n'
            '[ "$1" = --deploy ] && echo "$2" > "$HOME/lumen.nopuna.fr/.lumen-release-sha"; exit 0\n')
        self.first = self.merge("feat(#1): premier (#10)")
        subprocess.check_call(["git", "clone", "-q", str(self.main), str(self.home / "lumen-staging")], env=self.env)
        self.target = self.home / "lumen.nopuna.fr"
        self.target.mkdir()
        (self.target / ".lumen-release-sha").write_text(self.first + "\n")
        (self.home / "lumen-private").mkdir()
        (self.home / "lumen-private/daily-release").touch()
        notifier = self.home / "nopuna-staging/scripts/o2switch-notify.php"
        notifier.parent.mkdir(parents=True)
        notifier.touch()
        php = self.home / "bin/php"
        php.parent.mkdir()
        php.write_text('#!/bin/sh\n{ echo "== $2"; cat; } >> "$HOME/mail"\n')
        php.chmod(0o755)
        self.env["PATH"] = str(php.parent) + os.pathsep + self.env["PATH"]
        self.gates()

    def git(self, *args):
        return subprocess.check_output(["git"] + list(args), cwd=str(self.main), env=self.env, text=True)

    def merge(self, title):
        self.git("add", ".")
        self.git("commit", "-q", "--allow-empty", "-m", title)
        return self.git("rev-parse", "HEAD").strip()

    def gates(self, **values):
        (self.home / "gates").write_text(json.dumps({k[1:]: v for k, v in values.items()}))

    def tick(self, at):
        r = subprocess.run(["bash", str(ROOT / "scripts/o2switch-deploy-monitor.sh")], env=dict(self.env, LUMEN_TEST_NOW=str(utc(at))),
                           text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertNotIn("WARNING", r.stdout)
        return r.stdout

    def read(self, name):
        path = self.home / name
        return path.read_text().splitlines() if path.exists() else []

    def status(self):
        return json.loads((self.target / "release-status.json").read_text())

    def live(self):
        return (self.target / ".lumen-release-sha").read_text().strip()

    def test_three_merges_make_one_publication_at_the_next_window(self):
        shas = [self.merge("feat(#%d): lot é %d (#%d)" % (n, n, n + 100)) for n in (2, 3, 4)]
        for at in ("2026-12-25T10:00", "2026-12-25T18:00", "2026-12-26T03:55"):
            self.tick(at)
        self.assertEqual(self.read("published"), [], "no publication on merge")
        waiting = self.status()
        self.assertEqual((waiting["candidate"]["sha"], waiting["candidate"]["gates"], waiting["candidate"]["count"]), (shas[2], "passed", 3))
        self.assertEqual([c["title"] for c in waiting["candidate"]["changes"]][0], "feat(#4): lot é 4 (#104)")
        self.assertEqual(waiting["window"]["next"], "2026-12-26T04:05:00Z")
        for at in ("2026-12-26T04:05", "2026-12-26T04:15", "2026-12-26T05:35", "2026-12-26T12:00"):
            self.tick(at)
        self.assertEqual(self.read("published"), ["--deploy " + shas[2]], "everything at once, once")
        after = self.status()
        self.assertEqual((after["production"]["sha"], after["candidate"]["gates"], after["candidate"]["count"]), (shas[2], "deployed", 0))
        self.assertEqual((after["last"]["result"], after["last"]["sha"], after["last"]["simulated"]), ("published", shas[2], False))
        self.assertEqual(self.read("mail"), [], "no message for a success")
        self.assertEqual((self.target / "release-status.json").stat().st_mode & 0o777, 0o644)

    def test_no_change_no_publication(self):
        self.tick("2026-12-26T04:05")
        self.assertEqual((self.read("published"), self.read("mail"), self.read("asked")), ([], [], []))
        self.assertEqual(self.status()["last"]["result"], "unchanged")

    def test_failed_gate_keeps_production_and_warns_once(self):
        good = self.merge("feat: vert (#11)")
        red = self.merge("feat: rouge (#12)")
        self.gates(**{"_" + red: 1})
        for at in ("2026-12-26T04:05", "2026-12-26T04:15", "2026-12-26T06:00"):
            self.tick(at)
        self.assertEqual((self.live(), self.read("published")), (self.first, []), "never an older green commit instead")
        self.assertNotIn(good, self.read("asked"))
        self.assertEqual(sum(line.startswith("==") for line in self.read("mail")), 1)
        self.assertIn(red, "\n".join(self.read("mail")))

    def test_pending_gates_are_awaited_inside_the_window_only(self):
        sha = self.merge("feat: en cours (#13)")
        self.gates(**{"_" + sha: 75})
        self.tick("2026-12-26T04:05")
        self.assertEqual((self.read("published"), self.read("mail")), ([], []))
        self.gates()
        self.tick("2026-12-26T04:25")
        self.assertEqual(self.live(), sha)
        late = self.merge("feat: trop tard (#14)")
        self.gates(**{"_" + late: "net"})
        for at in ("2026-12-27T04:05", "2026-12-27T05:25"):
            self.tick(at)
        self.gates()
        self.tick("2026-12-27T05:35")
        self.assertEqual(self.live(), sha, "green after the window: tomorrow")
        self.assertEqual(self.status()["last"]["result"], "postponed", "an unreadable answer is no verdict")
        self.tick("2026-12-28T04:05")
        self.assertEqual(self.live(), late)

    def test_merges_during_the_window_wait_for_the_next_one(self):
        frozen = self.merge("feat: choisi (#15)")
        self.gates(**{"_" + frozen: 75})
        self.tick("2026-12-26T04:05")
        newer = self.merge("feat: suivant (#16)")
        self.gates()
        (self.home / "merge-now").touch()
        self.tick("2026-12-26T04:15")
        self.assertEqual(self.live(), frozen)
        self.tick("2026-12-26T04:25")
        self.assertEqual(self.read("published"), ["--deploy " + frozen])
        self.assertNotIn(newer, self.live())
        self.assertEqual(self.status()["candidate"]["count"], 2)

    def test_hosting_failure_is_retried_three_times_then_reported(self):
        sha = self.merge("feat: panne (#17)")
        (self.home / "broken").touch()
        for minute in (5, 15, 25, 35, 45):
            self.tick("2026-12-26T04:%02d" % minute)
        self.assertEqual(self.read("published"), ["--deploy " + sha] * 3)
        self.assertEqual(self.live(), self.first)
        self.assertEqual(sum(line.startswith("==") for line in self.read("mail")), 1)
        (self.home / "broken").unlink()
        self.tick("2026-12-27T04:05")
        self.assertEqual(self.live(), sha)

    def test_missed_window_never_publishes_during_the_day(self):
        self.tick("2026-12-25T04:05")
        self.merge("feat: serveur arrêté (#18)")
        self.tick("2026-12-26T09:00")
        self.tick("2026-12-26T09:10")
        self.assertEqual((self.live(), self.read("published")), (self.first, []))
        self.assertEqual(self.status()["last"]["result"], "missed")
        self.assertEqual(sum(line.startswith("==") for line in self.read("mail")), 1)

    def test_manual_publication_of_the_same_commit_is_not_repeated(self):
        sha = self.merge("fix: urgence (#19)")
        (self.target / ".lumen-release-sha").write_text(sha + "\n")
        self.tick("2026-12-26T04:05")
        self.assertEqual((self.read("published"), self.status()["last"]["result"]), ([], "unchanged"))

    def test_stop_and_simulation_never_touch_the_site(self):
        sha = self.merge("feat: attente (#20)")
        stop = self.home / "lumen-private/release-stop"
        stop.touch()
        self.tick("2026-12-26T04:05")
        self.assertEqual((self.live(), self.read("published"), self.status()["mode"]), (self.first, [], "stopped"))
        stop.unlink()
        flag = self.home / "lumen-private/daily-release"
        flag.unlink()
        self.assertIn("(simulation)", self.tick("2026-12-27T04:05"))
        self.assertEqual((self.live(), self.read("published")), (self.first, ["--dry-run " + sha]))
        self.assertEqual((self.status()["mode"], self.status()["last"]["simulated"]), ("simulation", True))
        self.assertEqual(self.read("mail"), [])
        # Activated later the same day: the next publication is still the next window.
        flag.touch()
        self.tick("2026-12-27T10:00")
        self.assertEqual((self.live(), self.read("mail")), (self.first, []))
        self.tick("2026-12-28T04:05")
        self.assertEqual(self.live(), sha)

    def test_unreachable_github_chooses_no_candidate(self):
        sha = self.merge("feat: réseau (#21)")
        moved = self.home / "github-down"
        self.main.rename(moved)
        self.tick("2026-12-26T04:05")
        moved.rename(self.main)
        self.tick("2026-12-26T04:15")
        self.assertEqual(self.live(), sha)


class Watch(unittest.TestCase):
    def test_candidate_is_the_head_of_main_when_the_last_settled_window_opened(self):
        log = [(C, utc("2026-12-26T04:10")), (B, utc("2026-12-25T20:00")), (A, utc("2026-12-24T20:00"))]
        at = lambda text: datetime.datetime.fromtimestamp(utc(text), datetime.timezone.utc)
        self.assertEqual(watch.candidate(at("2026-12-26T11:00"), log), B, "merged during the window: not this one")
        self.assertEqual(watch.candidate(at("2026-12-26T04:30"), log), A, "today's window is not settled")
        self.assertEqual(watch.candidate(at("2026-12-27T11:00"), log), C)
        self.assertIsNone(watch.candidate(at("2026-12-20T11:00"), log))

    def test_only_a_missed_publication_or_a_foreign_version_fails(self):
        order = [A, B, C]
        inside = lambda a, b: b == "HEAD" and a in order or a in order and b in order and order.index(a) <= order.index(b)
        level = lambda public, expected, gate=0, last=None: watch.verdict(public, expected, inside, lambda sha: gate, last)[0]
        self.assertEqual(level(B, B), "ok")
        self.assertEqual(level(C, B), "ok", "a later manual publication")
        self.assertEqual(level(A, B), "error")
        self.assertEqual(level(A, B, gate=1), "warning")
        self.assertEqual(level(A, B, last={"result": "stopped"}), "warning")
        self.assertEqual(level("f" * 40, B), "error")
        self.assertEqual(level(None, B), "warning", "a filtered runner proves nothing")

    def test_workflows(self):
        deploy = (ROOT / ".github/workflows/deploy-o2switch.yml").read_text()
        self.assertIn("github.event_name == 'workflow_run' && vars.LUMEN_DAILY_RELEASE != '1' &&", deploy)
        self.assertNotIn("schedule:", deploy, "a late GitHub schedule must never publish")
        self.assertIn("required: true", deploy)
        self.assertNotIn("inputs.reason }}\"", deploy, "the reason reaches the shell through the environment only")
        self.assertNotIn("secrets.", (ROOT / ".github/workflows/release-window-watch.yml").read_text())


if __name__ == "__main__":
    unittest.main()
