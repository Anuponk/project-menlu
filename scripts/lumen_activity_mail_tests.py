"""Local tests use synthetic payloads and never initialize an external transport."""
import json
import unittest
from datetime import datetime, timezone
from io import BytesIO
from unittest.mock import Mock, patch
from urllib.error import HTTPError
from lumen_activity_mail import brevo_outcome, configuration, drain, format_notice, main, post
from lumen_activity_mail_receipt import host_receipt


class ActivityMailTest(unittest.TestCase):
    def test_formats_only_server_allowlisted_fields(self):
        subject, content = format_notice("signup", {
            "created_at": "2026-11-21T12:00:00+00:00", "method": "google",
            "email": "private@example.test", "user": "secret",
        })
        self.assertIn("Nouveau compte", subject)
        self.assertIn("Google", content)
        self.assertNotIn("private", content)
        self.assertNotIn("secret", content)
        with self.assertRaises(ValueError):
            format_notice("signup", {"created_at": "2026-11-21T12:00:00+00:00",
                                     "method": "email", "email_confirmed": False})

    def test_a_silent_device_is_never_announced_as_a_recovery(self):
        payload = {"signature": "outbox", "severity": "P1", "affected": 0, "event_at": "2026-12-27T12:00:00Z"}
        self.assertNotIn("sans nouvelles", format_notice("incident_resolved", payload)[1])
        content = format_notice("incident_resolved", {**payload, "silent": 1})[1]
        self.assertIn("Comptes sans nouvelles : 1. Leur problème n'est pas forcément réglé.", content)
        self.assertNotIn("sans nouvelles", format_notice("incident_open", {**payload, "silent": 1})[1])
        summary = {"date": "2026-12-26", "zone": "Europe/Paris", "signup_count": 0, "purchase_count": 0,
                   "currencies": [], "critical_count": 0, "affected_floor": 0, "availability": {"state": "healthy"},
                   "active": [], "performance": []}
        self.assertNotIn("Sans nouvelles", format_notice("daily_summary", summary)[1])
        self.assertIn("Sauvegarde cloud · comptes : 1", format_notice("daily_summary", {**summary, "silent": [
            {"signature": "outbox", "severity": "P1", "affected": 1}]})[1])

    def test_a_version_alert_names_the_version_the_measure_and_the_action(self):
        payload = {"signature": "release", "severity": "P1", "affected": 5, "event_at": "2026-12-29T12:00:00Z",
                   "version": "1.11.1+931", "revision": "bbbbbbb", "reference": "1.11.1+930",
                   "players": 8, "reference_players": 10, "reference_affected": 0, "email": "private@example.test"}
        subject, content = format_notice("incident_open", payload)
        self.assertIn("P1", subject)
        self.assertIn("Version : 1.11.1+931 · révision bbbbbbb", content)
        self.assertIn("5 sur 8 · versions précédentes : 0 sur 10", content)
        self.assertIn("À faire", content)
        self.assertNotIn("private", content)
        resolved = format_notice("incident_resolved", {**payload, "affected": 0, "version": "1.11.1+932"})[1]
        self.assertIn("1.11.1+932", resolved)
        self.assertNotIn("À faire", resolved)
        for broken in ({"version": "1.11.1+931 <b>"}, {"revision": "zz"}, {"players": "8"}):
            with self.assertRaises(ValueError):
                format_notice("incident_open", {**payload, **broken})

    def test_a_restoration_alert_separates_events_players_and_recoveries(self):
        trend = {"v": 1, "recent_from": "2026-12-26T07:00:00Z", "reference_from": "2026-12-15T07:00:00Z",
                 "recent": {"events": 12, "failures": 6, "accounts": 6, "affected": 1, "active": 0, "recovered": 1,
                            "latest": "2026-12-29T05:00:00Z", "last_failure": "2026-12-26T20:00:00Z",
                            "version": "1.11.1+1082", "failing_versions": ["1.11.1+1079"]},
                 "reference": {"events": 32, "failures": 0, "accounts": 13, "affected": 0}}
        payload = {"signature": "restoration", "severity": "P1", "affected": 4, "trend": trend,
                   "event_at": "2026-12-29T07:00:00Z", "email": "private@example.test"}
        content = format_notice("incident_open", payload)[1]
        for expected in ("1 sur 6 · référence : 0 sur 13", "6 sur 12 · référence : 0 sur 32", "Récupérés depuis : 1",
                         "sans réussite depuis : 0", "1.11.1+1079", "26/12/2026 à 21:00", "Petit échantillon"):
            self.assertIn(expected, content)
        # The latest version seen is not accused, and a sample size is not a confidence.
        for absent in ("1.11.1+1082", "Confiance", "private"):
            self.assertNotIn(absent, content)
        self.assertIn("Comptes sans nouvelles : 2", format_notice("incident_resolved", {**payload, "silent": 2})[1])
        # Without its details, the alert still goes out.
        self.assertIn("Joueurs affectés : 4", format_notice("incident_open", {**payload, "trend": None})[1])
        summary = {"date": "2026-12-29", "zone": "Europe/Paris", "signup_count": 0, "purchase_count": 0,
                   "currencies": [], "critical_count": 0, "affected_floor": 0, "availability": {"state": "healthy"},
                   "active": [{"severity": "P1", "signature": "restoration"}], "performance": []}
        rate = {"rate": 5000, "reference_rate": 0}
        self.assertIn("50.00 % contre 0.00 % · régression", format_notice("daily_summary", {**summary, "error_rate": rate})[1])
        digest = format_notice("daily_summary", {**summary, "error_rate": {**rate, "regression": False, "trend": trend}})[1]
        self.assertIn("historique, aucun épisode en cours", digest)
        self.assertIn("1 sur 6", digest)
        self.assertNotIn("· régression", digest)

    def test_critical_purchase_uses_exact_settlement(self):
        subject, content = format_notice("purchase_missing_access", {
            "product": "real-adventure-02", "provider": "play", "amount": "125.5",
            "currency": "JPY", "access": "missing", "event_at": "2026-11-21T12:00:00Z",
            "provider_ref": "secret",
        })
        self.assertIn("P0", subject)
        self.assertIn("125.5 JPY", content)
        self.assertIn("Droit d’accès : Manquant", content)
        self.assertNotIn("secret", content)

    def test_formats_performance_units(self):
        common = {"version": "1.11.1+743", "reference": "1.11.1+742", "samples": 20,
                  "reference_samples": 22, "url": "private"}
        _, content = format_notice("performance_regression", {
            **common, "metric": "load", "p90": 1800, "reference_p90": 900,
        })
        self.assertIn("1800 ms contre 900 ms", content)
        self.assertIn("Confiance : non précisée", content)
        self.assertNotIn("private", content)
        _, content = format_notice("performance_regression", {
            **common, "metric": "load", "p90": 1800, "reference_p90": 900, "confidence": "medium",
        })
        self.assertIn("Confiance : moyenne", content)
        self.assertIn("Période récente : jusqu'à 1.11.1+743", content)
        _, content = format_notice("performance_regression", {
            **common, "metric": "hydration_error_rate", "rate": 2500, "reference_rate": 0,
        })
        self.assertIn("25.00 % contre 0.00 %", content)

    def test_reports_acceptance_retry_and_ambiguous_result(self):
        self.assertEqual(brevo_outcome(201, {"messageId": "fake"}), "accepted")
        for status, result in [(201, "unknown"), (429, "retry"), (403, "rejected"),
                               (503, "unknown"), (0, "unknown"), (302, "unknown")]:
            self.assertEqual(brevo_outcome(status, None), result)

    def test_error_diagnostics_are_opt_in_and_redacted(self):
        for raw, label in (
            (b'{"code":"unauthorized","message":"Unrecognised IP address 192.0.2.1"}', "ip_not_authorized"),
            (b'{"code":"unauthorized","message":"sensitive address@example.test"}', "unauthorized"),
            (b'{"code":"secret-provider-text","message":"secret-provider-text"}', "unknown"),
            (b'not json', "unknown"),
        ):
            for enabled in (True, False):
                with self.subTest(label=label, enabled=enabled):
                    error = HTTPError("https://example.test", 401, "Unauthorized", {}, BytesIO(raw))
                    with patch("lumen_activity_mail.build_opener") as opener:
                        opener.return_value.open.side_effect = error
                        expected = {"error": label} if enabled else None
                        self.assertEqual(post("https://example.test", {}, {}, brevo_diagnostics=enabled),
                                         (401, expected))

    def test_drain_acknowledges_each_lease_and_never_retries_ambiguous_send(self):
        delivered, completions = [], []
        events = [{"id": str(i), "lease": "lease-" + str(i), "kind": "signup",
                   "payload": {"created_at": "2026-11-21T12:00:00Z", "method": "email",
                               "email_confirmed": True}} for i in range(3)]

        def send(data):
            delivered.append(data)
            return [(201, {"messageId": "fake"}), (0, None), (429, None)][len(delivered) - 1]

        def finish(result):
            completions.append(result)
            return True

        config = {"since": "2026-11-21T00:00:00Z", "kinds": ["signup"], "batch": 3,
                  "daily": 100, "recipient": "admin@example.test", "sender": "app@example.test"}
        outcomes = drain(lambda _: events, finish, send, config)
        self.assertEqual(outcomes, {"accepted": 1, "unknown": 1, "retry": 1})
        self.assertEqual([row["p_lease"] for row in completions], ["lease-0", "lease-1", "lease-2"])
        self.assertEqual(delivered[0]["to"], [{"email": "admin@example.test"}])
        self.assertEqual(len(delivered), 3)

    def test_recommended_kinds_mute_signups_but_keep_purchases_and_digest(self):
        # #950 (24/11): individual signup mails are off by configuration only; the
        # daily summary still counts signups from auth.users, purchases stay immediate.
        from pathlib import Path
        runbook = Path(__file__).parents[1].joinpath("docs/OBSERVABILITY_946.md").read_text(encoding="utf-8")
        line = next(l for l in runbook.splitlines() if l.startswith("LUMEN_ACTIVITY_KINDS="))
        kinds = line.split("=", 1)[1].strip("'")
        self.assertNotIn("signup", kinds.split(","))
        self.assertTrue({"purchase", "purchase_missing_access", "daily_summary", "incident_open"} <= set(kinds.split(",")))
        env = {
            "LUMEN_ACTIVITY_ENABLED": "1", "LUMEN_ACTIVITY_KINDS": kinds,
            "LUMEN_ACTIVITY_START": "2026-11-21T00:00:00Z",
            "LUMEN_ACTIVITY_SUPABASE_URL": "https://fixture.supabase.co",
            "LUMEN_ACTIVITY_SENDER": "app@example.test",
            "LUMEN_ACTIVITY_RECIPIENT": "activity@example.test",
            "LUMEN_DAILY_SUMMARY_RECIPIENT": "digest@example.test",
        }
        rpc = Mock(side_effect=lambda name, _: True if name == "lumen_enqueue_health_digest" else [])
        with patch("lumen_activity_mail.clients", return_value=(rpc, None)),              patch("lumen_activity_mail.datetime", wraps=datetime) as clock:
            clock.now.return_value = datetime(2026, 11, 22, 7, 15, tzinfo=timezone.utc)
            self.assertEqual(main(env), 0)
        claim = next(call.args[1] for call in rpc.call_args_list if call.args[0] == "lumen_claim_activity_mail")
        self.assertNotIn("signup", claim["p_kinds"])
        self.assertIn("purchase", claim["p_kinds"])
        self.assertIn("lumen_enqueue_health_digest", [call.args[0] for call in rpc.call_args_list])
        # Re-enabling signups is one independent category, accepted as such.
        self.assertIn("signup", configuration({**env, "LUMEN_ACTIVITY_KINDS": "signup," + kinds,
                                               "LUMEN_ACTIVITY_SUPABASE_KEY": "k", "LUMEN_ACTIVITY_BREVO_KEY": "b"})["kinds"])

    def test_worker_queues_paris_digest_before_draining(self):
        env = {
            "LUMEN_ACTIVITY_ENABLED": "1", "LUMEN_ACTIVITY_KINDS": "signup,daily_summary",
            "LUMEN_ACTIVITY_START": "2026-11-21T00:00:00Z",
            "LUMEN_ACTIVITY_SUPABASE_URL": "https://fixture.supabase.co",
            "LUMEN_ACTIVITY_SENDER": "app@example.test",
            "LUMEN_ACTIVITY_RECIPIENT": "activity@example.test",
            "LUMEN_DAILY_SUMMARY_RECIPIENT": "digest@example.test",
        }
        rpc = Mock(side_effect=lambda name, _: True if name == "lumen_enqueue_health_digest" else [])
        with patch("lumen_activity_mail.clients", return_value=(rpc, None)), \
             patch("lumen_activity_mail.datetime", wraps=datetime) as clock:
            clock.now.return_value = datetime(2026, 11, 22, 7, 14, tzinfo=timezone.utc)
            self.assertEqual(main(env), 0)
            self.assertEqual([call.args[0] for call in rpc.call_args_list], ["lumen_claim_activity_mail"])
            rpc.reset_mock()
            clock.now.return_value = datetime(2026, 11, 22, 7, 15, tzinfo=timezone.utc)
            self.assertEqual(main(env), 0)
            self.assertEqual([call.args[0] for call in rpc.call_args_list],
                             ["lumen_enqueue_health_digest", "lumen_claim_activity_mail"])
            self.assertEqual(rpc.call_args_list[0].args[1],
                             {"p_date": "2026-11-21", "p_zone": "Europe/Paris"})
            rpc.reset_mock()
            rpc.side_effect = [RuntimeError("fixture unavailable"), []]
            self.assertEqual(main(env), 1)
            self.assertEqual([call.args[0] for call in rpc.call_args_list],
                             ["lumen_enqueue_health_digest", "lumen_claim_activity_mail"])

    def test_host_worker_and_receipt_route_digest_to_its_own_mailbox(self):
        env = {
            "LUMEN_ACTIVITY_ENABLED": "1", "LUMEN_ACTIVITY_KINDS": "daily_summary",
            "LUMEN_ACTIVITY_START": "2026-11-21T00:00:00Z",
            "LUMEN_ACTIVITY_SUPABASE_URL": "https://fixture.supabase.co",
            "LUMEN_ACTIVITY_SUPABASE_KEY": "fixture-key",
            "LUMEN_ACTIVITY_SENDER": "app@example.test",
            "LUMEN_ACTIVITY_RECIPIENT": "activity@example.test",
            "LUMEN_DAILY_SUMMARY_RECIPIENT": "digest@example.test",
        }
        with patch("lumen_activity_mail.clients", return_value=(Mock(return_value=True), None)), \
             patch("lumen_activity_mail.drain", return_value={}) as drain_mail:
            self.assertEqual(main(env), 0)
            self.assertEqual(drain_mail.call_args.args[-1]["digest_recipient"], "digest@example.test")
        with patch.dict("os.environ", env, clear=True), \
             patch("lumen_activity_mail_receipt.verify_supabase"), \
             patch("lumen_activity_mail_receipt.clients") as clients_for_receipt:
            send = Mock(return_value=(201, {"messageId": "x"}))
            clients_for_receipt.return_value = (None, send)
            host_receipt()
            self.assertEqual([call.args[0]["to"][0]["email"] for call in send.call_args_list],
                             ["activity@example.test"] * 3 + ["digest@example.test"])

    def test_feedback_alert_says_who_what_and_how_within_the_owner_limits(self):
        # #1412: nickname, account, origin, quest, version and a 200-character excerpt;
        # never an email, an account id, a session or a diagnostic.
        from datetime import timedelta
        payload = {"category": "bug", "received_at": "2026-12-20T15:19:07+00:00", "reference": 42,
                   "origin": "manual", "account": True, "nickname": "Loutre\n",
                   "excerpt": "La grille\tse bloque\u0007 " + "x" * 300, "quest_ordinal": 12,
                   "quest_id": "planned-real-04-q09", "adventure": "real-adventure-04",
                   "app_version": "1.42.0+142", "email": "private@example.test",
                   "user_id": "00000000-0000-4000-8000-000000000001", "diagnostic": {"session": "secret"}}
        with patch("lumen_activity_mail.ZoneInfo", return_value=timezone(timedelta(hours=1))):
            subject, content = format_notice("feedback", payload)
        self.assertEqual(subject, "[Lumen] Nouveau signalement joueur · Bug")
        lines = content.split("\n")
        self.assertEqual(lines[:7], ["Joueur : Loutre (compte)", "Origine : Manuel (écrit par le joueur)",
                                     "Quête : n° 12 · planned-real-04-q09 · real-adventure-04",
                                     "Version : 1.42.0+142", "Catégorie : Bug",
                                     "Reçu le : 20/12/2026 à 16:19 (heure de Paris)", "Référence : n° 42"])
        self.assertTrue(lines[7].startswith("Message : « La grille se bloque x"))
        self.assertEqual(len(lines[7]), len("Message : « ") + 200 + len(" »"))
        self.assertEqual(lines[-1], "https://lumen.nopuna.fr/admin/analytics?section=support")
        for private in ("private@", "00000000-0000", "secret", "\u0007", "\t"):
            self.assertNotIn(private, subject + content)
        subject, content = format_notice("feedback", {**payload, "origin": "auto", "account": False,
                                                      "quest_id": "<b>x</b>", "app_version": "x y"})
        self.assertEqual(subject, "[Lumen] Nouveau signalement joueur · Bug · Automatique")
        self.assertIn("Joueur : invité\nOrigine : Automatique (diagnostic du jeu)", content)
        self.assertNotIn("Loutre", content, "a guest is never named")
        self.assertNotIn("<b>", content)
        self.assertNotIn("Version", content)
        _, content = format_notice("feedback", {**payload, "nickname": None, "origin": "boot"})
        self.assertIn("Joueur : compte sans pseudo\nOrigine : Manuel (écran de démarrage)", content)

    def test_feedback_alert_carries_category_time_and_reference_only(self):
        # #1383: an alert queued before #1412 is announced without its text, a diagnostic
        # or an identity, even if other fields were present.
        from datetime import timedelta
        payload = {"category": "bug", "received_at": "2026-12-20T15:19:07+00:00", "reference": 42,
                   "message": "texte privé du joueur", "email": "private@example.test",
                   "nickname": "Pseudo", "excerpt": "texte privé", "diagnostic": {"session": "secret"}}
        with patch("lumen_activity_mail.ZoneInfo", return_value=timezone(timedelta(hours=1))):
            subject, content = format_notice("feedback", payload)
        self.assertEqual(subject, "[Lumen] Nouveau signalement joueur · Bug")
        self.assertEqual(content, "Catégorie : Bug\nReçu le : 20/12/2026 à 16:19 (heure de Paris)\n"
                                  "Référence : n° 42\n\n"
                                  "https://lumen.nopuna.fr/admin/analytics?section=support")
        for private in ("texte privé", "private@", "Pseudo", "secret"):
            self.assertNotIn(private, subject + content)
        labels = {"rule": "Règle", "difficulty": "Difficulté", "other": "Autre",
                  "question": "Question", "idea": "Suggestion"}
        for category, label in labels.items():
            subject, _ = format_notice("feedback", {**payload, "category": category})
            self.assertTrue(subject.endswith(" · " + label))

    def test_feedback_alert_falls_back_to_utc_without_time_zone_data(self):
        from zoneinfo import ZoneInfoNotFoundError
        with patch("lumen_activity_mail.ZoneInfo", side_effect=ZoneInfoNotFoundError("absent")):
            _, content = format_notice("feedback", {"category": "idea", "reference": 7,
                                                    "received_at": "2026-12-20T15:19:07Z"})
        self.assertIn("Reçu le : 2026-12-20T15:19:07+00:00", content)

    def test_feedback_alert_rejects_unknown_category_or_reference(self):
        base = {"category": "bug", "received_at": "2026-12-20T15:19:07Z", "reference": 42}
        for bad in ({"category": "spam"}, {"reference": "42"}, {"reference": 0},
                    {"reference": True}, {"reference": 10**12 + 1}):
            with self.assertRaises((KeyError, ValueError)):
                format_notice("feedback", {**base, **bad})

    def test_feedback_alerts_are_on_by_default_and_can_be_turned_off(self):
        env = {"LUMEN_ACTIVITY_KINDS": "purchase,daily_summary",
               "LUMEN_ACTIVITY_START": "2026-11-21T00:00:00Z",
               "LUMEN_ACTIVITY_SUPABASE_URL": "https://fixture.supabase.co",
               "LUMEN_ACTIVITY_SENDER": "app@example.test",
               "LUMEN_ACTIVITY_RECIPIENT": "activity@example.test",
               "LUMEN_DAILY_SUMMARY_RECIPIENT": "digest@example.test"}
        self.assertEqual(configuration(env)["kinds"], ["purchase", "daily_summary", "feedback"])
        self.assertEqual(configuration({**env, "LUMEN_ACTIVITY_KINDS": "feedback,purchase"})["kinds"],
                         ["feedback", "purchase"])
        self.assertNotIn("feedback", configuration({**env, "LUMEN_FEEDBACK_MAIL_ENABLED": "0"})["kinds"])
        self.assertNotIn("feedback", configuration({**env, "LUMEN_FEEDBACK_MAIL_ENABLED": "0",
                                                    "LUMEN_ACTIVITY_KINDS": "feedback,purchase"})["kinds"])

    def test_drain_sends_feedback_alert_to_the_activity_recipient(self):
        delivered, completions = [], []
        events = [{"id": "1", "lease": "lease-1", "kind": "feedback",
                   "payload": {"category": "question", "received_at": "2026-12-20T15:19:07Z",
                               "reference": 9, "message": "jamais envoyé"}}]

        def send(data):
            delivered.append(data)
            return 201, {"messageId": "fake"}

        config = {"since": "2026-11-21T00:00:00Z", "kinds": ["feedback"], "batch": 3,
                  "daily": 100, "recipient": "admin@example.test", "sender": "app@example.test",
                  "digest_recipient": "digest@example.test"}
        outcomes = drain(lambda _: events, lambda result: completions.append(result) or True, send, config)
        self.assertEqual(outcomes, {"accepted": 1})
        self.assertEqual(delivered[0]["to"], [{"email": "admin@example.test"}])
        self.assertEqual(delivered[0]["subject"], "[Lumen] Nouveau signalement joueur · Question")
        self.assertNotIn("jamais envoyé", json.dumps(delivered[0], ensure_ascii=False))
        self.assertEqual(completions[0]["p_lease"], "lease-1")

    def test_config_rejects_non_supabase_destination(self):
        with self.assertRaises(ValueError):
            configuration({"LUMEN_ACTIVITY_SUPABASE_URL": "https://unexpected.example.test"})


if __name__ == "__main__":
    unittest.main()
