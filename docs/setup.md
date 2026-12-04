# FreeLLMAPI — Full Setup Guide

Everything about getting FreeLLMAPI running: the one-liner, Docker Compose, the desktop app, local development, first-run setup, using the API, the CLI, and day-to-day operations.

Upstream: <https://github.com/tashfeenahmed/freellmapi> · Catalog: <https://freellmapi.co/models>

---

## Table of contents

- [What is FreeLLMAPI?](#what-is-freellmapi)
- [Prerequisites](#prerequisites)
- [Option 1: One-liner](#option-1-one-liner)
- [Option 2: Docker Compose](#option-2-docker-compose)
- [Option 3: Desktop app](#option-3-desktop-app)
- [Option 4: From source](#option-4-from-source)
- [📱 Android (Termux) — mobile guide](mobile.md)
- [First-run setup (all methods)](#first-run-setup-all-methods)
- [Using the API](#using-the-api)
- [CLI reference](#cli-reference)
- [Coding agents](#coding-agents)
- [Operations](#operations)
- [Troubleshooting & FAQ](#troubleshooting--faq)

---

## What is FreeLLMAPI?

Every serious AI lab offers a free tier — a few million tokens/month, a few thousand requests/day. On its own each tier is a toy. Stacked together, they add up to roughly **10.1 billion tokens/month** across **736 model families / 1,313 provider endpoints** (87 providers).

FreeLLMAPI collapses that into one OpenAI-compatible endpoint:

- **One `/v1` API** — `/v1/chat/completions`, `/v1/responses`, `/v1/completions`, `/v1/images/generations`, `/v1/videos/generations`, `/v1/audio/speech`, `/v1/audio/transcriptions`, `/v1/embeddings`, `/v1/models`, plus Anthropic `/v1/messages`, native Gemini `/v1beta`, and Ollama emulation.
- **Smart routing** — seven strategies (`auto`, `auto:smart`, `auto:fast`, `auto:reliable`, `auto:balanced`, `auto:cheap`, `auto:<profile>`) rank models by live speed / capability / reliability scores.
- **Automatic failover** — on 429/5xx the router cools that key down and retries the next model in your chain, with key rotation.
- **Per-key rate tracking** — RPM/RPD/TPM/TPD counters per `(platform, model, key)` keep you under every free-tier cap.
- **Encrypted keys** — provider keys are AES-256-GCM encrypted in SQLite; your apps only see a single unified `freellmapi-…` token.
- **Self-updating catalog** — the router syncs a signed model catalog from freellmapi.co twice a day (free installs get the monthly snapshot; premium gets same-day).
- **Dashboard & analytics** — React UI (60 languages) for keys, fallback chain, playground, and p50/p95/TTFT analytics.
- **MCP server** — ChatGPT and other MCP clients can call inference over `/mcp`.

---

## Prerequisites

| Method | Needs |
|---|---|
| One-liner / Docker Compose | Docker + Docker Compose, OpenSSL (for key generation) |
| Desktop app | macOS 12+ (arm64/x64) or Windows 10/11 |
| From source | Node.js `>=20.18.0 <25.0.0`, npm 10+ |

---

## Option 1: One-liner

Docker required. Sets up `~/freellmapi`, generates an encryption key, pulls the image, and starts the container:

```bash
curl -fsSL https://freellmapi.co/install.sh | bash
```

- Prefer to read before piping to bash? The script is at <https://freellmapi.co/install.sh>.
- Re-running is safe: your `.env` (and encryption key) is preserved and the container updates to `:latest`.
- Override defaults with `FREELLMAPI_DIR`, `PORT`, or `HOST_BIND` env vars.

Then open <http://localhost:3001> and continue to [First-run setup](#first-run-setup-all-methods).

**Windows:** the easiest path is the desktop app from the [Microsoft Store](https://apps.microsoft.com/detail/9PBN6G8K2B7F) (signed, so Smart App Control allows it). The Docker steps work in WSL or any bash shell.

**Android:** experimental [Termux guide](https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/install/02-android-termux.md) — or use our mobile-first, copy-paste friendly version: **[docs/mobile.md](mobile.md)** 📱

---

## Option 2: Docker Compose

Runs the API and dashboard together on port 3001 and persists SQLite in a named volume. This repo ships a ready-to-use `docker-compose.yml` — you don't need to clone the upstream repo.

### Using this repo's compose file

```bash
git clone https://github.com/MrSubhoJoy/MrSubhoJoy.git
cd MrSubhoJoy

# 1. Generate an encryption key (keep it safe — losing it loses all stored keys)
ENCRYPTION_KEY="$(openssl rand -hex 32)"
printf "ENCRYPTION_KEY=%s\nPORT=3001\n" "$ENCRYPTION_KEY" > .env

# 2. Start
docker compose up -d

# 3. Follow logs
docker compose logs -f freellmapi
```

Open <http://localhost:3001>.

**Windows (PowerShell):**

```powershell
git clone https://github.com/MrSubhoJoy/MrSubhoJoy.git
cd MrSubhoJoy

$Bytes = New-Object Byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($Bytes)
$ENCRYPTION_KEY = -join ($Bytes | ForEach-Object { "{0:x2}" -f $_ })
"ENCRYPTION_KEY=$ENCRYPTION_KEY`nPORT=3001" | Out-File -Encoding utf8 .env
docker compose up -d
```

### Or clone upstream directly

```bash
git clone https://github.com/tashfeenahmed/freellmapi.git
cd freellmapi
ENCRYPTION_KEY="$(openssl rand -hex 32)"
printf "ENCRYPTION_KEY=%s\nPORT=3001\n" "$ENCRYPTION_KEY" > .env
docker compose up -d
```

### First account & setup code

With the default compose file the port is published only on `127.0.0.1`, so a browser **on this machine** creates the first account with no code.

If the port is open to your LAN (`HOST_BIND=0.0.0.0`), you use plain `docker run`, or a reverse proxy is in front, the sign-up form asks for a one-time setup code. The server prints it at startup:

```bash
docker compose logs freellmapi
# look for: First-run setup code: <code>
```

Enter it in the **Setup code** field. (An `admin` entry in the [declarative startup config](#declarative-startup-config) creates the account instead, and then no code is made.)

### Reaching it from another machine (LAN)

By default the container is published only on `127.0.0.1`, so `http://<server-ip>:3001` won't load from another device. To expose it on your LAN (e.g. a Raspberry Pi at `http://192.168.1.x:3001`):

```bash
HOST_BIND=0.0.0.0 docker compose up -d
```

> Only do this on a trusted network: the proxy is single-user and guarded only by the unified API key.

### Providers unreachable from the container?

A container has its own network stack:

- **Proxy on `127.0.0.1` is not your machine.** Inside the container, loopback is the container itself. If you reach providers through a proxy client on the host (Clash, v2rayN, sing-box, corporate proxy), point FreeLLMAPI at the host instead: `PROXY_URL=socks5h://host.docker.internal:7890`. The bundled compose maps `host.docker.internal` to the host gateway. The proxy must accept connections from outside loopback (Clash: `allow-lan: true`).
- **IPv6-only host needs IPv6 in Docker.** The default bridge is IPv4-only. Enable it in `/etc/docker/daemon.json` with `"ipv6": true`, `"ip6tables": true` and a `"fixed-cidr-v6"` range, then restart Docker.

Test from inside the container:

```bash
docker compose exec freellmapi node -e "fetch('https://generativelanguage.googleapis.com/').then(r=>console.log('ok',r.status)).catch(e=>console.log('fail',e.cause?.code||e.message))"
```

---

## Option 3: Desktop app

A native menu-bar app: the entire router + dashboard running locally from your tray, with a glass popover showing live request stats.

- **Windows:** [Microsoft Store](https://apps.microsoft.com/detail/9PBN6G8K2B7F) (signed, auto-updates) — preferred. Or the unsigned `.exe` installer / portable `.zip` from [Releases](https://github.com/tashfeenahmed/freellmapi/releases/latest) (SmartScreen may warn; verify the SHA-256 hash first — see [Windows warnings guide](https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/install/04-windows-warnings.md)).
- **macOS:** `.dmg` from [Releases](https://github.com/tashfeenahmed/freellmapi/releases/latest) — choose **arm64** (Apple Silicon) or **x64** (Intel). Requires macOS 12 Monterey+.
- **Linux:** AppImage / `.deb` / `.rpm` / `.tar.xz` from Releases.

**No password to set up.** The desktop build signs the dashboard in automatically with a hidden local account. Open it from the tray icon → **Open Dashboard**, or in any browser on the same computer (e.g. `http://127.0.0.1:31415`). The only credential you need is the unified API key from the tray popover (**Copy Key**) or the dashboard **Keys** page.

**Updating:** the installed app updates itself — **⋯ → Check for updates** (or tray → **Check for Updates…**) downloads the new release and offers **Restart to update**. A full database backup (*Pre-update*, Backups page) is written first. The Store build is updated by the Store instead.

**Build from source:**

```bash
npm install
npm install --prefix desktop
npm run desktop:dist          # macOS → desktop/dist-electron/*.dmg
npm run desktop:dist:mac:x64  # Intel Mac
npm run desktop:dist:win      # Windows → *.exe
```

> Windows source builds need [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) ("Desktop development with C++") and Python for native SQLite modules.

---

## Option 4: From source

**Prerequisites:** Node.js `>=20.18.0 <25.0.0`, npm 10+.

```bash
git clone https://github.com/tashfeenahmed/freellmapi.git
cd freellmapi
npm install
ENCRYPTION_KEY="$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')"
printf "ENCRYPTION_KEY=%s\nPORT=3001\n" "$ENCRYPTION_KEY" > .env
npm run dev
```

Open <http://localhost:5173> (Vite dev UI). API calls go through Vite's dev proxy.

> `ENCRYPTION_KEY` is required. When `NODE_ENV` is not `production` and it's unset, the server auto-generates a dev key in a `.encryption-key` file (0600) next to the SQLite DB. Don't rely on that with real keys — set `ENCRYPTION_KEY`.

**LAN access to dev UI:** `npm run dev:lan` (plain `npm run dev -- --host` does *not* work — the root script is a `concurrently` wrapper).

**Production build without Docker:**

```bash
npm run build
node server/dist/index.js     # server + dashboard on :3001
```

### Rotating the encryption key

Stored secrets are AES-256-GCM — changing `ENCRYPTION_KEY` alone makes every stored key fail to decrypt. Re-encrypt first, with the server stopped:

```bash
NEW_KEY="$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')"

cd server
ENCRYPTION_KEY=<old key> npm run rotate-encryption-key -- --new-key "$NEW_KEY" --dry-run  # preview
ENCRYPTION_KEY=<old key> npm run rotate-encryption-key -- --new-key "$NEW_KEY"             # rotate
```

Then put the new key in `.env` and restart. Back up the database first. (Docker image has no `tsx` — use the one-off container command in the [upstream docs](https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/install/01-install.md#rotating-the-encryption-key).)

### Declarative startup config

For repeatable installs, apply a JSON config on every boot via `FREEAPI_CONFIG_PATH=/path/to/freellmapi.config.json` (or `FREEAPI_CONFIG_JSON`). Idempotent — existing keys/providers are updated, not duplicated. See [upstream docs](https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/install/01-install.md#declarative-startup-config) for the schema.

---

## First-run setup (all methods)

1. Open <http://localhost:3001> (or `http://127.0.0.1:31415` for desktop).
2. Create your dashboard account (email + password for server installs; desktop auto-signs-in). If asked for a setup code, read it from the server log: `docker compose logs freellmapi`.
3. Go to the **Keys** page → add provider keys. Each key shows a status dot and last health-check time. Keys are validated on save.
4. Reorder the **Fallback Chain** (Models page) to taste — this is the order plain `auto` follows.
5. Copy your unified API key (`freellmapi-…`) from the **Keys** page header. This is what you point your OpenAI SDK at.
6. Test it — see [Using the API](#using-the-api) or run `python examples/test_api.py`.

---

## Using the API

Base URL: `http://localhost:3001/v1` · Unified key from the dashboard **Keys** page · Interactive docs at `GET /v1/docs` · Spec at `GET /v1/openapi.json`.

### Chat completions

**Python:**

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:3001/v1",
    api_key="freellmapi-your-unified-key",
)

resp = client.chat.completions.create(
    model="auto",
    messages=[{"role": "user", "content": "Summarise the fall of Rome in one sentence."}],
)
print(resp.choices[0].message.content)
print("Routed via:", resp.headers.get("x-routed-via"))
```

**curl:**

```bash
curl http://localhost:3001/v1/chat/completions \
  -H "Authorization: Bearer freellmapi-your-unified-key" \
  -H "Content-Type: application/json" \
  -d '{"model": "auto", "messages": [{"role": "user", "content": "hi"}]}'
```

### Routing strategies (`auto:*`)

| Model string | Meaning |
|---|---|
| `auto` | Your active fallback chain |
| `auto:smart` | Favor highest-intelligence models |
| `auto:fast` | Favor measured speed (throughput + TTFT) |
| `auto:reliable` | Favor recent success rate |
| `auto:balanced` | Default blend (reliability first) |
| `auto:cheap` | Budget-leaning (same blend as balanced — everything is free) |
| `auto:<profile>` | A named fallback-chain profile (e.g. `auto:coding`) |
| `fusion` | Fan out to a panel of models, judge synthesizes one answer |

Synonyms resolve too (`auto:fastest`, `auto:smartest`, …); the whole string is case-insensitive. Unknown profile names return `400`, not a silent fallback.

### Streaming, tools, vision, media

- **Streaming:** `stream=True` in the OpenAI SDK, or `"stream": true` in curl.
- **Tool calling:** OpenAI-style `tools` round-trip across providers (plain-text tool calls are rescued into real `tool_calls`).
- **Vision:** attach images (PNG/JPEG/WebP/GIF) as image content parts; the Playground downscales in-browser.
- **Images / video / speech:** `/v1/images/generations`, `/v1/videos/generations`, `/v1/audio/speech`, `/v1/audio/transcriptions`, `/v1/embeddings`.
- **Anthropic clients:** `/v1/messages` speaks Anthropic's wire format — Claude Code and official Anthropic SDKs run against your free pool.
- **Gemini / Ollama:** native Gemini `/v1beta` (`generateContent`) and opt-in Ollama emulation for Zed, JetBrains, etc.

Full reference with curl + Python examples for every endpoint: <https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/api/01-rest-api.md>

### Response headers

Every response carries `X-Routed-Via: <platform>/<model>` so you can see which provider actually served it.

---

## CLI reference

```bash
npx freellmapi setup-claude --url http://localhost:3001 --api-key <your-key>
```

No install step. The unified key comes from your dashboard (or desktop tray popover).

| Command | Tool |
|---|---|
| `setup-claude` | Claude Code |
| `setup-codex` | Codex CLI |
| `setup-cline` | Cline |
| `setup-continue` | Continue |
| `setup-aider` | Aider |
| `setup-opencode` | OpenCode |
| `setup-goose` | Goose |
| `setup-qwen` | Qwen Code |
| `setup-roo` | Roo Code |
| `setup-kilo` | Kilo Code |
| `setup-crush` | Crush |
| `setup-dsh` | DeepSeek Harness (`dsh`) |
| `setup-mimo` | MiMo Code (`mimo`) |
| `setup-atomcode` | AtomCode (`atomcode`) |
| `setup-openclaw` | OpenClaw |
| `setup-hermes` | Hermes Agent (`hermes`) |
| `setup-pi` | Pi (`pi`) |
| `setup-reasonix` | Reasonix (`reasonix`) |
| `setup-zcode` | ZCode (`zcode`) |
| `setup-zero` | Zero (`zero`) |
| `setup-dyad` | Dyad (prints custom provider values) |
| `setup-cursor` | Cursor |
| `setup-generic` | Any OpenAI-compatible client |
| `launch` | Run Claude Code, credentials injected into child env only |
| `launch-codex` | Run Codex the same way |
| `list` | Print supported tools and base URLs |
| `keys` | Add/list/remove/test provider keys |

**Options:** `--url URL` (default `http://localhost:3001`), `--api-key KEY`, `--profile NAME`, `--model ID`, `--dry-run`. `FREELLMAPI_URL` / `FREELLMAPI_API_KEY` work in place of `--url` / `--api-key`.

**Provider keys from terminal** (needs a dashboard session token — `FREELLMAPI_DASHBOARD_TOKEN` or `--token`; the unified API key cannot authenticate these):

```bash
export FREELLMAPI_URL=http://localhost:3001
export FREELLMAPI_DASHBOARD_TOKEN='<dashboard-session-token>'

npx freellmapi keys add groq                 # hidden prompt
npx freellmapi keys add groq --key '<key>'   # non-interactive
npx freellmapi keys list
npx freellmapi keys test groq
npx freellmapi keys remove groq --id 7
```

Every generator is non-destructive (merges + timestamped backup). `launch` never writes credentials to disk.

---

## Coding agents

Anything that can target an OpenAI-compatible base URL works: set it to `http://localhost:3001/v1` with your unified key. The CLI generators read the models your server is actually serving and write the config each tool expects.

- **Claude Code / Codex:** `npx freellmapi launch` / `launch-codex` keep credentials out of config files entirely.
- **ChatGPT:** connects via a private Secure MCP Tunnel; the `ask_freellmapi` MCP tool routes a task through `/v1/chat/completions`. See [upstream guide](https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/clients/01-agent-clients.md#chatgpt-private-secure-mcp-tunnel).
- **MCP server:** `/mcp` lets agents introspect models, provider health/usage/cache/routing metadata, and the routing strategy mid-session.

Full guide: <https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/clients/01-agent-clients.md>

---

## Operations

### Where your data lives

| Install | Data location |
|---|---|
| Docker (one-liner) | `~/freellmapi/` (`.env` + compose file); SQLite in `freellmapi-data` volume at `/app/server/data` |
| Docker (this repo) | `.env` + `freellmapi-data` volume |
| From source | `.env` + `server/data/freeapi.db` (or `FREEAPI_DB_PATH`) |
| Desktop — Windows | `%APPDATA%\FreeLLMAPI\` |
| Desktop — macOS | `~/Library/Application Support/FreeLLMAPI/` |
| Desktop — Linux | `~/.config/FreeLLMAPI/` |

Desktop data dir holds `freeapi.db` (keys, models, settings — encrypted at rest), `config.json`, and `logs/freeapi.log`. Copy `freeapi.db` + `config.json` to migrate machines.

### Logs

| Install | Command / path |
|---|---|
| Docker Compose | `docker compose logs -f freellmapi` |
| Plain Docker | `docker logs -f <container>` |
| One-liner | `cd ~/freellmapi && docker compose logs -f freellmapi` |
| Source / prod build | The terminal running the server |
| Desktop | `<data dir>/logs/freeapi.log` (tray → **Open Logs Folder**) |

### Updating

- **One-liner:** re-run `curl -fsSL https://freellmapi.co/install.sh | bash` (updates to `:latest`, preserves `.env`).
- **Docker Compose:** `docker compose pull && docker compose up -d`.
- **Desktop:** **⋯ → Check for updates** (auto-check optional; never restarts on its own).
- **Catalog:** the router self-updates its signed model catalog twice a day — no `git pull` needed.

### Backups

SQLite lives in the `freellmapi-data` volume. Keep the same `.env` `ENCRYPTION_KEY` and volume when upgrading. For ephemeral disks, configure an encrypted backup target (`FREEAPI_DB_BACKUP_PATH` / `FREEAPI_DB_BACKUP_URL` + `FREEAPI_DB_BACKUP_KEY`) — see [upstream docs](https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/install/01-install.md#docker-image--operations).

### LAN access

`HOST_BIND=0.0.0.0 docker compose up -d` — trusted networks only. Plain HTTP over LAN works; HTTPS-only security headers come back automatically behind a TLS reverse proxy that forwards `X-Forwarded-Proto`.

### Uninstall

Removing the app never removes your data directory — delete that separately.

```bash
# Docker
docker compose down -v            # -v also drops the freellmapi-data volume
docker image rm ghcr.io/tashfeenahmed/freellmapi:latest
rm -rf ~/freellmapi               # one-liner dir: .env + compose file
```

Leave off `-v` to keep the database for a later reinstall. Desktop: quit from tray, remove the app, then delete the data dir listed above.

---

## Troubleshooting & FAQ

**Do I need a password?**
Desktop: no — it auto-signs-in with a hidden local account. Server installs (Docker, one-liner, `npm run dev`): yes, email + password.

**I forgot my dashboard password (server install).**
Click **Forgot password?** on the login page. There's no email — the one-time code is printed to the server log (`docker compose logs -f freellmapi`), valid for 15 minutes.

**The page hangs from another device.**
The port is bound to `127.0.0.1` by default. Use `HOST_BIND=0.0.0.0 docker compose up -d` on a trusted LAN.

**Providers work on the host but not in the container.**
See [Providers unreachable from the container?](#providers-unreachable-from-the-container) above — usually a host proxy (`PROXY_URL=socks5h://host.docker.internal:7890`) or IPv6.

**Where are the logs?** See [Logs](#logs) above.

**How do I uninstall?** See [Uninstall](#uninstall) above.

**What are the limitations?**
No frontier models, variable latency, no SLA. Effective intelligence dips late in the day as top models hit daily caps and recovers as they reset (most counts are rolling 24h; Google resets at midnight Pacific). Read the honest list in the [architecture docs](https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/architecture/00-high-level-index.md#limitations) before building anything real on this.

**Premium (live catalog)?**
Free installs get the monthly snapshot (each model joins ~30 days after the live feed). Premium ($19/yr or $49 lifetime at [freellmapi.co](https://freellmapi.co)) gets same-day updates. The router itself stays MIT-licensed and fully free either way.

---

*Guide for [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi) (MIT © Tashfeen Ahmed). Personal experimentation only.*
