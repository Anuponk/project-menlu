#!/usr/bin/env python3
"""#1474: rebuild a Lumen database from nothing, or from an earlier commit, then destroy it.

It replays, in order, the steps of the `ledger-sql` job (the reference rebuild, #1441) on its
OWN PostgreSQL server: a temporary folder, a free local port, invented data. There is no option
to aim at another server, and any PostgreSQL variable of the environment is dropped first.

  python3 scripts/migration-recipe.py                    from nothing, then the client contracts
  python3 scripts/migration-recipe.py --from <commit>    that commit's database, then every
                                                         migration added since, applied twice
  python3 scripts/migration-recipe.py --step '#1458'     stop after the step of that name
  ... --keep                                             leave the server running and say how to
                                                         reach it and stop it

A failing step prints its name and its error; nothing is left behind (unless --keep).
"""
import argparse, os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time
import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
PASSWORD = 'isolated-test-only'
JOB = '.github/workflows/canonical-ledger.yml'


def clean_environment(port):
    env = {k: v for k, v in os.environ.items() if not k.startswith(('PG', 'SUPABASE', 'DATABASE_URL', 'POSTGRES'))}
    env.update(PGHOST='127.0.0.1', PGPORT=str(port), PGPASSWORD=PASSWORD, LUMEN_SQL_FIXTURE='1')
    return env


# Only loopback addresses on the private server port selected by this recipe.
LOCAL_HOSTS = {'localhost', '127.0.0.1', '::1', '[::1]'}
HOST_FORMS = re.compile(
    r"(?:(?<!\S)-h\s*|--host[= ]\s*|\bhost(?:addr)?\s*=\s*|\bPGHOST(?:ADDR)?=)"
    r"(\"[^\"]*\"|'[^']*'|\[[^\]\s]*\]|[^\s'\";&|)]*)")
# The reference ledger uses neither connection URIs, service definitions nor port
# overrides. Refuse them entirely, even when they appear to point to localhost:
# a query parameter or alternate port/socket can name a different server.
CONNECTION_OVERRIDE = re.compile(
    r"postgres(?:ql)?://|\b(?:PGPORT|PGSERVICE(?:FILE)?|PGSYSCONFDIR|port|service|servicefile)\s*="
    r"|(?<!\S)--port(?:[=\s]|$)", re.IGNORECASE)
SQL_COMMAND = re.compile(r"(?<![\w.-])(?:psql|createdb|dropdb|pg_dump|pg_restore|pg_isready)\b")
SQL_PORT_FLAG = re.compile(r"(?<!\S)-p(?:\s*[^\s;&|]+|$)")


def foreign_host(text):
    """The first unsafe connection selector, or None."""
    override = CONNECTION_OVERRIDE.search(text)
    if override:
        return 'connection override'
    # Scope the short port option to PostgreSQL commands so node -p remains valid.
    normalized = text.replace('\\\n', ' ')
    for line in normalized.splitlines():
        if SQL_COMMAND.search(line) and SQL_PORT_FLAG.search(line):
            return 'port override'
    for match in HOST_FORMS.finditer(text):
        host = match.group(1).strip('"\'')
        if host not in LOCAL_HOSTS:
            return host or '(empty)'
    return None


def refuse_foreign_targets(steps):
    """Reject alternate servers, ports, services and sockets before replay."""
    for step in steps:
        texts = [step.get('run', '')] + [f'{k}={v}' for k, v in (step.get('env') or {}).items()]
        for text in texts:
            host = foreign_host(text)
            if host:
                raise SystemExit(f'refused: step "{step.get("name")}" contains an unsafe PostgreSQL target')


class Server:
    def __init__(self):
        self.folder = pathlib.Path(tempfile.mkdtemp(prefix='lumen-recette-'))
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            self.port = s.getsockname()[1]
        bins = sorted(pathlib.Path('/usr/lib/postgresql').glob('*/bin/initdb'))
        self.bin = bins[-1].parent if bins else pathlib.Path(shutil.which('initdb') or 'initdb').parent

    def _as_postgres(self, *command):
        # PostgreSQL refuses to run as root.
        prefix = ['runuser', '-u', 'postgres', '--'] if os.getuid() == 0 else []
        return subprocess.run(prefix + [str(c) for c in command], check=True, capture_output=True, text=True, cwd='/tmp')

    def start(self):
        (self.folder / 'pw').write_text(PASSWORD)
        if os.getuid() == 0:
            shutil.chown(self.folder, 'postgres')
            shutil.chown(self.folder / 'pw', 'postgres')
        self._as_postgres(self.bin / 'initdb', '-D', self.folder / 'data', '-U', 'postgres', '--auth=scram-sha-256', f'--pwfile={self.folder}/pw', '-E', 'UTF8', '--locale=C.UTF-8')
        self._as_postgres(self.bin / 'pg_ctl', '-D', self.folder / 'data', '-w', '-l', self.folder / 'log',
                          '-o', f'-p {self.port} -c listen_addresses=localhost -c unix_socket_directories= -c fsync=off -c synchronous_commit=off', 'start')

    def destroy(self):
        try:
            self._as_postgres(self.bin / 'pg_ctl', '-D', self.folder / 'data', '-m', 'immediate', 'stop')
        except subprocess.CalledProcessError:
            pass
        shutil.rmtree(self.folder, ignore_errors=True)


