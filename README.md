# Sassy Caddie

A voice-activated, AI-powered golf caddie that calculates club selection and roasts you, powered by xAI's Grok model.

## Prerequisites

- Python 3.9+
- An xAI API key — get one at [console.x.ai](https://console.x.ai)
- **Chrome on Android** (required for Web Speech API — Safari/Firefox do not support it reliably)

## Setup

### 1. Install Python dependencies

```bash
cd backend
pip install -r requirements.txt
```

### 2. Configure your API key

```bash
cd backend
copy .env.example .env
```

Open `backend/.env` and replace `your_xai_api_key_here` with your real key:

```
XAI_API_KEY=xai-xxxxxxxxxxxxxxxxxxxxxxxx
```

### 3. Run the server

From the `backend/` directory:

```bash
uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

`--host 0.0.0.0` makes it reachable from your phone over Wi-Fi.
`--reload` auto-restarts on code changes (remove for production).

### 4. Open on your phone

Find your PC's local IP address:

**Windows (PowerShell):**
```powershell
ipconfig
# Look for "IPv4 Address" under your Wi-Fi adapter, e.g. 192.168.1.42
```

**Mac/Linux:**
```bash
ifconfig | grep "inet " | grep -v 127.0.0.1
```

Open **Chrome** on your Android phone and go to:

```
http://192.168.1.42:8000
```

(Replace with your actual IP.)

## Using the App

1. Tap the big green **Ask Gus** button
2. Say your shot situation — examples:
   - *"I'm 135 yards out in the rough"*
   - *"150 yards, clean fairway, slight headwind"*
   - *"115 yards from a fairway bunker"*
3. Gus analyzes your lie, adjusts yardage, picks the right club, and roasts you
4. The response is read aloud over whatever audio device you're connected to (Bluetooth speaker, earbuds, etc.)
5. Tap again while Gus is speaking to interrupt him

## HTTPS / Microphone on Local Network

Android Chrome requires HTTPS for microphone access on non-`localhost` URLs. If the mic button doesn't work over your local IP, choose one of these options:

### Option A — ngrok (easiest, free tier available)

```bash
# Install from https://ngrok.com/download, then:
ngrok http 8000
```

Open the `https://xxxx.ngrok-free.app` URL on your phone.

### Option B — mkcert (local trusted certificate)

```bash
# Install mkcert: https://github.com/FiloSottile/mkcert
mkcert -install
mkcert localhost 127.0.0.1 YOUR_LOCAL_IP

# Then run uvicorn with TLS:
uvicorn app:app --host 0.0.0.0 --port 8000 \
  --ssl-keyfile=localhost+2-key.pem \
  --ssl-certfile=localhost+2.pem
```

## Project Structure

```
Caddy/
├── backend/
│   ├── app.py              # FastAPI server — xAI proxy + static file serving
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── index.html          # Single-page app shell
│   ├── styles.css          # Dark golf theme + button animations
│   └── app.js              # Web Speech API, fetch, TTS logic
└── README.md
```

## Customization

All player data and persona live in `backend/app.py`:

- **Club yardages** — edit the yardage list in `SYSTEM_PROMPT`
- **Caddie persona / tone** — modify the system prompt instructions
- **Model** — change `"grok-2-1212"` to any xAI model in the `/api/caddie` endpoint
- **Temperature** — `0.9` keeps responses varied and punchy; lower it for more consistent advice

## Troubleshooting

| Symptom | Fix |
|---|---|
| "XAI_API_KEY not set" error | Make sure `backend/.env` exists and has your key; restart the server |
| Mic doesn't activate | Use Chrome on Android; accept the mic permission prompt; try HTTPS via ngrok |
| No audio playback | Check phone volume; ensure no silent/DND mode; Bluetooth speaker must be connected before the page loads |
| Speech cuts out mid-sentence | Chrome mobile bug — the app has a keep-alive workaround, but very long responses may still truncate |
| `ModuleNotFoundError` | Run `pip install -r requirements.txt` inside the `backend/` folder |
