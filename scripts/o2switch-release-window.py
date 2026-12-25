#!/usr/bin/env python3
"""#1498: at most one automatic web publication a day, from 05:05 (Europe/Paris).

Called every ten minutes by the o2switch cron (o2switch-deploy-monitor.sh). GitHub
schedules start hours late on this repository, so the window is held by the server.

* First call of the window: the head of main becomes the candidate of the day and stays
  the same until the next window, whatever is merged meanwhile.
* The candidate is published only with every existing gate green, through the existing
  publisher (lock, backup, public SHA and asset checks, restoration). Gates still running
  or a failed publication are tried again inside the window, a bounded number of times.
* Nothing is started outside the window. A late, missed or refused window keeps the
  current version, warns the owner once and waits for the next one.
* Without the private activation file, everything above runs as a simulation: the
  publisher prepares the release without touching the public files.

A public status (repository facts only: commits, results, times) feeds the cockpit.
Python 3.6+, standard library only.
"""
import fcntl
import json
import os
import re
import subprocess
import sys
import time

START = 5 * 60 + 5
END = 6 * 60 + 30
MAX_PUBLISH_ATTEMPTS = 3
GATES_EVERY = 20 * 60
SHA = re.compile(r"\A[0-9a-f]{40}\Z")
# Results that close the window of the day.
CLOSED = ("published", "unchanged", "gates_failed", "publish_failed", "postponed", "missed", "stopped")
# The current version stays although something was expected.
ALERTS = {
    "gates_failed": "le candidat a un contrôle en échec",
    "publish_failed": "la publication a échoué, la version précédente a été restaurée",
    "postponed": "les contrôles n'étaient pas terminés ou pas lisibles avant la fin de la fenêtre",
    "missed": "aucun passage du cron pendant la fenêtre",
}

# Explicit rule rather than the server's zone: CET, CEST from the last Sunday of March to
# the last Sunday of October.
os.environ["TZ"] = "CET-1CEST,M3.5.0,M10.5.0/3"
time.tzset()


def paris(now):
    """Paris day and minutes since midnight."""
    t = time.localtime(now)
    return time.strftime("%Y-%m-%d", t), t.tm_hour * 60 + t.tm_min


