#!/usr/bin/env python3
"""#1462: may this older release go back online? Reads git and release-compatibility.json only.

Usage: release-rollback-check.py CURRENT_SHA TARGET_SHA   (from a checkout of main)
Exit 0: compatible. Exit 3: not proven, an operator must decide. Exit 4: known break, refused.
It never publishes, never touches the database, and no migration is ever undone."""
import json
import pathlib
import re
import subprocess
import sys

SHA = re.compile(r"[0-9a-f]{40}")
ROOT = pathlib.Path(__file__).resolve().parent.parent
COMPATIBLE, UNPROVEN, BREAK = 0, 3, 4


def git(*args):
    return subprocess.run(["git", *args], stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True, cwd=str(ROOT))


def contains(older, newer):
    """older is newer, or in its history. An unknown commit is contained nowhere."""
    return git("merge-base", "--is-ancestor", older, newer).returncode == 0


def changed_migrations(target, current):
    answer = git("diff", "--name-only", "--no-renames", target, current, "--", "supabase/migrations")
    if answer.returncode:
        return None
    return sorted(line.rsplit("/", 1)[-1] for line in answer.stdout.splitlines() if line.endswith(".sql"))


def verdict(current, target, table, contains=contains, changed=changed_migrations):
    """(exit code, reasons)"""
    if not (SHA.fullmatch(current or "") and SHA.fullmatch(target or "")):
        return UNPROVEN, ["SHA invalide ou version en ligne inconnue"]
    if current == target:
        return COMPATIBLE, ["cette version est déjà en ligne"]
    if not contains(target, current):
        return UNPROVEN, ["la version demandée n'est pas une version antérieure de celle en ligne"]
    for known in table["known_breaks"]:
        if not contains(known["before"], target):
            return BREAK, ["#%s : %s" % (known["issue"], known["why"])]
    if not contains(table["audited_since"], target):
        return UNPROVEN, ["antérieure à la première version vérifiée (%s)" % table["audited_since"][:7]]
    names = changed(target, current)
    if names is None:
        return UNPROVEN, ["migrations illisibles"]
    code, reasons = COMPATIBLE, []
    for name in names:
        entry = table["migrations"].get(name) or {}
        state = entry.get("older_client")
        if state == "breaks":
            code = BREAK
            reasons.append("%s : %s" % (name, entry["why"]))
        elif state != "works":
            code = max(code, UNPROVEN)
            reasons.append("%s : effet sur un client plus ancien non vérifié" % name)
    return code, reasons or ["%d migration(s) entre les deux, compatibles" % len(names)]


def main(argv):
    if len(argv) != 2:
        print(__doc__, file=sys.stderr)
        return UNPROVEN
    try:
        table = json.loads((ROOT / "scripts/release-compatibility.json").read_text(encoding="utf-8"))
        code, reasons = verdict(argv[0], argv[1], table)
    except (OSError, ValueError, KeyError) as error:
        code, reasons = UNPROVEN, ["contrôle impossible : %s" % type(error).__name__]
    print({COMPATIBLE: "Retour compatible", UNPROVEN: "Retour non prouvé", BREAK: "Retour refusé"}[code]
          + " · " + " · ".join(reasons))
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
