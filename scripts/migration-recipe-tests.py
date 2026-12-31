#!/usr/bin/env python3
"""#1474: the migration recipe only ever aims at this machine. No database, no network."""
import importlib.util, pathlib, sys, types, unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.modules.setdefault('yaml', types.ModuleType('yaml'))  # the guard does not read YAML
spec = importlib.util.spec_from_file_location('migration_recipe', ROOT / 'scripts' / 'migration-recipe.py')
recipe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(recipe)


def verdict(command, env=None):
    step = {'name': 'fixture', 'run': command}
    if env:
        step['env'] = env
    try:
        recipe.refuse_foreign_targets([step])
        return 'accepted'
    except SystemExit:
        return 'refused'


class LocalTargetsOnly(unittest.TestCase):
    def test_local_targets_are_accepted(self):
        for command in ['psql -h localhost -U postgres -d lumen_test -f a.sql', 'psql -h 127.0.0.1 -c "select 1"',
                        'psql -h ::1 -c "select 1"', 'psql --host=localhost -c x', 'psql -hlocalhost -c x',
                        'psql "host=localhost dbname=lumen_test"', 'createdb -h localhost -U postgres lumen_test',
                        'node scripts/rpc-contracts.mjs', 'echo "-handoff-876.sql"']:
            self.assertEqual(verdict(command), 'accepted', command)

    def test_every_other_target_is_refused(self):
        # remote-db and SUPABASE were accepted before (contre-recette of 29 and 30/12).
        for command in ['psql -h remote-db -c x', 'psql -h SUPABASE -c x', 'psql -h db.example.supabase.co -c x',
                        'psql -h 10.0.0.7 -c x', 'psql --host remote-db -c x', 'psql --host=prod -c x', 'psql -hremote -c x',
                        'psql "host=remote-db dbname=x"', "psql 'host=shared port=5432'", 'psql postgresql://u:p@remote-db:5432/x',
                        'psql postgres://remote-db/x', 'psql -h "$TARGET" -c x', 'psql -h ${HOST} -c x', 'psql -h "remote-db" -c x',
                        'PGHOST=remote-db psql -c x', 'psql -h localhost.evil.example -c x', 'psql -h localhost2 -c x']:
            self.assertEqual(verdict(command), 'refused', command)

    def test_step_environment_is_checked_too(self):
        self.assertEqual(verdict('psql -c x', {'DATABASE_URL': 'postgresql://u@remote-db/x'}), 'refused')
        self.assertEqual(verdict('psql -c x', {'PGPASSWORD': 'isolated-test-only'}), 'accepted')

    def test_connection_overrides_are_refused(self):
        for command in [
            'psql "hostaddr=192.0.2.1 dbname=lumen_test"',
            'PGHOSTADDR=192.0.2.1 psql -c x',
            'psql -h /tmp/shared-postgres -d lumen_test',
            'psql -h localhost -p 5432 -c x',
            'psql -p5432 -c x',
            'psql -h localhost -p "$PGPORT" -c x',
            'psql -h localhost ' + chr(92) + chr(10) + ' -p5432 -c x',
            'psql --port=5432 -c x',
            'psql "host=localhost port=5432 dbname=lumen_test"',
            'PGPORT=5432 psql -c x',
            'psql "service=shared dbname=lumen_test"',
            'PGSERVICE=shared psql -c x',
            'psql "postgresql://postgres@localhost/lumen_test?hostaddr=192.0.2.1"',
            'psql postgresql://postgres@localhost:54329/lumen_test',
            'psql -h /tmp/lumen-recette-x -c x',
        ]:
            with self.subTest(command=command):
                self.assertEqual(verdict(command), 'refused')
        for env in [{'PGHOSTADDR': '192.0.2.1'}, {'PGPORT': '5432'}, {'PGSERVICE': 'shared'},
                    {'PGSERVICEFILE': '/tmp/shared.conf'}]:
            self.assertEqual(verdict('psql -c x', env), 'refused', env)

    def test_clean_environment_pins_default_target(self):
        env = recipe.clean_environment(54329)
        self.assertEqual(env.get('PGHOST'), '127.0.0.1')
        self.assertEqual(env.get('PGPORT'), '54329')

    def test_inherited_postgres_selectors_are_removed(self):
        from unittest.mock import patch
        with patch.dict(recipe.os.environ, {'PGHOST': '192.0.2.1', 'PGHOSTADDR': '192.0.2.1',
                                              'PGPORT': '5432', 'PGSERVICE': 'shared',
                                              'PGSERVICEFILE': '/tmp/shared.conf',
                                              'DATABASE_URL': 'postgresql://remote-db/x'}):
            env = recipe.clean_environment(54329)
        self.assertEqual((env.get('PGHOST'), env.get('PGPORT')), ('127.0.0.1', '54329'))
        for selector in ('PGHOSTADDR', 'PGSERVICE', 'PGSERVICEFILE', 'DATABASE_URL'):
            self.assertNotIn(selector, env)

    def test_the_reference_job_is_all_local(self):
        text = (ROOT / recipe.JOB).read_text(encoding='utf-8')
        for line in text.splitlines():
            if 'psql' in line or 'createdb' in line or 'pg_dump' in line:
                self.assertEqual(verdict(line.strip()), 'accepted', line.strip())


if __name__ == '__main__':
    unittest.main()
