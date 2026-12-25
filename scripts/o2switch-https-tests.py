#!/usr/bin/env python3
"""Exercise the real PHP HTTP receiver in a disposable private directory."""
import hashlib
import hmac
import importlib.util
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from unittest.mock import patch

SCRIPTS = Path(__file__).resolve().parent
PHP = os.environ.get('LUMEN_PHP') or shutil.which('php')
SHA = 'a' * 40
SECRET = 'b' * 64


@unittest.skipUnless(PHP, 'PHP required')
class ReceiverTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.private = self.root / 'lumen-private'
        self.private.mkdir()
        self.jobs = self.private / 'deploy-jobs'
        self.jobs.mkdir()
        shutil.copyfile(SCRIPTS / 'o2switch-deploy-hook.php', self.private / 'hook.php')
        (self.private / 'deploy-webhook-secret').write_text(SECRET)
        public = self.root / 'public'
        public.mkdir()
        route = public / 'lumen-release'
        route.mkdir()
        (route / 'index.php').write_text("<?php require " + json.dumps(str(self.private / 'hook.php').replace('\\', '/')) + ';')
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        self.url = f'http://127.0.0.1:{port}/lumen-release/'
        self.server = subprocess.Popen([PHP, '-S', f'127.0.0.1:{port}', '-t', str(public)],
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.addCleanup(self.stop_server)
        for _ in range(100):
            try:
                with socket.create_connection(('127.0.0.1', port), timeout=.1):
                    break
            except OSError:
                if self.server.poll() is not None:
                    self.fail('PHP server failed to start')
                time.sleep(.03)

    def stop_server(self):
        self.server.terminate()
        self.server.wait(timeout=5)

    def call(self, action='status', sha=SHA, timestamp=None, secret=SECRET, raw=None, method='POST'):
        body = raw if raw is not None else json.dumps({'sha': sha, 'action': action}).encode()
        timestamp = str(int(time.time()) if timestamp is None else timestamp)
        sig = hmac.new(secret.encode(), timestamp.encode() + b'\n' + body, hashlib.sha256).hexdigest()
        req = urllib.request.Request(self.url, data=body if method == 'POST' else None, method=method,
                                     headers={'X-Lumen-Timestamp': timestamp, 'X-Lumen-Signature': 'sha256=' + sig})
        try:
            with urllib.request.urlopen(req, timeout=5) as response:
                return response.status, json.load(response)
        except urllib.error.HTTPError as exc:
            return exc.code, json.load(exc)

    def test_authentication_and_expiry_never_start_job(self):
        # Leave margin for crossing a wall-clock second during HTTP execution.
        for params in [dict(secret='c'*64), dict(timestamp=int(time.time())-600),
                       dict(timestamp=int(time.time())+600), dict(method='GET')]:
            with self.subTest(params=params):
                self.assertIn(self.call(action='deploy', **params)[0], [401, 405])
        self.assertEqual(list(self.jobs.iterdir()), [])

    def test_payload_validation_and_missing_secret(self):
        for params in [dict(sha=SHA+';touch /tmp/pwned'), dict(action='shell'),
                       dict(raw=b'not json'), dict(raw=b'x'*1025), dict(sha=[SHA])]:
            self.assertIn(self.call(**params)[0], [400, 413])
        (self.private / 'deploy-webhook-secret').unlink()
        self.assertEqual(self.call()[0], 503)
        self.assertEqual(list(self.jobs.iterdir()), [])

    def test_status_is_authenticated_and_does_not_launch(self):
        self.assertEqual(self.call(), (200, {'sha': SHA, 'state': 'unknown'}))
        state = {'sha': SHA, 'state': 'failed', 'exit_code': 75}
        (self.jobs / (SHA+'.json')).write_text(json.dumps(state))
        self.assertEqual(self.call(), (200, state))

    @unittest.skipUnless(shutil.which('curl'), 'curl required')
    def test_real_curl_fallback_sends_valid_signature(self):
        with patch.object(client, 'HOOK', self.url), \
             patch.object(client.urllib.request, 'build_opener') as opener:
            opener.return_value.open.side_effect = client.http.client.RemoteDisconnected()
            self.assertEqual(client.request('status', SHA, SECRET), {'sha': SHA, 'state': 'unknown'})
        self.assertEqual(list(self.jobs.iterdir()), [])

    @unittest.skipIf(os.name == 'nt', 'Linux background worker')
    def test_real_background_worker_success_failure_and_replay(self):
        shutil.copyfile(SCRIPTS / 'o2switch-webhook-worker.sh', self.private / 'lumen-webhook-worker.sh')
        source = self.root / 'lumen-staging' / 'scripts'
        source.mkdir(parents=True)
        publisher = source / 'o2switch-cron-publish.sh'
        # Observe only the exact SHA, HOME and fixed --deploy contract.
        publisher.write_text('#!/bin/bash\n[[ "$1" == --deploy ]] || exit 9\nprintf "%s\\n" "$2" >> "$HOME/calls"\nexit 0\n')
        timestamp = int(time.time())
        self.assertEqual(self.call('deploy', timestamp=timestamp)[0], 202)
        for _ in range(100):
            state = self.call()[1]
            if state['state'] != 'pending':
                break
            time.sleep(.03)
        self.assertEqual(state, {'sha': SHA, 'state': 'success', 'exit_code': 0})
        self.assertEqual(self.call('deploy', timestamp=timestamp)[0], 202)
        time.sleep(.05)
        self.assertEqual((self.root / 'calls').read_text().splitlines(), [SHA])
        publisher.write_text('exit 75\n')
        other = 'd'*40
        self.assertEqual(self.call('deploy', sha=other)[0], 202)
        for _ in range(100):
            state = self.call(sha=other)[1]
            if state['state'] != 'pending':
                break
            time.sleep(.03)
        self.assertEqual(state, {'sha': other, 'state': 'failed', 'exit_code': 75})


spec = importlib.util.spec_from_file_location('https_client', SCRIPTS / 'o2switch-https-deploy.py')
client = importlib.util.module_from_spec(spec)
spec.loader.exec_module(client)


@unittest.skipIf(os.name == 'nt' or not PHP, 'Linux installer with PHP')
class InstallerTests(unittest.TestCase):
    def test_installer_preserves_secret_and_exposes_directory_route(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / 'lumen-staging'
            (source / '.git').mkdir(parents=True)
            scripts = source / 'scripts'
            scripts.mkdir()
            for name in ['o2switch-install-webhook.sh', 'o2switch-deploy-hook.php', 'o2switch-webhook-worker.sh']:
                shutil.copyfile(SCRIPTS / name, scripts / name)
            target = root / 'lumen.nopuna.fr'
            target.mkdir()
            private = root / 'lumen-private'
            private.mkdir()
            secret = private / 'deploy-webhook-secret'
            secret.write_text(SECRET + '\n')
            env = dict(os.environ, HOME=str(root))
            command = ['bash', str(scripts / 'o2switch-install-webhook.sh')]
            for _ in range(2):
                result = subprocess.run(command, env=env, capture_output=True, text=True)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertNotIn(SECRET, result.stdout + result.stderr)
                self.assertEqual(secret.read_text(), SECRET + '\n')
            self.assertEqual(secret.stat().st_mode & 0o777, 0o600)
            self.assertEqual(private.stat().st_mode & 0o777, 0o700)
            route = target / 'lumen-release'
            self.assertEqual((route / '.htaccess').read_text(), 'DirectoryIndex index.php\n')
            self.assertIn(str(private / 'lumen-deploy-hook.php'), (route / 'index.php').read_text())
            self.assertNotIn(SECRET, (route / 'index.php').read_text())
            (private / 'deploy-jobs' / (SHA+'.json')).write_text(json.dumps({'sha': SHA, 'state': 'success'}))
            with socket.socket() as sock:
                sock.bind(('127.0.0.1', 0))
                port = sock.getsockname()[1]
            server = subprocess.Popen([PHP, '-S', f'127.0.0.1:{port}', '-t', str(target)],
                                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                for _ in range(100):
                    try:
                        with socket.create_connection(('127.0.0.1', port), timeout=.1):
                            break
                    except OSError:
                        time.sleep(.03)
                with patch.object(client, 'HOOK', f'http://127.0.0.1:{port}/lumen-release/'):
                    self.assertEqual(client.request('status', SHA, SECRET), {'sha': SHA, 'state': 'success'})
            finally:
                server.terminate()
                server.wait(timeout=5)


class ClientTests(unittest.TestCase):
    def test_tigerprotect_refusal_is_actionable_without_retries_or_body_leaks(self):
        from io import BytesIO
        for status in (429, 503):
            body = (b'<!--Debug Request_ID = "' + b'c'*32 + b'" -->'
                    b'https://faq.o2switch.fr/cpanel/o2switch/tiger-protect-waf/ '
                    + SECRET.encode())
            error = urllib.error.HTTPError(client.HOOK, status, 'unavailable', {}, BytesIO(body))
            with self.subTest(status=status), \
                 patch.object(client.time, 'sleep'), \
                 patch.object(client.urllib.request, 'build_opener') as opener, \
                 patch.object(client.subprocess, 'run') as curl:
                opener.return_value.open.side_effect = error
                with self.assertRaisesRegex(RuntimeError, 'TigerProtect') as caught:
                    client.deploy(SHA, SECRET)
                self.assertIn('HTTP ' + str(status), str(caught.exception))
                self.assertIn('c'*32, str(caught.exception))
                self.assertNotIn(SECRET, str(caught.exception))
                self.assertNotIn('<!--', str(caught.exception))
                curl.assert_not_called()

    def test_hosting_only_statuses_are_retried_from_a_fresh_runner(self):
        # 24/12/2026 (#1493): the same with HTTP 453, which ended the publication at once.
        for refusal in (403, 453):
            with self.subTest(refusal=refusal):
                self.hosting_refusal(refusal)

    def hosting_refusal(self, refusal):
        # 19/12/2026: a GitHub runner got HTTP 403 on the signed trigger, after other runners
        # had TigerProtect 503 pages. The receiver never answers 403 (see the next test), so
        # it can only come from the hosting layer: same exit 75 as a TigerProtect page.
        from io import BytesIO
        env = {'DEPLOY_SHA': SHA, 'O2SWITCH_DEPLOY_WEBHOOK_SECRET': SECRET}
        body = b'<html>Forbidden Request_ID = "' + b'e'*32 + b'" ' + SECRET.encode() + b'</html>'
        for phase in ('deploy', 'status'):
            error = urllib.error.HTTPError(client.HOOK, refusal, 'Forbidden', {}, BytesIO(body))
            responses = [error] if phase == 'deploy' else [BytesIO(json.dumps({'sha': SHA, 'state': 'accepted'}).encode()), error]
            with self.subTest(phase=phase), patch.dict(os.environ, env), \
                 patch.object(client.time, 'sleep'), \
                 patch.object(client.urllib.request, 'build_opener') as opener, \
                 patch.object(client.subprocess, 'run') as curl, \
                 patch('sys.stderr', new_callable=lambda: __import__('io').StringIO()) as stderr:
                opener.return_value.open.side_effect = responses
                self.assertEqual(client.main(), client.HOSTING_FILTER_EXIT)
                curl.assert_not_called()
                self.assertIn('HTTP %d' % refusal, stderr.getvalue())
                self.assertIn('e'*32, stderr.getvalue())
                self.assertNotIn(SECRET, stderr.getvalue())
                self.assertNotIn('<html>', stderr.getvalue())
        # The same refusal reached through the curl transport.
        with patch.dict(os.environ, env), patch.object(client.time, 'sleep'), \
             patch.object(client.urllib.request, 'build_opener') as opener, \
             patch.object(client.subprocess, 'run') as curl:
            opener.return_value.open.side_effect = client.http.client.RemoteDisconnected()
            curl.return_value = subprocess.CompletedProcess([], 0, '<html>Forbidden ' + SECRET + '</html>\n%d' % refusal, '')
            self.assertEqual(client.main(), client.HOSTING_FILTER_EXIT)
        # Refusals the receiver itself gives stay final.
        for status in (400, 401, 404, 405, 413, 452, 454):
            with self.subTest(status=status), patch.dict(os.environ, env), \
                 patch.object(client.time, 'sleep'), \
                 patch.object(client.urllib.request, 'build_opener') as opener, \
                 patch.object(client.subprocess, 'run'):
                opener.return_value.open.side_effect = urllib.error.HTTPError(client.HOOK, status, 'no', {}, None)
                self.assertEqual(client.main(), 1)

    def test_receiver_never_answers_a_hosting_only_status(self):
        # The retry above relies on it: neither 403 nor 453 ever comes from PHP.
        import re
        hook = (SCRIPTS / 'o2switch-deploy-hook.php').read_text()
        codes = {int(code) for code in re.findall(r'reply\((\d{3})', hook)}
        self.assertTrue(codes)
        self.assertEqual(client.HOSTING_ONLY_STATUS, (403, 453))
        for status in client.HOSTING_ONLY_STATUS:
            self.assertNotIn(status, codes)
            self.assertNotIn('http_response_code(%d' % status, hook.replace(' ', ''))

    def test_curl_tigerprotect_refusal_keeps_body_private(self):
        with patch.object(client.urllib.request, 'build_opener') as opener, \
             patch.object(client.subprocess, 'run') as curl:
            opener.return_value.open.side_effect = client.http.client.RemoteDisconnected()
            curl.return_value = subprocess.CompletedProcess([], 0,
                'https://faq.o2switch.fr/hebergement-mutualise/tutoriels-cpanel/tiger-protect ' + SECRET + '\n503', '')
            with self.assertRaisesRegex(RuntimeError, 'TigerProtect') as caught:
                client.deploy(SHA, SECRET)
            self.assertNotIn(SECRET, str(caught.exception))

    def test_hosting_filter_refusal_exits_75_and_other_failures_exit_1(self):
        marker = b'https://faq.o2switch.fr/cpanel/o2switch/tiger-protect-waf/'
        from io import BytesIO
        env = {'DEPLOY_SHA': SHA, 'O2SWITCH_DEPLOY_WEBHOOK_SECRET': SECRET}
        cases = [
            (urllib.error.HTTPError(client.HOOK, 503, 'unavailable', {}, BytesIO(marker)), client.HOSTING_FILTER_EXIT),
            (urllib.error.HTTPError(client.HOOK, 401, 'unauthorized', {}, None), 1),
        ]
        for error, expected in cases:
            with self.subTest(expected=expected), patch.dict(os.environ, env),                  patch.object(client.time, 'sleep'),                  patch.object(client.urllib.request, 'build_opener') as opener,                  patch.object(client.subprocess, 'run'):
                opener.return_value.open.side_effect = error
                self.assertEqual(client.main(), expected)
        with patch.dict(os.environ, {'DEPLOY_SHA': 'bad', 'O2SWITCH_DEPLOY_WEBHOOK_SECRET': SECRET}):
            self.assertEqual(client.main(), 1, 'invalid input is never retried')
        self.assertEqual(client.HOSTING_FILTER_EXIT, 75)

    def test_publish_attempt_wrapper_maps_only_the_filter_to_a_retry(self):
        wrapper = (SCRIPTS / 'o2switch-publish-attempt.sh').read_text()
        bash = shutil.which('bash')
        if not bash:
            self.skipTest('bash required')
        for code, output, job_exit in ((0, 'result=published', 0), (75, 'result=blocked', 0), (1, '', 1), (2, '', 2)):
            with self.subTest(code=code), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                (root / 'scripts').mkdir()
                (root / 'scripts' / 'o2switch-https-deploy.py').write_text('import sys\nsys.exit(' + str(code) + ')\n')
                (root / 'scripts' / 'o2switch-publish-attempt.sh').write_text(wrapper)
                out = root / 'out'
                out.write_text('')
                result = subprocess.run([bash, 'scripts/o2switch-publish-attempt.sh'], cwd=root,
                                        env={**os.environ, 'GITHUB_OUTPUT': str(out)}, capture_output=True, text=True)
                self.assertEqual(result.returncode, job_exit)
                self.assertEqual(out.read_text().strip(), output)

    def test_workflow_retries_only_filter_refusals_and_requires_a_publication(self):
        workflow = (SCRIPTS.parent / '.github' / 'workflows' / 'deploy-o2switch.yml').read_text()
        self.assertIn("if: needs.deploy.outputs.result == 'blocked'", workflow)
        self.assertIn("if: needs.deploy-retry-1.outputs.result == 'blocked'", workflow)
        self.assertEqual(workflow.count('bash scripts/o2switch-publish-attempt.sh'), 3)
        self.assertEqual(workflow.count('Verify merged PR quality and exact-commit release gates'), 1)
        self.assertIn('needs: [deploy, deploy-retry-1, deploy-retry-2]', workflow)
        self.assertIn('*" published "*', workflow)
        self.assertIn("cancel-in-progress: false", workflow)
        self.assertIn("workflows: ['Canonical ledger SQL regression']", workflow)

    def test_filter_diagnostic_bounds_body_and_rejects_untrusted_request_id(self):
        marker = 'https://faq.o2switch.fr/cpanel/o2switch/tiger-protect-waf/'
        client.reject_hosting_filter(503, 'x'*16384 + marker)
        client.reject_hosting_filter(401, marker)
        client.reject_hosting_filter(503, 'generic upstream error')
        with self.assertRaisesRegex(RuntimeError, 'TigerProtect') as caught:
            client.reject_hosting_filter(429, marker + ' Request_ID = "' + SECRET + '"')
        self.assertNotIn(SECRET, str(caught.exception))
        self.assertNotIn('request ID', str(caught.exception))

    def test_frontend_503_retries_identical_signed_request_with_curl(self):
        error = urllib.error.HTTPError(client.HOOK, 503, 'unavailable', {}, None)
        with patch.object(client.urllib.request, 'build_opener') as opener, \
             patch.object(client.subprocess, 'run') as curl:
            opener.return_value.open.side_effect = error
            curl.return_value = subprocess.CompletedProcess([], 0, json.dumps({'sha': SHA, 'state': 'accepted'})+'\n202', '')
            self.assertEqual(client.request('deploy', SHA, SECRET)['state'], 'accepted')
            original = opener.return_value.open.call_args.args[0]
            config = curl.call_args.kwargs['input']
            for name, value in original.header_items():
                self.assertIn(json.dumps(name+': '+value), config)
            self.assertIn(json.dumps(original.data.decode()), config)

    def test_auth_failure_never_uses_alternate_transport(self):
        error = urllib.error.HTTPError(client.HOOK, 401, 'unauthorized', {}, None)
        with patch.object(client.urllib.request, 'build_opener') as opener, \
             patch.object(client.subprocess, 'run') as curl:
            opener.return_value.open.side_effect = error
            with self.assertRaises(urllib.error.HTTPError):
                client.request('deploy', SHA, SECRET)
            curl.assert_not_called()

    def test_curl_rejects_redirect_and_keeps_signed_headers_out_of_arguments(self):
        with patch.object(client.urllib.request, 'build_opener') as opener, \
             patch.object(client.subprocess, 'run') as curl:
            opener.return_value.open.side_effect = client.http.client.RemoteDisconnected()
            curl.return_value = subprocess.CompletedProcess([], 0, '{}\n302', '')
            with self.assertRaises(urllib.error.HTTPError):
                client.request('deploy', SHA, SECRET)
            args = curl.call_args.args[0]
            self.assertNotIn('--location', args)
            self.assertFalse(any('X-Lumen' in value or SECRET in value for value in args))
            self.assertNotIn(SECRET, curl.call_args.kwargs['input'])

    def test_interrupted_trigger_response_polls_without_relaunching(self):
        from io import BytesIO
        lost = client.http.client.RemoteDisconnected('connection interrupted')
        with patch.object(client, 'request', side_effect=[lost, lost, {'sha': SHA, 'state': 'success'}]) as request, \
             patch.object(client.time, 'sleep'), \
             patch.object(client.urllib.request, 'build_opener') as opener:
            opener.return_value.open.return_value = BytesIO(json.dumps({'sha': SHA}).encode())
            client.deploy(SHA, SECRET)
            self.assertEqual([call.args[0] for call in request.call_args_list], ['deploy', 'status', 'status'])

    def test_server_failure_and_invalid_secret_fail_closed(self):
        with patch.object(client, 'request', return_value={'sha': SHA, 'state': 'failed'}):
            with self.assertRaisesRegex(RuntimeError, 'Server publication failed'):
                client.deploy(SHA, SECRET)
        with self.assertRaisesRegex(RuntimeError, 'Missing/invalid'):
            client.deploy(SHA, '')

    def test_auth_failure_is_immediate_and_not_logged_as_success(self):
        error = urllib.error.HTTPError(client.HOOK, 401, 'unauthorized', {}, None)
        with patch.object(client, 'request', side_effect=error) as request:
            with self.assertRaisesRegex(RuntimeError, 'HTTP 401'):
                client.deploy(SHA, SECRET)
            self.assertEqual(request.call_count, 1)

    def test_no_redirect_for_signed_request(self):
        self.assertIsNone(client.NoRedirect().redirect_request(None, None, 302, '', {}, 'https://other.example'))

    def test_public_mismatch_fails_after_successful_job(self):
        from io import BytesIO
        with patch.object(client, 'request', return_value={'sha': SHA, 'state': 'success'}), \
             patch.object(client.urllib.request, 'build_opener') as opener:
            opener.return_value.open.return_value = BytesIO(b'{"sha":"wrong"}')
            with self.assertRaisesRegex(RuntimeError, 'Published SHA mismatch'):
                client.deploy(SHA, SECRET)


if __name__ == '__main__':
    unittest.main(verbosity=2)
