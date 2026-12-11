import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

import engine
import server


def good_run():
    return {
        "title": "Bali founder",
        "tagline": "t",
        "core_desire": "freedom",
        "hero_tag": "surf",
        "experiments": [
            {k: "x" for k in engine.EXPERIMENT_FIELDS} | {"steps": ["a"], "tag": "cafe"}
            for _ in range(3)
        ],
        "opportunities": [
            {k: "x" for k in engine.OPPORTUNITY_FIELDS} | {"url": "https://example.com/a"}
        ],
        "simulator": {
            "day": [{"time": "7:00", "what": "surf"}],
            "horizons": [{"when": w, "story": "s"} for w in ("30 days", "6 months", "3 years")],
            "optimistic": "o",
            "realistic": "r",
            "downside": "d",
            "reality_check": "c",
        },
        "delusion": {"swaps": [{"want": "w", "now": "n", "kind": "have", "cost": "0"}], "first_today": "f"},
        "missions": [{"title": "m", "detail": "d", "budget": "0", "spark": "skill"} for _ in range(30)],
    }


class ValidateRun(unittest.TestCase):
    def test_complete_run_passes(self):
        self.assertEqual(engine.validate(good_run()), [])

    def test_needs_exactly_three_experiments(self):
        run = good_run()
        run["experiments"].pop()
        self.assertIn("experiments", " ".join(engine.validate(run)))

    def test_needs_thirty_missions(self):
        run = good_run()
        run["missions"] = run["missions"][:12]
        self.assertIn("missions", " ".join(engine.validate(run)))

    def test_missing_section_reported(self):
        run = good_run()
        del run["delusion"]
        self.assertIn("delusion", " ".join(engine.validate(run)))


def good_batch():
    ask = {k: "x" for k in engine.ASK_FIELDS} | {
        "size": 3, "odds": "fair", "target_type": "brand", "tag": "cafe", "url": "https://example.com/c"}
    return {"summary": "s", "asks": [dict(ask) for _ in range(10)]}


class ValidateAsks(unittest.TestCase):
    def test_complete_batch_passes(self):
        self.assertEqual(engine.validate_asks(good_batch()), [])

    def test_needs_ten_asks(self):
        batch = good_batch()
        batch["asks"].pop()
        self.assertIn("asks", " ".join(engine.validate_asks(batch)))

    def test_size_must_be_one_to_five(self):
        batch = good_batch()
        batch["asks"][0]["size"] = 9
        self.assertIn("size", " ".join(engine.validate_asks(batch)))

    def test_missing_field_reported(self):
        batch = good_batch()
        del batch["asks"][4]["pitch"]
        self.assertIn("pitch", " ".join(engine.validate_asks(batch)))

    def test_later_batch_leans_bolder(self):
        first = engine.build_asks_prompt("goal", "profile", 1, [])
        third = engine.build_asks_prompt("goal", "profile", 3, ["Acme"])
        self.assertNotEqual(first, third)
        self.assertIn("Acme", third)


class NoProfile(unittest.TestCase):
    def test_prompts_do_not_assume_anything_about_a_stranger(self):
        for prompt in (engine.build_prompt("what if", "  "), engine.build_asks_prompt("goal", "", 1, [])):
            self.assertIn("Do not assume my city", prompt)

    def test_prompts_use_a_profile_when_given(self):
        prompt = engine.build_prompt("what if", "- Lives in Lisbon.")
        self.assertIn("Lives in Lisbon", prompt)
        self.assertNotIn("Do not assume my city", prompt)


