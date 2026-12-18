# How Avadhāna uses GPT-Live 1.2

[Play in a browser](https://az9713.github.io/gpt-live-1.2-demo/avadhana/) · [Set up GPT-Live](README.md#run-the-gpt-live-coach) · [Read about Avadhāna](AVADHANA.md)

The first prompt asks you to remember an elephant, a moon and a bicycle. An AI can turn that into an entertaining conversation. The application still needs to know exactly which words you saw, how many bells sounded and which question is pending. We divide the work accordingly. The game controls the sequence and checks. The model performs the coach’s part.

## Browser speech and live conversation

| Question | Free browser voice | Local GPT-Live |
| --- | --- | --- |
| Who speaks? | The browser's speech synthesizer reads authored prompts. | OpenAI's `gpt-live-1.2` generates audio. |
| Who listens? | Optionally, browser dictation for one answer at a time. | The model receives a continuous mono audio stream during the live session. |
| Can it react to a joke? | It follows the script. | It can respond to what it hears and continue listening while speaking. |
| Who advances a card? | The player taps Continue or uses Ctrl+Enter. | The same controls work, plus optional detection of “next card” in the incoming transcript. |
| Who pays OpenAI? | Nobody. The page makes no OpenAI requests. | The operator of the local server uses their own API account. |
| Where is the key? | There is no key. | Only the Python process reads the local .env file. |

[GitHub Pages serves static files](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). A secret placed in client-side JavaScript, including one substituted during a build, is visible to visitors. [OpenAI’s key safety guidance](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety) is why the hosted edition never takes an API key.

The HTML defaults to `data-mode="browser"`. The static page skips the status request and uses no voice WebSocket. [speech.js](../../docs/avadhana/speech.js) calls [SpeechSynthesis](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis) and, only on an explicit tap, [SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) if available. Some browsers send speech to a provider. Playback and dictation can be disabled or unavailable independently. All cards remain playable as text.

When the local Python server serves that same HTML, it substitutes the mode value `live`. This selects the GPT-Live UI. The flag is a presentation choice. **The security boundary is the local server**, its loopback bindings, allowed routes and origin checks. Changing a flag in a hosted page cannot create a backend.

## The shared WebRTC gateway

[Reader setup](../../gateway/README.md) · [Browser adapter](../../docs/shared/gateway.js) · [Access and approval](../../gateway/worker.js) · [Session policy](../../gateway/projects.js) · [Meter](../../gateway/meter.js)

The Pages edition also offers a paid GPT-Live path through a reader-owned Cloudflare Worker. It can react to answers and handle “next card” like the local coach. It uses [OpenAI’s WebRTC setup](https://developers.openai.com/api/docs/guides/voice-webrtc).

```mermaid
sequenceDiagram
    participant G as Game on Pages
    participant W as Personal Worker window
    participant D as Worker and Durable Object
    participant O as OpenAI
    G->>G: Prepare muted mic, data channel and offer
    G->>W: Open owner sign-in window
    W->>G: Ready
    G->>W: Audio SDP, project and choices
    W->>W: Owner approves estimated cost
    W->>D: Same-origin POST /start
    D->>D: Verify identity, validate, reserve time, set alarm
    D->>O: POST /v1/live/sessions
    O-->>D: Session ID and SDP answer
    D-->>W: Answer and remaining time
    W-->>G: Pinned postMessage, then close window
    O-->>G: session.started
    G->>O: Card via session.instructions.append
    O-->>G: WebRTC audio and captions
    G->>O: session.close
    O-->>G: session.closed and usage
    D->>O: At cutoff, attach and close if still active
```

The game opens a separate window from a user gesture so Cloudflare can authenticate in a first-party context. Both windows check the sender window and the exact origin. The browser cannot directly call the Worker’s paid endpoint cross-origin. The Worker checks the platform identity, owner email, request origin, content type and approval header. It discards unrecognized fields, fixes the model, disables storage and tools, and limits data-channel commands to cue updates and closure. The control window displays defaults from the project registry. The app never requests an API key.

The HTTP call starts GPT-Live. Sending a duplicate `session.start` would be an error. The adapter waits for `session.started`, then passes the same events to the game as the Python adapter. WebRTC negotiates audio, so this path skips the PCM worklet. Transcript deltas update the editable answer and caption. At the end the browser stops its mic and waits up to ten seconds for final usage.

The SQLite-backed Durable Object provides one reservation across all registered projects. It records the call ID server-side. At the deadline its [alarm](https://developers.cloudflare.com/durable-objects/api/alarms/) opens a short [sideband WebSocket](https://developers.openai.com/api/docs/guides/voice-server-controls) to close a still-running session. It never forwards reflected audio. An already-ended session can return 404. Failed closures retain the slot for retry. See [costs and failure modes](../../gateway/README.md#cost-and-limits).

## Follow one local Python session

```mermaid
sequenceDiagram
    participant P as Player
    participant B as Browser
    participant S as Python bridge
    participant M as GPT-Live 1.2
    P->>B: Enable mic and start
    B->>S: Open /live with level and coach
    S->>S: Check origin, caller, budget and concurrency
    S->>M: Authenticated WebSocket and session.start
    M-->>S: session.started
    S-->>B: ready
    B->>S: Card text from the seeded deck
    S->>M: session.instructions.append
    par Player speaks
        B->>S: Binary PCM packets
        S->>M: session.input_audio.append
    and Coach speaks
        M-->>S: Audio and transcript deltas
        S-->>B: PCM playback and captions
    end
    B->>B: Review local answers
    B->>S: Review summary
    S->>M: Brief closing cue
    S->>M: session.close
    M-->>S: session.closed with final seconds
    S-->>B: Final usage and status
```

### 1. Set the rules before the call

[app.js](../../docs/avadhana/app.js) requests `/status` on the local edition to display the price and remaining local allowance. The response includes a boolean for key availability and numeric limits. No credential is returned. The player chooses the challenge and coach, then grants microphone permission. If that fails, play can continue with the same cards in free mode.

[voice.js](../../docs/avadhana/voice.js) connects to the app's own `/live` endpoint. A local HTTP page uses `ws`, while the private HTTPS phone route uses `wss`. The browser's first JSON packet carries two zero-based integer indices, for example `{"level":0,"coach":1}`. The server validates the ranges and reserves time before connecting to OpenAI. Clients cannot supply OpenAI headers, select an arbitrary paid model or attach backend tools.

### 2. Start the model once

[server.py](server.py) opens an authenticated primary WebSocket to `wss://api.openai.com/v1/live/sessions`. The Python service sets the authorization header. Its first JSON event is equivalent to the following, with the instruction body abbreviated.

```json
{
  "type": "session.start",
  "session": {
    "model": "gpt-live-1.2",
    "instructions": "Host this round, read the current cue and keep the answers secret.",
    "speech_eagerness": "low",
    "store": false,
    "audio": {
      "format": { "type": "audio/pcm", "rate": 24000 },
      "output": { "voice": "marin" }
    },
    "delegation": { "type": "client" }
  }
}
```

The bridge waits for `session.started` before the first card or audio packet. It allows 12 seconds for that event. The [Live WebSocket guide](https://developers.openai.com/api/docs/guides/voice-websockets?api=live) describes this ordering. The WebRTC HTTP handshake has a different startup sequence.

Why use a WebSocket? One server connection carries audio, steering instructions, transcripts and usage. That makes it straightforward to enforce one active session, control closing and observe metering. The trade-off is extra forwarding and audio conversion. OpenAI recommends [WebRTC for browser media](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live). If low latency or audiovisual work becomes the priority, compare WebRTC with server-side controls. This prototype never opens a camera.

### 3. Choose a personality and add one cue at a time

The eight personas share the Marin voice. Their conversational instructions differ. The mischievous rival can tease a missed detail. The silent observer should read the cue, then wait. Low speech eagerness gives a player room to compose a line. These are behavioral instructions, so occasional interruptions or paraphrases remain possible.

The application sends a new instruction for each card. For example, the server’s `cue_event` creates an event like this one.

```json
{
  "type": "session.instructions.append",
  "delegation_id": null,
  "content": "CARD. Immediately say only this new cue once and wait. <say>What were the three words? Any order is fine.</say>"
}
```

The model has heard the earlier prompts. It is instructed to avoid giving hints and to wait for a new card. Future cards and the full answer key are kept out of the initial prompt. The browser still contains the game data, which is appropriate for private practice. This design would not support a cheat-resistant competition. See [Live prompting](https://developers.openai.com/api/docs/guides/live-prompting).

The eight questioners are eight task roles in one deck. A single model session provides the coach. [Client delegation](https://developers.openai.com/api/docs/guides/live-delegation) leaves tool handling with the application. No Responses backend or paid tools are configured, and the bridge does not execute model-requested actions.

### 4. Carry sound and text in both directions

The microphone runs at the device's native Web Audio rate. [capture.js](../../docs/avadhana/capture.js) takes the first channel and averages sample intervals into 24,000 samples per second, preserving fractional contributions across calls. It clamps to a signed 16-bit range and sends complete 480-sample packets to the main thread.

Each packet represents 480 / 24,000 = **20 milliseconds**, or 960 bytes before base64. That is 50 packets per second and 48,000 unencoded bytes per second of microphone audio. The simple averaging filter prioritizes speech and portability. It is not a studio-grade musical resampler.

| Live event | What the bridge does |
| --- | --- |
| `session.input_audio.append` | Encodes binary microphone data into the JSON event's base64 audio field. |
| `session.output_audio.delta` | Decodes the model's base64 audio and sends binary PCM to the browser. |
| `session.input_transcript.delta` | Sends a text fragment as `heard`. The browser appends it to the editable answer. |
| `session.output_transcript.delta` | Sends a fragment as `caption` for the coach's visible transcript. |
| `session.usage.updated` | Retains the latest cumulative seconds rather than summing snapshots. |
| `session.closed` | Reconciles the reservation with final usage when available. |

The browser queues output audio on an AudioContext timeline. Sending a new cue stops locally queued playback. Under backpressure the browser may skip outgoing audio packets to avoid an ever-growing delay. If a transcript looks incomplete, let it settle, then edit it before continuing.

The voice command is deliberately narrow. The browser checks whether the accumulated transcript ends in “next card”, removes that command and briefly waits before advancing. During a bell sequence, advancement waits for the last signal. You can disable the command if those words are part of your performance.

### 5. Keep the answers in the game

[cards.js](../../docs/avadhana/cards.js) constructs a deterministic deck from a level and seed. The URL fragment `#play/0/0` selects the introductory round. A share code uses a one-based level, so that same round is `1-0`. Neither carries a transcript. A new version of the deck generator could change what a seed produces.

In this example the local answer checks are independent of the coach.

| Turn | Game state | What the player does |
| --- | --- | --- |
| Memory | elephant, moon, bicycle | Imagine a scene. |
| Distraction | No fixed answer | Invent lunch for the traveller. |
| Arithmetic | 23 − 4 × 3 = 11 | Say or enter the last number. |
| Recall | Three required words | Return the words in any order. |

The review detects word presence, some number words, known riddle answers, a prohibited word, ordered items and rhythm groups. Matching is deliberately simple. Alternative spellings, extra words or plausible riddle answers can fool it. **Correct answers** reruns the checks on edited text. No extra model request is required. Stories and poems are shown for reflection. The coach receives short check outcomes and a suggested tip for its final remark. It does not assign an artistic grade.

## Usage and failure handling

The estimate follows the [model's active audio price](https://developers.openai.com/api/docs/models/gpt-live-1.2) of $0.05 per minute. Verify rates before changing the limits. The project uses neither video nor standby pricing.

```text
estimated dollars = confirmed seconds × 0.05 / 60
local time allowance = 5.00 × 60 / 0.05 = 6,000 seconds
```

| Challenge | Voice cutoff | Estimated cost at cutoff |
| --- | ---: | ---: |
| The secret | 90 s | $0.075 |
| The interruption | 140 s | $0.117 |
| The troublesome poet | 220 s | $0.183 |
| An orchestra of distractions | 240 s | $0.200 |
| The gathering | 420 s | $0.350 |

These are admission and timing estimates. Actual pricing and final service-reported time determine charges.

- **Before dialing.** A SQLite transaction checks for an active call and reserves the maximum duration plus 30 seconds. A second tab cannot take the same balance. A call that never starts releases its hold.
- **During play.** A monotonic deadline and usage events bound the session. Muting leaves the connection active. The free countdown is a separate display.
- **At the finish.** The browser mutes the mic during the closing observation and requests a stop after at most 10.5 seconds. End voice, leaving the tab, disconnection or the server deadline can end it sooner.
- **At shutdown.** The bridge stops forwarding new work, sends `session.close` and waits up to ten seconds for the final event. A confirmed result replaces the hold with usage rounded up to a whole second for admission. An unconfirmed session keeps its reservation. A restart marks stale active rows unconfirmed. See [usage and graceful close](https://developers.openai.com/api/docs/guides/live-conversations#usage-and-graceful-close).
- **Scope.** This is a guardrail for one installation and its database. Clearing or replacing the ledger removes that accounting history. Other applications, devices running their own servers and future rate changes fall outside its control. Check the actual account dashboard for charges.

## Privacy and deployment boundaries

The Python service serves an allowlist of static assets. It binds to loopback, checks the host and WebSocket origin, and uses a dedicated optional phone listener with an owner identity check. See the [phone setup](README.md#play-from-your-phone). It is a personal application. Do not expose it as an unauthenticated public proxy.

The project sets `store: false` and keeps no application recordings or saved transcripts. Live audio is processed by OpenAI under the account’s applicable [data controls](https://developers.openai.com/api/docs/guides/your-data). The SQLite file holds timing and accounting state. An optional browser passport stores coach preference, stamps and round count. Hosting a public AI coach would require an operator-funded backend, authentication, abuse controls and a separate billing policy.

## Verify one complete session

Run the [no-spend tests](README.md#test-without-api-spending) first. To check a real connection, start the local edition, select the first round and enable the mic. Confirm that the first spoken prompt matches the card. Say “next card”, then speak a short answer. Watch the editable transcript, mute and unmute, and finish the round. Check the final reported seconds against the Voice & privacy panel. A valid result includes intelligible two-way audio and a settled or explicitly unconfirmed balance. An open socket alone is insufficient.

[Back to the project](README.md) · [Try the key-free version](https://az9713.github.io/gpt-live-1.2-demo/avadhana/)
