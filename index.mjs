import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const EXT_TO_MIME = {
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".aac": "audio/mp4",
  ".wav": "audio/wav",
  ".webm": "audio/webm",
  ".flac": "audio/flac",
};

const GEMINI_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent";

export default definePluginEntry({
  id: "transcribe-audio",
  name: "Transcribe Audio",
  description:
    "Transcribe audio files via Google Gemini Flash (latest). Read-only narrow tool (no shell access).",

  register(api) {
    api.registerTool({
      name: "transcribe_audio",
      label: "Transcribe Audio",
      description:
        "Transcribe a voice or audio file to text using Google Gemini Flash (latest). Accepts common formats (ogg, mp3, m4a, wav, webm, flac). When a speaker mixes languages, preserves each part in its original language (no translation). Use for WhatsApp voice notes from family and friends, especially Telugu.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          filePath: {
            type: "string",
            description:
              "Absolute path to the audio file inside the container (e.g., /home/node/.openclaw/media/inbound/<jid>/<messageId>.ogg).",
          },
          languageHint: {
            type: "string",
            description:
              "Optional language hint (e.g., 'Telugu', 'Hindi', 'English', 'Telugu or Hindi'). Defaults to 'Telugu'.",
          },
        },
        required: ["filePath"],
      },
      async execute(_toolCallId, params) {
        const filePath = String(params?.filePath ?? "");
        const languageHint = params?.languageHint
          ? String(params.languageHint)
          : "Telugu";

        if (!filePath) {
          return {
            content: [{ type: "text", text: "ERROR: filePath is required." }],
            details: { ok: false, reason: "missing-filePath" },
          };
        }

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          return {
            content: [
              {
                type: "text",
                text: "ERROR: GEMINI_API_KEY is not set in the container environment.",
              },
            ],
            details: { ok: false, reason: "no-api-key" },
          };
        }

        let audio;
        try {
          audio = await readFile(filePath);
        } catch (err) {
          return {
            content: [
              {
                type: "text",
                text: `ERROR: cannot read audio file at ${filePath}: ${err.message}`,
              },
            ],
            details: { ok: false, reason: "read-failed", filePath },
          };
        }

        const ext = extname(filePath).toLowerCase();
        const mime = EXT_TO_MIME[ext] ?? "audio/ogg";
        const b64 = audio.toString("base64");

        const prompt = `Transcribe the audio verbatim in whatever language(s) the speaker actually uses. Do NOT translate. If the speaker uses multiple languages, preserve the original language for each part. Hint (may be wrong): the speaker is likely speaking ${languageHint}. If that hint is wrong, IGNORE it and transcribe the actual language you hear. Output ONLY the transcript with no preamble, no labels, no commentary.`;

        const body = {
          contents: [
            {
              parts: [
                { text: prompt },
                { inlineData: { mimeType: mime, data: b64 } },
              ],
            },
          ],
        };

        let response;
        try {
          response = await fetch(GEMINI_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify(body),
          });
        } catch (err) {
          return {
            content: [
              { type: "text", text: `ERROR: Gemini request failed: ${err.message}` },
            ],
            details: { ok: false, reason: "fetch-failed" },
          };
        }

        if (!response.ok) {
          let errText = "";
          try {
            errText = (await response.text()).slice(0, 500);
          } catch {
            // ignore
          }
          return {
            content: [
              {
                type: "text",
                text: `ERROR: Gemini HTTP ${response.status}: ${errText}`,
              },
            ],
            details: {
              ok: false,
              reason: "gemini-http",
              status: response.status,
            },
          };
        }

        let data;
        try {
          data = await response.json();
        } catch (err) {
          return {
            content: [
              { type: "text", text: `ERROR: cannot parse Gemini response: ${err.message}` },
            ],
            details: { ok: false, reason: "parse-failed" },
          };
        }

        const transcript =
          data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        if (!transcript) {
          return {
            content: [
              {
                type: "text",
                text: "ERROR: Gemini returned no transcript text. Response may have been blocked or empty.",
              },
            ],
            details: {
              ok: false,
              reason: "empty-response",
              finishReason: data?.candidates?.[0]?.finishReason ?? null,
            },
          };
        }

        return {
          content: [{ type: "text", text: transcript.trim() }],
          details: {
            ok: true,
            filePath,
            languageHint,
            mime,
            bytes: audio.length,
          },
        };
      },
    });

    api.logger?.info?.("transcribe-audio: registered tool transcribe_audio");
  },
});
