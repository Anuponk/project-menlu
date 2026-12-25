#!/usr/bin/env python3
"""#1498: did the daily window publish what it had to? Exit 1 only for a missed publication
or a public version that is not on main; every doubt is a warning. Publishes nothing."""
import datetime
import json
import subprocess
import sys
import urllib.request
from zoneinfo import ZoneInfo

PARIS = ZoneInfo("Europe/Paris")
PUBLIC = "https://lumen.nopuna.fr/"
# The window opens at 05:05 and closes at 06:30; a publication started then may still run.
OPENING, SETTLED = datetime.time(5, 5), datetime.time(6, 45)


def git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True)


def candidate(now, log):
    """The head of main when the last settled window opened. log: [(sha, commit epoch)], newest first."""
    local = now.astimezone(PARIS)
    day = local.date() if local.time() >= SETTLED else local.date() - datetime.timedelta(days=1)
    opening = datetime.datetime.combine(day, OPENING, PARIS).timestamp()
    return next((sha for sha, at in log if at <= opening), None)


def verdict(public, expected, contains, gates, last):
    """(level, message); contains(a, b): commit a is in the history of b."""
    if not public:
        return "warning", "public version unreadable from this runner (hosting filter or outage)"
    if not expected:
        return "warning", "history too short to know the candidate of the window"
    if contains(expected, public):
        return "ok", "the window candidate %s is public" % expected[:7]
    if not contains(public, "HEAD"):
        return "error", "the public version %s is not on main" % public[:7]
    if (last or {}).get("result") == "stopped":
        return "warning", "the daily window is stopped on the server"
    code = gates(expected)
    if code != 0:
        return "warning", "candidate %s kept back: its gates are not green" % expected[:7]
    return "error", "missed publication: %s was ready, %s is still public" % (expected[:7], public[:7])


def read(name):
    try:
        request = urllib.request.Request(PUBLIC + name, headers={"User-Agent": "lumen-release", "Cache-Control": "no-cache"})
        with urllib.request.urlopen(request, timeout=20) as response:
            value = json.load(response)
            return value if isinstance(value, dict) else {}
    except Exception:
        return {}


def main():
    log = [(line.split()[0], int(line.split()[1])) for line in
           git("log", "--first-parent", "--format=%H %ct", "HEAD").stdout.splitlines()]
    level, message = verdict(
        read("build-info.json").get("sha"), candidate(datetime.datetime.now(datetime.timezone.utc), log),
        lambda a, b: git("merge-base", "--is-ancestor", a, b).returncode == 0,
        lambda sha: subprocess.run([sys.executable, "-B", "scripts/o2switch-ci-status.py", sha]).returncode,
        read("release-status.json").get("last"))
    print(message if level == "ok" else "::%s::%s" % (level, message))
    return 1 if level == "error" else 0


if __name__ == "__main__":
    sys.exit(main())
