# openclaw-transcribe-audio

Narrow audio-transcription tool for [OpenClaw](https://openclaw.ai) agents, powered by Google Gemini Flash.

Exposes a single tool, `transcribe_audio(filePath, languageHint?)`, that returns the verbatim transcript of an audio file. Supports common audio formats (`.ogg`, `.mp3`, `.m4a`, `.wav`, `.webm`, `.flac`). Handles mixed-language speech (e.g., Telugu + English loanwords) and preserves each part in its original language — no translation.

## Why this plugin exists

WhatsApp voice notes land on disk as `audio/ogg` files; agents see only metadata, not the spoken content. The obvious way to transcribe is to shell out to a script via the `exec` tool, but granting an agent `exec` gives it full shell access, which is a large blast radius when the agent is exposed to untrusted inbound messages (family groups, friends, etc.). This plugin exposes *only* transcription — no shell, no network beyond the Gemini endpoint, no env access beyond the declared `GEMINI_API_KEY`.

## Requirements

- OpenClaw `>= 2026.4.15`
- `GEMINI_API_KEY` set in the gateway's environment (Google AI Studio key; the plugin uses the `generativelanguage.googleapis.com` REST endpoint)

## Install

```bash
# From a local clone:
openclaw plugins install ./openclaw-transcribe-audio --dangerously-force-unsafe-install

# Or directly from a git URL (once you have one):
# openclaw plugins install <git-url-to-this-repo> --dangerously-force-unsafe-install
```

The `--dangerously-force-unsafe-install` flag is required because the installer's generic safety scanner flags the "read env var + fetch" pattern as possible credential harvesting. That's exactly what this plugin does — it reads `GEMINI_API_KEY` and sends audio to Gemini for transcription. Inspect `index.mjs` before installing.

Then restart the gateway:

```bash
# If running via docker compose:
docker compose restart openclaw-gateway
```

## Grant access to an agent

By default, any agent whose tool deny-list does not include `transcribe_audio` can invoke it. If you use an allow-list or want to be explicit, add `transcribe_audio` to the agent's allow config.

## Usage

Agents call the tool with:

```
transcribe_audio(
  filePath: "/absolute/path/to/audio.ogg",
  languageHint: "Telugu"   // optional; defaults to "Telugu"
)
```

The `languageHint` is a **bias, not a command** — if the hint is wrong, the model ignores it and transcribes the actual spoken language. Pass whatever your best guess is: `"English"`, `"Hindi"`, `"Telugu or English"`, etc.

## Model

Gemini **`gemini-3-flash-preview`** (multimodal). Change the `GEMINI_URL` constant in `index.mjs` if you prefer a different model (e.g., `gemini-flash-latest`, `gemini-2.5-flash`).

## License

MIT. See `LICENSE`.