def run(command, env, cwd, name):
    result = subprocess.run(['bash', '-e', '-o', 'pipefail', '-c', command], cwd=cwd, env=env, capture_output=True, text=True)
    if result.returncode:
        lines = (result.stdout + result.stderr).splitlines()
        wrong = [l for l in lines if re.search(r'ERROR|Error|assert|CONTEXT|failed', l)] or lines
        raise RuntimeError(f'{name}\n   ' + '\n   '.join(l[:400] for l in wrong[-12:]))


def replay(tree, env, until=None):
    steps = yaml.safe_load((tree / JOB).read_text())['jobs']['ledger-sql']['steps']
    refuse_foreign_targets(steps)
    played = 0
    for step in steps:
        if 'run' not in step or re.fullmatch(r'\s*(sudo )?(npm (ci|install)|apt-get)[^\n]*\s*', step['run']):
            continue
        extra = {k: str(v) for k, v in (step.get('env') or {}).items() if '${{' not in str(v) and not k.startswith('PG')}
        run(step['run'], {**env, **extra}, tree, step.get('name', 'étape'))
        played += 1
        if until and until in step.get('name', ''):
            return played
    if until:
        raise SystemExit(f'no step named {until}')
    return played


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--from', dest='base', metavar='COMMIT')
    parser.add_argument('--step')
    parser.add_argument('--keep', action='store_true')
    options = parser.parse_args()
    if options.base and not re.fullmatch(r'[0-9a-f]{7,40}|origin/main|HEAD~?\d*', options.base):
        raise SystemExit('refused: a commit is expected')
    refuse_foreign_targets(yaml.safe_load((ROOT / JOB).read_text())['jobs']['ledger-sql']['steps'])
    server, worktree, started, code = Server(), None, time.time(), 0
    try:
        server.start()
        env = clean_environment(server.port)
        run('createdb -h localhost -U postgres lumen_test', env, ROOT, 'création de la base')
        if options.base:
            worktree = server.folder / 'base'
            subprocess.run(['git', 'worktree', 'add', '--detach', '--quiet', str(worktree), options.base], cwd=ROOT, check=True)
            if (ROOT / 'node_modules').exists():
                (worktree / 'node_modules').symlink_to(ROOT / 'node_modules')
            print(f'{replay(worktree, env)} étapes rejouées à {options.base}', flush=True)
            before = set(p.name for p in (worktree / 'supabase/migrations').glob('*.sql'))
            added = [p for p in sorted((ROOT / 'supabase/migrations').glob('*.sql')) if p.name not in before]
            # The cockpit has its own bootstrap and its own job (health-cockpit).
            known = (ROOT / JOB).read_text()
            elsewhere = [p.name for p in added if p.name not in known]
            added = [p for p in added if p.name in known]
            if elsewhere:
                print('hors de cette base, joués par un autre job : ' + ', '.join(elsewhere), flush=True)
            for path in added:
                for turn in ('première', 'seconde'):
                    run(f'psql -h localhost -U postgres -d lumen_test -v ON_ERROR_STOP=1 -q -f "{path}"', env, ROOT, f'{path.name}, {turn} application')
            print(f'{len(added)} migration(s) ajoutée(s) depuis, appliquées deux fois : ' + (', '.join(p.name for p in added) or 'aucune'), flush=True)
        else:
            print(f'{replay(ROOT, env, options.step)} étapes rejouées depuis zéro', flush=True)
        if not options.step:
            run('node scripts/rpc-contracts.mjs', env, ROOT, 'contrats du jeu')
            print('contrats du jeu respectés', flush=True)
    except (RuntimeError, subprocess.CalledProcessError) as error:
        print('ÉCHEC : ' + str(error) + ('\n   ' + (error.stderr or '')[-600:] if isinstance(error, subprocess.CalledProcessError) else ''))
        print('Rien d’autre n’a été touché. Corriger la migration, puis relancer la même commande.')
        code = 1
    finally:
        if worktree:
            subprocess.run(['git', 'worktree', 'remove', '--force', str(worktree)], cwd=ROOT, capture_output=True)
        if options.keep:
            print(f'Base conservée : PGPASSWORD={PASSWORD} psql -h localhost -p {server.port} -U postgres lumen_test\n'
                  f'Arrêt : {server.bin}/pg_ctl -D {server.folder}/data -m immediate stop, puis supprimer {server.folder}')
        else:
            server.destroy()
            print(f'base détruite ; {time.time() - started:.0f} s')
    return code


if __name__ == '__main__':
    sys.exit(main())
