# FreeLLMAPI on Mobile 📱

Install and run FreeLLMAPI **directly on your Android phone** using Termux — no computer needed.

> **Experimental, community-supported.** FreeLLMAPI runs locally on the phone. On Android it uses Node's built-in SQLite driver, so no Android NDK toolchain is required.

---

## Before you start

You need:

- **Android 7 or newer**
- **~1 GB free storage**
- **Termux** — install it from [F-Droid](https://f-droid.org/packages/com.termux/) (the Play Store build is outdated — don't use it)
- **Node.js 22.13 or newer** (Node 24 LTS recommended) — installed in Step 2

> ⚠️ Don't mix Termux or add-on packages from different stores. Use F-Droid for everything.

---

## Step-by-step install

### Step 1 — Install Termux

1. Install **F-Droid** from <https://f-droid.org> (if you don't have it).
2. Open F-Droid and search for **Termux**.
3. Tap **Install**.

### Step 2 — Update Termux and install Node.js

Open Termux and paste these commands one at a time (tap the text to copy, then paste into Termux with **long-press → Paste**):

```bash
pkg update
```

```bash
pkg upgrade -y
```

```bash
pkg install -y nodejs-lts git
```

Check that Node is new enough:

```bash
node --version
```

It should print **v22.13 or newer** (v24.x is ideal).

### Step 3 — Download FreeLLMAPI

```bash
git clone https://github.com/tashfeenahmed/freellmapi.git
```

```bash
cd freellmapi
```

### Step 4 — Install dependencies

```bash
npm install --no-audit --no-fund
```

> 💡 An installation warning for the optional `better-sqlite3` package is **harmless on Android** — ignore it.
> If npm asks you to approve dependency install scripts, approve the `esbuild` script and run `npm install` again.

### Step 5 — Start FreeLLMAPI

```bash
npm run dev
```

Leave this running. You should see the server start in the Termux terminal.

### Step 6 — Open the dashboard

On your phone's browser, open:

```
http://localhost:5173
```

The API is available at `http://localhost:3001/v1`.

---

## First-run setup (on your phone)

1. Open <http://localhost:5173> in your phone browser.
2. Create your dashboard account (email + password).
3. Go to the **Keys** page → add your provider keys (Google, Groq, Cerebras, etc.).
4. Reorder the **Fallback Chain** on the Models page to your taste.
5. Copy your unified API key (`freellmapi-…`) from the **Keys** page header.

That's it — your phone is now a free LLM gateway. 🎉

---

## Keep it running in the background

Android may suspend Termux when the screen turns off. To keep the server alive:

1. Install the **Termux:API** add-on from the **same store** as Termux (F-Droid).
2. In Termux, run:

```bash
pkg install -y termux-api
```

```bash
termux-wake-lock
```

3. Also go to **Android Settings → Apps → Termux → Battery → Unrestricted** (disable battery optimization).

When you stop the server, release the lock:

```bash
termux-wake-unlock
```

---

## Access from another device (optional)

> ⚠️ The dashboard contains API keys and admin controls. Only expose it on a **trusted network**.

Stop the server first (Ctrl+C), then start it in LAN mode:

```bash
HOST=0.0.0.0 npm run dev:lan
```

Find your phone's Wi-Fi IP:

```bash
ip addr show wlan0
```

Then open `http://PHONE_IP:5173` from another device on the same Wi-Fi.

> 🚫 Do **not** port-forward these dev servers directly to the internet. For remote access, use a private VPN like Tailscale.

---

## Using your phone gateway from apps

Any OpenAI-compatible app can use your phone as the gateway:

- **Base URL:** `http://localhost:3001/v1` (on the same phone)
- **API key:** your `freellmapi-…` unified key
- **Model:** `auto` (router picks the best free model)

Quick test with curl (in Termux):

```bash
curl http://localhost:3001/v1/chat/completions \
  -H "Authorization: Bearer freellmapi-your-unified-key" \
  -H "Content-Type: application/json" \
  -d '{"model": "auto", "messages": [{"role": "user", "content": "hi"}]}'
```

---

## Updating

Stop the server (Ctrl+C), then:

```bash
git pull --ff-only
```

```bash
npm install --no-audit --no-fund
```

```bash
npm run dev
```

---

## Troubleshooting

**`node:sqlite` is unavailable**
Node is too old. Upgrade:

```bash
pkg update
pkg upgrade -y
pkg install -y nodejs-lts
```

Then check `node --version` (needs 22.13+).

**`concurrently: not found`**
Dependencies didn't finish installing. Run again:

```bash
npm install --no-audit --no-fund
```

**Port already in use**
Stop the process using port 3001 or 5173, or change `PORT` in the repo's `.env` file.

**Process stops when the screen turns off**
Use `termux-wake-lock` and disable battery optimization for Termux (see [Keep it running](#keep-it-running-in-the-background)).

**When reporting an issue**
Include: Android version, Termux source + version, device architecture, `node --version`, and the full error output.

---

## iPhone / iOS?

FreeLLMAPI **can't run as a server on iOS** (no Termux equivalent). But you can still use your iPhone as a **client**:

1. Run FreeLLMAPI on a computer, Raspberry Pi, or Android phone (this guide).
2. On your iPhone, point any OpenAI-compatible app to `http://<server-ip>:3001/v1` with your unified key.

---

## Prefer a computer?

If you have a PC or laptop, the [one-liner install](../README.md#quick-start-recommended) is faster and more reliable than running on a phone. The phone setup is great for experimentation or a portable gateway.

---

*Mobile guide for [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi) (MIT © Tashfeen Ahmed). Based on the upstream [Android (Termux) installation docs](https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/install/02-android-termux.md). Personal experimentation only.*
