# The Human Academy · A GPT-Live 1.2 studio

[Open the studio](https://az9713.github.io/gpt-live-1.2-demo/academy/) · [Three experiments to try](EXERCISES.md) · [Browser code](../../docs/academy/) · [Worker setup](../../gateway/README.md)

The oral examiner asks how entropy can rise under reversible dynamics. The student says there are more *ways* for a system to be disordered. The next question is about that one word. Can the student say precisely what they are counting?

This demo explores what happens when an application gives [GPT-Live 1.2](https://developers.openai.com/api/docs/models/gpt-live-1.2) a role and lets it conduct a conversation. Twenty roles share one implementation. Change a paragraph and the same voice connection can rehearse a scene, challenge a proof or help you recover a memory.

[![Academy prompt editor, timing and cost controls](preview.png)](https://az9713.github.io/gpt-live-1.2-demo/academy/)

## Explore without an account

1. Click **Hear an oral exam**. Both voices in the 14-second recording are AI-generated. The student line was synthesized with GPT-Live and sent as audio into a second GPT-Live session with the examiner brief and a short-question constraint. The examiner's question and follow-up came from that conversation. We trimmed pauses for playback. The [audio](../../docs/academy/sample.mp3) and [timed captions](../../docs/academy/sample.json) are static. The recording used WebSocket PCM. The live studio uses WebRTC.
2. Return to the studio. Choose a persona from the sidebar or **Browse personas** on a phone. Edit its brief. **Create your own** starts from a blank page and offers a prompt for an interview about your learning goals.
3. Change the level, approach and reply timing. Open **Inspect API**. The preview updates as you edit. Compare two settings before spending any credit. **Copy JSON** includes your brief, so review the contents before sharing.
4. **Save preset** stores a personal copy in this browser. **Export prompt** downloads a plain text brief. You can paste that text into a new persona on another device.

## Start a live session

1. For GitHub Pages, follow the [personal Cloudflare gateway guide](../../gateway/README.md). Owners of the first Avadhāna gateway need to [update the Worker](../../gateway/README.md#use-the-human-academy) once. For an alternative on your own computer, see [Run locally](#run-locally).
2. Set duration to **1 min** for a first test. Choose **Start live session**, check the estimate and prepare your microphone. Supply only your own Worker address on Pages. Allow the new window to open. Confirm the brief and cost in the separate approval window.
3. Return to the studio. Start answering as soon as you have an idea. Try interrupting the coach to change one premise. Both sides can speak over the same connection. The transcript is editable only through corrections you speak or send as further instructions.
4. Open **Inspect API** for the live event stream. Click **Go deeper**, **Give a hint** or **Ask for review**. You can also type a specific direction. The session stays open.
5. **Mute** disables your outgoing microphone track while time continues. **End session** requests final usage. Leaving the tab during an active conversation also requests closure. Keep the tab visible until the final result arrives.
6. Read the review in the transcript. Save it to **Journal** or export a text copy before returning to the studio. The review comes from the same model. Verify scientific claims against reliable references. No separate grader runs.

On iPhone, sign in to your Worker once in Safari and use the same browser profile for the studio. Allow the approval window. Return to the studio after approval and use **Enable audio** if automatic playback is blocked.

## How the API works

### 1. A persona becomes a session

[roles.mjs](../../docs/academy/roles.mjs) contains the 20 starting prompts. [session.mjs](../../docs/academy/session.mjs) builds the session configuration shared by the inspector and the server. The browser supplies a short practice brief and choices. The server validates those choices and constructs a fresh payload with fixed model, audio-only transport, no hosted tools and `store: false`.

| Control | Implementation |
| --- | --- |
| Practice brief, level, approach | Combined into `session.instructions` |
| Patient, Balanced, Eager | `speech_eagerness` of `low`, `medium`, `high` |
| Duration | An application timer and server reservation, separate from the model |
| Give a hint, Go deeper, Ask for review | New `session.instructions.append` commands on the same connection |
| Transcript | Input and output transcript deltas |
| End session | `session.close`, then `session.closed` with usage if available |

[Speech eagerness](https://developers.openai.com/api/docs/guides/live-conversations) changes when the model is inclined to answer during pauses. It is set at session creation. Ask for slower speech in your brief if you want a change in speaking pace.

### 2. Separate authentication from audio

```mermaid
sequenceDiagram
    participant B as Browser
    participant G as Personal gateway
    participant O as OpenAI
    B->>B: Create a muted mic track and oai-events channel
    B->>G: WebRTC offer and practice brief
    G->>G: Owner approval, validate, reserve time
    G->>O: POST /v1/live/sessions with server credential
    O-->>G: Session ID and SDP answer
    G-->>B: SDP answer and remaining time
    O-->>B: session.started
    B->>O: session.instructions.append (opening cue)
    par Full duplex
        B->>O: Microphone audio
        O-->>B: Speech audio
    and Data channel
        O-->>B: Transcript and usage events
        B->>O: Updated instructions
    end
    B->>O: session.close
    O-->>B: session.closed
```

The [WebRTC adapter](../../docs/shared/gateway.js) obtains permission and creates the offer. The [approval window](../../gateway/worker.js) authenticates the owner and shows the intended duration and prompt. The [meter](../../gateway/meter.js) reserves time and exchanges SDP, the description of media and network capabilities, using a server-side credential.

The server-side call has this shape. The inspector replaces real SDP with a placeholder and never receives the authorization header.

```js
const response = await fetch("https://api.openai.com/v1/live/sessions", {
  method: "POST",
  headers: {
    Authorization: "Bearer " + env.OPENAI_API_KEY,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    session: academySession(validatedOffer),
    transport: { type: "webrtc", sdp: validatedOffer.sdp }
  })
});
```

[OpenAI's WebRTC guide](https://developers.openai.com/api/docs/guides/voice-webrtc) explains why the browser waits for `session.started`. The HTTP request already started the session. Audio uses media tracks. The app sends no duplicate `session.start` and does no manual PCM streaming over the data channel.

### 3. Look at a real exchange

During a live test of the oral examiner the inspector showed this sequence. Elapsed times start with mic preparation and vary by connection. Consecutive events of the same type are grouped.

```text
0:01 ← session.started
0:01 → session.instructions.append
0:03 ← session.instructions.appended
0:04 ← session.output_transcript.delta
0:04 → session.instructions.append
0:04 ← session.instructions.appended
0:06 ← session.output_transcript.delta × 3
```

The first outgoing event requested the opening question. The second came from **Give a hint**. An acknowledgement establishes that the direction was received. Listen to the next turn to decide whether the model followed it. The animated curve is illustrative. It reacts to transcript activity and does not measure loudness or latency.

### 4. Cost, limits and privacy

At the [published active audio rate](https://developers.openai.com/api/docs/models/gpt-live-1.2) of $0.05/min, the available 1, 3, 5, 10 and 30 minute choices cost approximately $0.05, $0.15, $0.25, $0.50 and $1.50. The initial 15-second WebRTC charge counts toward the running session. Very short calls or a failed connection after creation can still cost about $0.0125.

The shared gateway allows one active reservation and 6,000 reserved seconds a day per deployment, including a 30-second margin for each admission. Early stops keep the reservation. To release a previous slot, visit your gateway and use **End previous session**. Check [the billing caveats](../../gateway/README.md#cost-and-limits). These estimates cannot guarantee a hard cap across your account.

The server handles prompts and connection details. During emergency cutoff it can receive recent audio through the [sideband](https://developers.openai.com/api/docs/guides/voice-server-controls). The application saves no microphone recordings. Only a preset, Worker address or journal entry you elect to save persists in browser storage. Other scripts on the same origin can access that storage. Delete journal entries and presets using their individual removal controls. Use **Connection settings** to clear the saved address. OpenAI processes live sessions under your project's [data controls](https://developers.openai.com/api/docs/guides/your-data).

## Run locally

This optional route uses Node.js 22.19 or later. Keep the checkout intact.

```sh
git clone https://github.com/az9713/gpt-live-1.2-demo.git
cd gpt-live-1.2-demo/projects/academy
npm ci --ignore-scripts
npm start
```

With no key, this serves the sample and configuration editor. To enable real calls, use a private text editor to create `projects/academy/.env` with the single variable `OPENAI_API_KEY` set to your project key. Restart the server. Alternatively pass the path of an existing private environment file as the sole argument to `node serve.mjs`. Never pass the key itself on the command line.

Open [the loopback studio](http://127.0.0.1:8802/academy/). Leave the terminal open. The [local runner](serve.mjs) serves only allowlisted files and checks browser origin, host and approval headers. It trusts your computer's local users. Never port-forward it or expose it through a public tunnel. Use the Worker for a phone.

The local `usage.local` ledger is separate from a Cloudflare deployment and from Avadhāna's Python server. Keep it in place. It retains time reservations and an active session identifier for closure. Leave the process running through any cutoff. Press Ctrl+C when finished.

## Verify without API spending

From the repository root, use Node and Python with Playwright and Chromium installed.

```sh
node --test gateway/test/worker.test.js gateway/test/academy.test.js
python projects/academy/test_browser.py
python gateway/test/browser.py
npx --yes wrangler@4.176.0 deploy --dry-run
```

The browser tests use synthetic microphone input, actual local WebRTC peers and a simulated Worker approval. Pass `--published` to the Academy test to load the deployed Pages assets while retaining the simulated Worker. These tests do not verify Cloudflare's production login or physical phone audio.