class Links(unittest.TestCase):
    def test_check_links_works_on_asks_too(self):
        batch = good_batch()
        batch["asks"] = [batch["asks"][0] | {"url": u} for u in ("https://a.test", "https://b.test")]
        engine.check_links(batch, probe={"https://a.test": "ok", "https://b.test": "dead"}.__getitem__, key="asks")
        self.assertEqual([a["url"] for a in batch["asks"]], ["https://a.test"])

    def test_refuses_non_web_and_private_addresses(self):
        for url in (
            "javascript:alert(1)",
            "file:///C:/Windows/win.ini",
            "http://127.0.0.1:8190/api/runs",
            "http://localhost/",
            "http://192.168.1.1/",
            "http://[::1]/",
        ):
            self.assertFalse(engine.is_public_url(url), url)

    def test_dead_links_dropped_blocked_links_labelled(self):
        run = good_run()
        base = run["opportunities"][0]
        run["opportunities"] = [base | {"url": u} for u in ("https://a.test", "https://b.test", "https://c.test")]
        verdicts = {"https://a.test": "ok", "https://b.test": "dead", "https://c.test": "unchecked"}
        engine.check_links(run, probe=verdicts.__getitem__)
        self.assertEqual(
            [(o["url"], o["link"]) for o in run["opportunities"]],
            [("https://a.test", "ok"), ("https://c.test", "unchecked")],
        )


class Server(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = server.make_server(0)
        cls.port = cls.httpd.server_address[1]
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()

    def status(self, path, headers=None, data=None):
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data, headers=headers or {})
        try:
            with urllib.request.urlopen(req, timeout=10) as res:
                return res.status
        except urllib.error.HTTPError as err:
            return err.code

    def test_profile_save_read_and_forget(self):
        real = engine.PROFILE
        with tempfile.TemporaryDirectory() as folder:
            engine.PROFILE = Path(folder) / "profile.md"  # never touch the real one
            try:
                url = f"http://127.0.0.1:{self.port}/api/profile"
                read = lambda: json.load(urllib.request.urlopen(url, timeout=10))["profile"]
                save = lambda text: self.status(
                    "/api/profile", {"Content-Type": "application/json"}, json.dumps({"profile": text}).encode())
                self.assertEqual(read(), "")
                self.assertEqual(save("- Lives in Lisbon."), 200)
                self.assertEqual(read().strip(), "- Lives in Lisbon.")
                self.assertEqual(save("   "), 200)
                self.assertFalse(engine.PROFILE.exists())
            finally:
                engine.PROFILE = real

    def test_profile_is_closed_to_other_sites(self):
        body = json.dumps({"profile": "x"}).encode()
        headers = {"Content-Type": "application/json", "Origin": "https://evil.example"}
        self.assertEqual(self.status("/api/profile", headers, body), 403)
        self.assertEqual(self.status("/api/profile", {"Origin": "https://evil.example"}), 403)
        self.assertEqual(self.status("/api/profile", {"Host": "evil.example"}), 403)

    def test_lists_runs(self):
        self.assertEqual(self.status("/api/runs"), 200)

    def test_lists_ladders(self):
        self.assertEqual(self.status("/api/ladders"), 200)
        self.assertEqual(self.status("/api/ladders/nope"), 404)
        self.assertEqual(self.status("/api/ladders/..%2f..%2fprofile"), 404)

    def test_ladder_posts_need_same_site_json(self):
        body = json.dumps({"goal": "x"}).encode()
        for path in ("/api/ladder", "/api/ladder/more"):
            self.assertEqual(self.status(path, {"Content-Type": "application/json", "Origin": "https://evil.example"}, body), 403)
            self.assertEqual(self.status(path, {"Content-Type": "text/plain"}, body), 415)

    def test_foreign_host_header_refused(self):
        self.assertEqual(self.status("/api/runs", {"Host": "evil.example"}), 403)

    def test_cross_site_post_refused(self):
        body = json.dumps({"curiosity": "x"}).encode()
        headers = {"Content-Type": "application/json", "Origin": "https://evil.example"}
        self.assertEqual(self.status("/api/run", headers, body), 403)
        self.assertEqual(self.status("/api/run", {"Content-Type": "text/plain"}, body), 415)

    def test_no_path_traversal(self):
        self.assertEqual(self.status("/..%2fprofile.md"), 404)
        self.assertEqual(self.status("/api/runs/..%2f..%2fprofile"), 404)


if __name__ == "__main__":
    unittest.main()