def next_window(now):
    t = time.localtime(now)
    for days in (0, 1):
        at = time.mktime((t.tm_year, t.tm_mon, t.tm_mday + days, START // 60, START % 60, 0, 0, 0, -1))
        if at > now:
            return int(at)
    return None


def iso(epoch):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(epoch)) if epoch else None


def decide(state, now, head, deployed, mode):
    """What this call does: ('idle'|'close'|'attempt', result or None). Pure."""
    day, minute = paris(now)
    today = state.get("day") == day
    if today and state.get("result") in CLOSED:
        return "idle", None
    if minute < START:
        return "idle", None
    if mode == "stopped":
        return "close", "stopped"
    if minute >= END:
        if today:
            # A window opened and nothing closed it: gates pending, or publisher retries.
            return "close", "publish_failed" if state.get("attempts") else "postponed"
        if not state.get("day"):
            return "idle", None  # installed today, after the window: nothing was missed
        return "close", "unchanged" if head and head == deployed else "missed"
    if not today and not head:
        return "attempt", "fetch"
    if (state.get("sha") if today else head) == deployed:
        return "close", "unchanged"
    if today and state.get("attempts", 0) >= MAX_PUBLISH_ATTEMPTS:
        return "close", "publish_failed"
    return "attempt", None


class Window:
    def __init__(self, home, now):
        self.home, self.now = home, now
        self.source = os.path.join(home, "lumen-staging")
        self.target = os.path.join(home, "lumen.nopuna.fr")
        self.private = os.path.join(home, "lumen-private")
        self.state_path = os.path.join(self.private, "release-window.json")
        if not os.path.isdir(self.private):
            os.makedirs(self.private, 0o700)
        try:
            with open(self.state_path) as f:
                self.state = json.load(f)
            if not isinstance(self.state, dict):
                raise ValueError
        except (OSError, ValueError):
            self.state = {}

    # ---- facts -------------------------------------------------------------------
    @property
    def mode(self):
        if os.path.exists(os.path.join(self.private, "release-stop")):
            return "stopped"
        return "daily" if os.path.exists(os.path.join(self.private, "daily-release")) else "simulation"

    def run(self, args, timeout=60):
        try:
            p = subprocess.Popen(args, cwd=self.source, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                 stderr=subprocess.STDOUT, encoding="utf-8", errors="replace")
            try:
                out, _ = p.communicate(timeout=timeout)
            except subprocess.TimeoutExpired:
                p.terminate()
                p.communicate()
                return 124, "timeout"
            return p.returncode, out
        except OSError as error:
            return 127, type(error).__name__

    def git(self, *args):
        code, out = self.run(["git"] + list(args))
        return out.strip() if code == 0 else None

    def head(self):
        """The head of main, only when GitHub really answered."""
        if self.run(["git", "fetch", "--quiet", "origin", "main"])[0] != 0:
            return None
        sha = self.git("rev-parse", "FETCH_HEAD")
        return sha if sha and SHA.match(sha) else None

    def deployed(self):
        try:
            with open(os.path.join(self.target, ".lumen-release-sha")) as f:
                sha = f.read().strip()
            return sha if SHA.match(sha) else None
        except OSError:
            return None

    def token(self):
        """The optional private read-only token, never printed (#742)."""
        path = os.path.join(self.home, ".config/lumen/github-token")
        try:
            if os.path.islink(path) or os.stat(path).st_mode & 0o777 != 0o600:
                return None
            with open(path) as f:
                return f.read().strip() or None
        except OSError:
            return None

    def gates(self, sha):
        """passed, pending, failed or unreadable (GitHub did not answer: never a verdict)."""
        token = self.token()
        if token and not os.environ.get("GH_TOKEN"):
            os.environ["GH_TOKEN"] = token
        code, out = self.run([sys.executable, "-B", os.path.join(self.source, "scripts/o2switch-ci-status.py"), sha], 180)
        if code == 0:
            return "passed"
        if code == 75:
            return "pending"
        return "unreadable" if code in (124, 127) or "Cannot verify release gates" in out else "failed"

    # ---- effects -----------------------------------------------------------------
    def save(self):
        tmp = self.state_path + ".tmp"
        with open(tmp, "w") as f:
            json.dump(self.state, f)
        os.replace(tmp, self.state_path)

    def alert(self, result, sha):
        notifier = os.path.join(self.home, "nopuna-staging/scripts/o2switch-notify.php")
        message = ("Lumen : pas de publication web aujourd'hui, " + ALERTS[result] + ".\n"
                   "Version en place : " + (self.deployed() or "inconnue") + "\n"
                   "Candidat : " + (sha or "inconnu") + "\n"
                   "Prochaine fenêtre : demain à 05h05. Pour une urgence : Actions > Deploy Lumen to o2switch.\n")
        if not os.path.isfile(notifier):
            print("WARNING: notifier unavailable")
            return
        try:
            p = subprocess.Popen(["php", notifier, "[Lumen] Publication quotidienne reportée"], stdin=subprocess.PIPE,
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            p.communicate(message.encode("utf-8"), timeout=60)
            if p.returncode:
                print("WARNING: alert failed")
        except (OSError, subprocess.TimeoutExpired):
            print("WARNING: alert failed")

    def close(self, result, sha, mode):
        simulated = mode == "simulation"
        self.state["result"] = result
        self.state["last"] = {"day": self.state["day"], "sha": sha, "result": result, "at": iso(self.now), "simulated": simulated}
        self.save()
        print("Window %s closed: %s %s%s" % (self.state["day"], result, sha or "-", " (simulation)" if simulated else ""))
        if result in ALERTS and mode == "daily":
            self.alert(result, sha)

    def attempt(self, mode):
        sha = self.state["sha"]
        verdict = self.gates(sha)
        self.state["gates"] = {"sha": sha, "state": verdict, "at": self.now}
        self.save()
        if verdict == "failed":
            return self.close("gates_failed", sha, mode)
        if verdict != "passed":
            print("Candidate %s: gates %s, next call will retry" % (sha, verdict))
            return None
        publisher = os.path.join(self.source, "scripts/o2switch-cron-publish.sh")
        code, out = self.run(["/bin/bash", publisher, "--dry-run" if mode == "simulation" else "--deploy", sha], 900)
        print(out.strip().encode("ascii", "replace").decode())
        if code == 0 and (mode == "simulation" or self.deployed() == sha):
            return self.close("published", sha, mode)
        self.state["attempts"] = self.state.get("attempts", 0) + 1
        self.save()
        if self.state["attempts"] >= MAX_PUBLISH_ATTEMPTS:
            return self.close("publish_failed", sha, mode)
        print("Publication attempt %d failed (code %s)" % (self.state["attempts"], code))
        return None

    # ---- one call ----------------------------------------------------------------
    def tick(self):
        mode, head, deployed = self.mode, self.head(), self.deployed()
        # A simulated day never uses up the day of the activation, and conversely.
        if self.state.get("result") == "published" and self.state.get("last", {}).get("simulated") and mode == "daily" \
                and paris(self.now)[1] < END:
            self.state = {"last": self.state.get("last"), "gates": self.state.get("gates")}
        action, result = decide(self.state, self.now, head, deployed, mode)
        if action != "idle":
            day = paris(self.now)[0]
            if result == "fetch":
                print("GitHub unreachable: the candidate is not chosen yet")
            elif self.state.get("day") != day:
                self.state.update(day=day, sha=head, result=None, attempts=0)
                self.save()
            if action == "close":
                self.close(result, self.state.get("sha"), mode)
            elif result != "fetch":
                self.attempt(mode)
        self.publish_status(head)
        return 0

    def publish_status(self, head):
        """What the cockpit shows, next to build-info.json. Never fails the window."""
        try:
            deployed = self.deployed()
            head = head or self.state.get("head")
            self.state["head"] = head
            known = self.state.get("gates") or {}
            if head and head != deployed and (known.get("sha") != head or known.get("state") in ("pending", "unreadable")
                                             and self.now - known.get("at", 0) >= GATES_EVERY):
                known = {"sha": head, "state": self.gates(head), "at": self.now}
                self.state["gates"] = known
            self.save()
            changes, total = [], 0
            if head and deployed and head != deployed:
                log = self.git("log", "--first-parent", "--format=%H%x09%s", deployed + ".." + head) or ""
                lines = [line.split("\t", 1) for line in log.split("\n") if "\t" in line]
                total = len(lines)
                changes = [{"sha": sha, "title": title[:160]} for sha, title in lines[:50]]
            try:
                at = os.stat(os.path.join(self.target, ".lumen-release-sha")).st_mtime
            except OSError:
                at = None
            status = {
                "v": 1, "checkedAt": iso(self.now), "mode": self.mode,
                "window": {"start": "05:05", "end": "06:30", "timeZone": "Europe/Paris", "next": iso(next_window(self.now))},
                "production": {"sha": deployed, "at": iso(at)},
                "candidate": {"sha": head, "gates": "deployed" if head and head == deployed
                              else known.get("state") if known.get("sha") == head else None,
                              "count": total, "changes": changes},
                "last": self.state.get("last"),
            }
            path = os.path.join(self.target, "release-status.json")
            if os.path.isdir(self.target) and not os.path.islink(path):
                tmp = path + ".tmp"
                with open(tmp, "w") as f:
                    json.dump(status, f, ensure_ascii=True)
                os.chmod(tmp, 0o644)
                os.replace(tmp, path)
        except Exception as error:  # noqa: B902 - a display file must never stop a publication
            print("WARNING: status not written: " + type(error).__name__)


def main():
    home = os.environ["HOME"]
    now = int(os.environ.get("LUMEN_TEST_NOW") or time.time())
    lock = open(os.path.join(home, ".lumen-release-window.lock"), "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        print("Another window call is running")
        return 0
    return Window(home, now).tick()


if __name__ == "__main__":
    sys.exit(main())
