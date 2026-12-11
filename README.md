# FAFO Engine

The more you f*ck around, the more you find out.

Type a "what if" and get a small, real way to try it. A local website that uses Claude to research your curiosity on the live web.

## What you get

- **Experiments:** three cheap, reversible ways to test the idea.
- **Opportunity radar:** real programmes, events and openings, with links the server checks.
- **Parallel life and 30 days:** what the life looks like, and one mission a day to get closer.
- **FAFO log:** write down what happened, then rewrite the remaining days around it.
- **Rejection Accelerator:** up to 30 people or programmes to ask, each with a ready pitch. Nothing is sent for you.
- **Delusion poster:** your dream at full volume, as a 9:16 PNG.

## Requirements

- Python 3 (no packages to install)
- [Claude Code](https://claude.com/claude-code), installed and signed in. The engine runs `claude -p`, so it uses your Claude plan and needs no API key.

## Run it

```
git clone https://github.com/nyn46/F-around-and-find-out.git
cd F-around-and-find-out
cp profile.example.md profile.md
python server.py 8190
```

Then open http://127.0.0.1:8190. On Windows you can double-click `start.cmd` instead.

Edit `profile.md` so the results fit your city, budget and skills. It is optional.

Set `FAFO_MODEL` to use a different Claude model (default: `sonnet`).

## Your data

`profile.md`, `runs/` and `ladders/` stay on your machine and are ignored by git. Your profile and what you type are sent to Claude to generate results.

The server listens on 127.0.0.1 only. It is built for local use, so do not expose it to the internet.

## Tests

```
python -m unittest
```

Photos are loaded from [Pexels](https://www.pexels.com).
