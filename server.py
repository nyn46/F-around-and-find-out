"""Local web server for the FAFO Engine. Listens on this computer only."""
import json
import re
import sys
import threading
import time
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import engine

ROOT = Path(__file__).parent
SITE = ROOT / "site"
RUNS = ROOT / "runs"
JOBS = {}
BUSY = threading.Lock()
RUN_ID = re.compile(r"^[a-z0-9-]{1,80}$")


LADDERS = ROOT / "ladders"


def _load(folder, item_id):
    path = folder / f"{item_id}.json"
    if not RUN_ID.match(item_id) or not path.is_file():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def _save(folder, item_id, data):
    folder.mkdir(exist_ok=True)
    (folder / f"{item_id}.json").write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")


def load_run(run_id):
    return _load(RUNS, run_id)


def save_run(run_id, run):
    _save(RUNS, run_id, run)


def load_ladder(ladder_id):
    return _load(LADDERS, ladder_id)


def save_ladder(ladder_id, ladder):
    _save(LADDERS, ladder_id, ladder)


def start_job(work, kind="run"):
    """Run one engine job at a time in the background; returns the job id or None if busy.

    kind tells the site which page to open when the job is done: "run" or "ladder".
    """
    if not BUSY.acquire(blocking=False):
        return None
    job_id = uuid.uuid4().hex[:12]
    job = JOBS[job_id] = {"status": "running", "activity": [], "started": time.time(), "kind": kind}

    def target():
        try:
            job["run_id"] = work(job["activity"].append)
            job["status"] = "done"
        except Exception as exc:  # shown to the user on the loading screen
            job["status"], job["error"] = "error", str(exc)
        finally:
            BUSY.release()

    threading.Thread(target=target, daemon=True).start()
    return job_id


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, fmt, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def local_request(self):
        """Refuse DNS-rebinding and cross-site calls: only this computer's own page may talk to us."""
        port = self.server.server_address[1]
        allowed = {f"127.0.0.1:{port}", f"localhost:{port}"}
        origin = self.headers.get("Origin")
        return self.headers.get("Host") in allowed and (
            origin is None or origin.removeprefix("http://") in allowed)

    def reply(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self.local_request():
            return self.reply(403, {"error": "forbidden"})
        path = self.path.split("?")[0]
        if path == "/api/profile":
            return self.reply(200, {"profile": engine.read_profile()})
        if path == "/api/runs":
            RUNS.mkdir(exist_ok=True)
            files = sorted(RUNS.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
            runs = []
            for f in files:
                run = load_run(f.stem)
                if run:
                    runs.append({"id": f.stem} | {k: run.get(k) for k in ("title", "tagline", "curiosity", "hero_tag")})
            return self.reply(200, runs)
        if path.startswith("/api/runs/"):
            run = load_run(path.rsplit("/", 1)[1])
            return self.reply(200, run) if run else self.reply(404, {"error": "not found"})
        if path == "/api/ladders":
            LADDERS.mkdir(exist_ok=True)
            files = sorted(LADDERS.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
            ladders = []
            for f in files:
                ladder = load_ladder(f.stem)
                if ladder:
                    ladders.append({"id": f.stem, "goal": ladder["goal"], "count": len(ladder["asks"]),
                                    "tag": ladder["asks"][0]["tag"] if ladder["asks"] else "travel"})
            return self.reply(200, ladders)
        if path.startswith("/api/ladders/"):
            ladder = load_ladder(path.rsplit("/", 1)[1])
            return self.reply(200, ladder) if ladder else self.reply(404, {"error": "not found"})
        if path.startswith("/api/jobs/"):
            job = JOBS.get(path.rsplit("/", 1)[1])
            return self.reply(200, job) if job else self.reply(404, {"error": "not found"})
        return super().do_GET()

    def do_POST(self):
        header = self.headers.get("Content-Length", "0")
        length = int(header) if header.isdigit() else 0
        # Read before refusing: Windows resets the connection if we reply with the body unread.
        raw = self.rfile.read(min(length, 20_000))
        if not self.local_request():
            return self.reply(403, {"error": "forbidden"})
        if self.headers.get("Content-Type", "").split(";")[0] != "application/json":
            return self.reply(415, {"error": "JSON only"})
        if length > 20_000:
            return self.reply(413, {"error": "too long"})
        try:
            body = json.loads(raw)
        except ValueError:
            return self.reply(400, {"error": "bad JSON"})

        if self.path == "/api/profile":
            engine.write_profile(str(body.get("profile", ""))[:3000])
            return self.reply(200, {"saved": True})

        if self.path == "/api/run":
            curiosity = str(body.get("curiosity", "")).strip()[:500]
            if not curiosity:
                return self.reply(400, {"error": "Type a curiosity first."})

            def work(note):
                run = engine.create_run(curiosity, note)
                slug = re.sub(r"[^a-z0-9]+", "-", curiosity.lower()).strip("-")[:50] or "run"
                run_id = f"{slug}-{uuid.uuid4().hex[:4]}"
                save_run(run_id, run)
                return run_id

        elif self.path == "/api/evolve":
            run_id = str(body.get("id", ""))
            run = load_run(run_id)
            notes = str(body.get("notes", "")).strip()[:4000]
            if not run or not notes:
                return self.reply(400, {"error": "Log what happened first."})
            done = {d for d in body.get("done", []) if isinstance(d, int)}

            def work(note):
                save_run(run_id, engine.evolve_run(run, done, notes, note))
                return run_id

        elif self.path == "/api/ladder":
            goal = str(body.get("goal", "")).strip()[:500]
            if not goal:
                return self.reply(400, {"error": "Say what you want to ask for first."})

            def work(note):
                ladder = engine.create_ladder(goal, note)
                slug = re.sub(r"[^a-z0-9]+", "-", goal.lower()).strip("-")[:40] or "ladder"
                ladder_id = f"{slug}-{uuid.uuid4().hex[:4]}"
                save_ladder(ladder_id, ladder)
                return ladder_id

        elif self.path == "/api/ladder/more":
            ladder_id = str(body.get("id", ""))
            ladder = load_ladder(ladder_id)
            if not ladder:
                return self.reply(404, {"error": "not found"})

            def work(note):
                save_ladder(ladder_id, engine.more_asks(ladder, note))
                return ladder_id

        elif self.path == "/api/poster":
            run_id = str(body.get("id", ""))
            run = load_run(run_id)
            if not run:
                return self.reply(404, {"error": "not found"})

            def work(note):
                save_run(run_id, engine.make_poster(run, note))
                return run_id

        else:
            return self.reply(404, {"error": "not found"})

        job_id = start_job(work, "ladder" if self.path.startswith("/api/ladder") else "run")
        if not job_id:
            return self.reply(409, {"error": "The engine is already running. Give it a minute."})
        return self.reply(202, {"job": job_id})


def make_server(port):
    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8190
    print(f"FAFO Engine: http://127.0.0.1:{port}")
    make_server(port).serve_forever()
