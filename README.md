# MrSubhoJoy — FreeLLMAPI Setup Guide

> **10.1 billion tokens/month. 87 free LLM providers. 1,313 free model endpoints. One OpenAI-compatible endpoint.**

This repo is a complete setup guide for running **[FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi)** — a local-first gateway that aggregates free tiers from dozens of LLM providers behind a single `/v1` API.

Point any OpenAI-compatible client (or Claude Code, Codex, Aider, Cursor, etc.) at `http://localhost:3001/v1` and it routes transparently across whichever providers you've added keys for — with smart routing, automatic failover on rate limits, and per-key usage tracking so you stay under every free-tier cap.

- Upstream repo: <https://github.com/tashfeenahmed/freellmapi>
- Website / model catalog: <https://freellmapi.co>
- License: MIT (upstream) — personal experimentation only

> 📱 **On a phone?** Run FreeLLMAPI directly on Android with Termux — no computer needed: **[docs/mobile.md](docs/mobile.md)**

---

## Quick start (recommended)

**Prerequisite:** Docker installed and running.

```bash
curl -fsSL https://freellmapi.co/install.sh | bash
```

This sets up `~/freellmapi`, generates an encryption key, pulls the image, and starts the container. Re-running it is safe — your `.env` (and encryption key) is preserved and the container updates to `:latest`.

Then:

1. Open <http://localhost:3001>
2. Create your dashboard account (first visit)
3. Go to the **Keys** page → add your provider keys (Google, Groq, Cerebras, etc.)
4. Reorder the **Fallback Chain** to your taste
5. Copy your unified API key (`freellmapi-…`) from the **Keys** page header

That's it — point your OpenAI SDK at `http://localhost:3001/v1` with that key.

> Prefer to read before piping to bash? The script is at <https://freellmapi.co/install.sh>.

---

## Choose your install method

| Method | Best for | Guide |
|---|---|---|
| **One-liner (Docker)** | Most people, fastest | [docs/setup.md#option-1-one-liner](docs/setup.md#option-1-one-liner) |
| **Docker Compose (this repo)** | Full control, homelab / Raspberry Pi | [docs/setup.md#option-2-docker-compose](docs/setup.md#option-2-docker-compose) |
| **Desktop app** | Windows / macOS, no Docker | [docs/setup.md#option-3-desktop-app](docs/setup.md#option-3-desktop-app) |
| **From source (Node 20+)** | Development / contributing | [docs/setup.md#option-4-from-source](docs/setup.md#option-4-from-source) |
| **📱 Android (Termux)** | Run it on your phone | [docs/mobile.md](docs/mobile.md) |

Full step-by-step for every method, plus LAN access, backups, updating, and troubleshooting: **[docs/setup.md](docs/setup.md)** · Mobile-first guide: **[docs/mobile.md](docs/mobile.md)**

---

## Using the API

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:3001/v1",
    api_key="freellmapi-your-unified-key",
)

response = client.chat.completions.with_raw_response.create(
    model="auto",  # let the router pick; or "auto:fast", "auto:smart", a profile, or a model id
    messages=[{"role": "user", "content": "Summarise the fall of Rome in one sentence."}],
)
completion = response.parse()
print(completion.choices[0].message.content)
print("Routed via:", response.headers.get("x-routed-via"))
```

**curl:**

```bash
curl http://localhost:3001/v1/chat/completions \
  -H "Authorization: Bearer freellmapi-your-unified-key" \
  -H "Content-Type: application/json" \
  -d '{"model": "auto", "messages": [{"role": "user", "content": "hi"}]}'
```

Every response carries an `X-Routed-Via: <platform>/<model>` header so you can see which provider actually served it.

Routing strategies: `auto` (your fallback chain), `auto:smart`, `auto:fast`, `auto:reliable`, `auto:balanced`, or `auto:<profile>` for a named chain.

Ready-to-run test scripts are in [`examples/`](examples/):

```bash
# Python (needs: pip install openai)
python examples/test_api.py

# Node.js (needs: npm install openai)
node examples/test_api.js

# curl
bash examples/test_api.sh
```

Interactive API docs: <http://localhost:3001/v1/docs> (OpenAPI viewer) · spec at `/v1/openapi.json`.

---

## CLI — coding agents in one command

```bash
npx freellmapi setup-claude --url http://localhost:3001 --api-key <your-key>
```

| Command | Tool |
|---|---|
| `setup-claude` | Claude Code |
| `setup-codex` | Codex CLI |
| `setup-cursor` | Cursor |
| `setup-aider` | Aider |
| `setup-opencode` | OpenCode |
| `setup-generic` | Any OpenAI-compatible client |
| `launch` / `launch-codex` | Run agent with credentials injected (never written to disk) |
| `keys add\|list\|remove\|test` | Manage provider keys from the terminal |

Full CLI reference: [docs/setup.md#cli-reference](docs/setup.md#cli-reference)

---

## What's in this repo

```
.
├── README.md              ← you are here
├── docker-compose.yml     ← ready-to-run compose (no need to clone upstream)
├── .env.example           ← copy to .env and fill in ENCRYPTION_KEY
├── docs/
│   ├── setup.md           ← full setup guide (all install methods, ops, FAQ)
│   └── mobile.md          ← 📱 Android (Termux) install guide
└── examples/
    ├── test_api.py        ← Python quick test
    ├── test_api.js        ← Node.js quick test
    └── test_api.sh        ← curl quick test
```

---

## Important notes

- **Local-first, single-user by design.** Your provider keys stay in your SQLite database, AES-256-GCM encrypted at rest, and requests go from your machine directly to the upstream providers you enabled. Your apps only ever see one unified `freellmapi-…` token.
- **Never expose it to the internet.** The default install binds to `127.0.0.1` only. LAN access (`HOST_BIND=0.0.0.0`) is for trusted networks only.
- **Keep your `ENCRYPTION_KEY` safe.** If you lose it, every stored provider key becomes undecryptable. Back up your `.env` and database.
- **Free-tier trade-offs:** no frontier models, variable latency, no SLA. Effective intelligence dips late in the day as top models hit daily caps. Personal experimentation only.

---

## Links

- Upstream README: <https://github.com/tashfeenahmed/freellmapi#readme>
- Install & deploy docs: <https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/install/01-install.md>
- API reference: <https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/api/01-rest-api.md>
- Clients & coding agents: <https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/clients/01-agent-clients.md>
- Model catalog: <https://freellmapi.co/models>
- Releases (desktop apps): <https://github.com/tashfeenahmed/freellmapi/releases/latest>

---

*This repo is a setup guide for FreeLLMAPI (MIT © Tashfeen Ahmed). It does not contain a copy of the upstream codebase — install via the one-liner, Docker, desktop app, or by cloning upstream as described in [docs/setup.md](docs/setup.md).*
