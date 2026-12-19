# 03 · Phase Lab

**[Open the inverted pendulum](https://az9713.github.io/gpt-live-1.2-demo/physics/)** · [Browser source](../../docs/physics/) · [Set up or update a personal Worker](../../gateway/README.md#use-the-physics-lab)

[![An inverted pendulum on a rail with the phase portrait of its recovery](../../docs/physics/preview.png)](https://az9713.github.io/gpt-live-1.2-demo/physics/)

Which way should you move your hand to balance a broom leaning left? Now imagine your hand receives visual information a fraction of a second late. Finally, take away the ability to move sideways. Could vibrating your hand vertically keep the broom upright?

The same pendulum lets you investigate all three questions. You can also test how well an AI separates what it sees from what it infers. The browser integrates the physics locally. GPT-Live has a view of the apparatus and can discuss your experiment. It has no control over the motor.

## Five minutes in the lab

The simulation, **Hear a real vision test**, graphs and CSV export run without a login, microphone or API call. The following are reproducible numerical results from [the tests](test.mjs) using the specified starting conditions, no hand pushes and a rod length of 0.80 m.

| Experiment | Change just one thing | Result | Ask before running |
| --- | --- | --- | --- |
| Balance · 16° | **Auto balance** vs **Manual** | Feedback holds for 10 s. Left alone, the pole reaches 65° in 0.571 s. | Which way should the cart accelerate? Why will it need to reverse? |
| Delay · 8° | 0, 60 and 120 ms | The first two hold for 10 s. At 120 ms the cart hits the rail limit after 1.055 s. | How can corrective feedback feed an oscillation? |
| Kapitza · 12° | 8 vs 16 Hz at 50 mm | The pole falls after 0.874 s at 8 Hz. It remains bounded for 10 s at 16 Hz. | Can a drive with zero mean acceleration change the slow motion? |

1. Choose **Balance** and press **Run**. At rest you can drag the bob or set the initial tilt. Try **Manual** at 0.1× and use the arrow keys or push buttons. Push force also works as an external disturbance to the automatic controller.
2. In **Delay**, set 0 ms and run. **Pin run** freezes the current trace. Set 120 ms and run again. Compare the solid orange trace with the dashed blue one. **Phase space** plots angular velocity against angle. Does the return path shrink toward the origin? The cart still has two hidden coordinates, so a crossing in this projection is possible.
3. In **Kapitza**, hold amplitude fixed and sweep frequency through 12–14 Hz. Observe the fast wobble and the slower envelope separately. Decrease playback speed for a better look. Compare the threshold estimate below with the finite-time result.

Space runs or pauses and **R** resets. The step button advances 1/60 simulated second. Changing geometry, control law, delay or drive restarts the trial. Changing experiment clears the pinned trace. Trials stop at 65° from vertical, 1.35 m in either direction, or 10 simulated seconds. Ten seconds of survival establishes a finite observation, with no guarantee of stability for arbitrary time or perturbations.

## Test the AI

**Start with the recorded mistake.** Select **Hear a real vision test**. A genuine GPT-Live 1.2 response plays against the same −24° starting pose. The microphone supplied silence. We hid the angle readout, trajectory and force arrow and asked which way to accelerate from rest. The prompt identified the bob and pivot by color and gave no direction or recovery rule. The ten-second clip contains the AI voice alone, trimmed for silence. Choose what you think it got right.

<details><summary>Check the explanation against Newton’s laws</summary>

The model saw the left lean and chose leftward acceleration correctly. It also invoked an initial rightward swing and conservation of horizontal momentum. The bob starts at rest. The motor exerts an external force through the rail on the cart–bob system. Its horizontal momentum changes at the rate applied force minus drag. In the simulation the first command is −22 N. Step once and look at the cart position and angular velocity.

For a pole starting at rest and leaning left, the cart needs sufficiently negative acceleration to make the angular acceleration positive. At −24°, the boundary is approximately −4.37 m/s². The sign alone does not guarantee recovery. Ask the model to name the system boundary before it invokes a conservation law.

</details>

**Get spoken instructions on GitHub Pages.** Select **Connect lab partner**, enter your personal Worker address and choose **Prepare microphone**. Allow the microphone, then choose **Open approval window**. Check the price and approve the call in your Worker. Return to the lab and keep the tab visible. **Guide me** appears in the GPT-Live panel when the call is **On air** and becomes available once video frames are flowing. Press it for one instruction at a time. If playback is blocked, choose **Tap to hear GPT-Live**. Select **End call** when finished.

**Run a new blind trial.** Pick **Blind test** before connecting. It generates a fresh balance pose with an absolute tilt of 12°–27°. The control panel and graph remain visible to you outside the video. Start a one-minute call using the [personal gateway instructions](../../gateway/README.md#use-the-physics-lab) or local runner below. Wait for the opening answer before touching the controls. Use **Advance one frame** (triangle with a bar immediately to the right of Reset). The first-frame result beneath the rig shows how far the cart actually moved in 1/60 simulated second. That measurement stays local. Compare the direction with the coach’s prediction. **New pose** repeats the trial. Choose **Read pose** to ask again. For independent trials, avoid revealing the answer in speech.

**Ask about playback.** Choose **0.5×** in the speed menu below the rig and ask “What speed did I pick?” Switch to **1.5×** and ask “What changed about the physics?” The menu changes wall-clock playback. You can check by comparing the same simulated interval in two CSV files.

**Test motion.** Run **Delay** at 0.25×. Ask the model to distinguish an instantaneous tilt from a change in tilt. Select **4 frames** to pause and replace the shared view with a time-stamped sequence. It samples the start, approximately one third and two thirds of the run capped at 0.30 s and 0.85 s respectively, and the latest recorded state. This favors the initial transient. Check timestamps before inferring speed. During a live call the lab asks for a comparison automatically. Return with **Back to rig**.

In a live test at 120 ms, the model recognized a growing lean ending to the left. The solver reported +8° initially and −50.85° at the rail limit. This single observation tests a qualitative comparison. For a stronger evaluation, randomize starting side, record first answers before release and score direction, mechanism and stated uncertainty separately.

## What GPT-Live receives

1. [The WebRTC adapter](../../docs/shared/gateway.js) requests microphone audio with `video: false`. The muted microphone and a send-only video transceiver appear in the offer. The browser selects H.264. No webcam or display capture permission is requested.
2. GitHub Pages uses a separate Worker window to confirm the project, media and estimated charge. The local lab asks for approval in the same tab. The [gateway registry](../../gateway/projects.js) checks the offered media and duration. The server creates a `gpt-live-1.2` session with `store: false`, the lab instructions and the SDP offer at `POST /v1/live/sessions`. A successful lab start returns the SDP answer, remaining time and an opaque ticket for approving extensions on this call. The API key stays on the server.
3. After approval and the remote answer, the browser uses `rig.captureStream(15)` and attaches that video track. Only the 1200 × 650 apparatus canvas is shared. Normal mode includes visible angle and time labels. Blind mode hides those labels. The plots, controls, raw solver state and page contents stay outside the video. Your voice can of course reveal details.
4. The initial instructions describe the controls and a short spoken greeting. When you change views, the lab sends a [context update](https://developers.openai.com/api/docs/guides/live-conversations) using `session.thinking.append`. The update includes the current experiment, view, playback speed, controller mode, graph and available controls. It excludes slider values, the computed state and the correct answer. Older gateways fall back to a short instruction. A model can miss an update or answer incorrectly, so compare its advice with the interface.
5. [The partner module](../../docs/physics/vision.mjs) waits for `session.started` and outbound frames. It uses `session.instructions.append` to ask visual questions, plays incoming speech and renders `session.output_transcript.delta` captions. **API inspector** shows event names and browser video statistics. Encoded frames measure the sender’s work. They cannot tell you which frames informed an answer. GPT-Live samples video and can miss fast motion. A 16 Hz drive is already too fast to resolve at 15 fps in real time. Use the solver’s data for measurements.
6. **End call** stops local tracks and sends `session.close`. The interface reports usage from `session.closed` when available. The gateway also schedules an independent cutoff. Keep the active tab open. Pausing the simulation or muting leaves the session running. The app does not save live recordings. Review [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data) for service retention.

## Time, extensions and the cost meter

Choose a starting time when connecting. The one-minute default keeps a first trial short. At the [published video rate](https://developers.openai.com/api/docs/models/gpt-live-1.2), these are the estimates for using each full interval.

| Minutes | 1 | 3 | 5 | 10 | 15 | 30 |
|---|---|---|---|---|---|---|
| Estimated USD | $0.07 | $0.21 | $0.35 | $0.70 | $1.05 | $2.10 |

The countdown includes setup. A visual **30-second warning** appears near the bottom of the page before cutoff. Select **Extend session** at any point during the call. Approve another five minutes (estimated $0.35) in the local lab dialog or the Worker approval window. Wait for the countdown to increase. You can repeat this within the daily allowance and the lab’s two-hour maximum. Without approval, the current timer keeps running. An expired connection cannot be extended.

The browser and gateway move the existing cutoff together. The extension keeps the same OpenAI session, media tracks and WebRTC data channel. It sends no transcript and makes no second session request. During the Worker approval, a hidden lab tab temporarily disables its outgoing audio and video. Return immediately after approval. Otherwise the app ends the call after a short grace period. Keep the lab visible at other times.

**Call estimate** shows running cost in USD. The progress bar compares that estimate with the approved duration. **This visit** adds the current call to earlier calls since you loaded this page. Reloading clears the display. It does not change the gateway allowance. Free experiments and recorded playback add nothing.

The meter uses $0.07/min assuming continuous video, interpolates between cumulative usage updates and replaces its estimate when the final duration arrives. [WebRTC setup](https://developers.openai.com/api/docs/guides/voice-webrtc) can cost 15 seconds, credited toward the call. The estimate starts with that minimum. Rounding, setup, interrupted connections and actual video duration may change the bill. Failed starts before the lab receives a reply may be missing. Check [OpenAI usage](https://platform.openai.com/usage) for account charges. See [how OpenAI reports usage](https://developers.openai.com/api/docs/guides/voice-latency-cost).

**Existing Worker owners** should [redeploy the latest gateway](../../gateway/README.md#use-the-physics-lab) before choosing a longer duration or extending a call.

## Mechanics and numerical method

[The solver](../../docs/physics/physics.mjs) uses SI units, a point bob of mass 0.16 kg and a rigid massless rod of length L. The cart mass is 0.80 kg. Let x point right, θ be clockwise from upright, v = dx/dt and ω = dθ/dt. Write s = sin θ and c = cos θ. Use gravity g = 9.81 m/s², cart drag b = 0.14 N·s/m and angular damping γ = 0.06 s⁻¹.

### Cart and pole

The bob has horizontal coordinate x + L sin θ. Differentiate the horizontal momentum of the combined cart and bob, then eliminate angular acceleration using the tangential equation. With applied force F, the implementation evaluates

```text
ẍ = [F − b v + m s (L ω² − g c) + m γ L ω c] / (M + m s²)
θ̈ = (g s − ẍ c)/L − γ ω
```

The controller commands acceleration kx x + kv v + kθ θ + kω ω. Inverting the first equation produces the required force, clamped to ±22 N before adding any hand push. For the ideal unsaturated, continuous, zero-delay linearization these gains give the characteristic polynomial (λ + 2)²(λ + 5)².

```text
kx = 100 L/g                  kv = (140 + γ kx) L/g
kθ = g + L (69 + γ kv + kx)   kω = L (14 − γ + kv)
```

Delay selects all four inputs to this calculation from a circular buffer, initialized with the resting pose. The physical plant always evolves from its current state. For background on the cart–pole and alternative coordinate conventions see [MIT Underactuated Robotics, Chapter 3](https://underactuated.mit.edu/acrobot.html).

### Vertically driven pivot

Lock the cart and prescribe pivot height y = a cos(Ωt), Ω = 2πf. The exact model here is

```text
θ̈ = [(g − a Ω² cos(Ωt))/L] sin θ − γ ω
```

At high frequency and small a/L, averaging the fast motion adds a restoring contribution near upright. The predicted slow linear coefficient is (g/L)(1 − Γ), where Γ = (aΩ)²/(2gL). The sign switches at Γ = 1, giving f ≈ 12.61 Hz for a = 0.050 m and L = 0.80 m. Expect deviations for finite angles and near the boundary. See [University of Florida’s Kapitza demonstration](https://cmp.phys.ufl.edu/files/Kapitza-pendulum.html).

### Sampling and reproduction

A fourth-order Runge–Kutta step advances 1/1200 s with fixed cart force during that step. The drive is evaluated at each RK stage. The chart and CSV record every tenth step and the terminal state. Time is simulated time. Frame rate and playback speed affect wall-clock duration. The CSV contains time, cart position and velocity, tilt and angular velocity in radians and radians/s, pivot height and the preceding step’s applied horizontal force. The initial force field is zero before the first command.

## Run locally

Use Node 22 or newer from the repository root. The lab shares the Academy’s loopback server and WebSocket dependency. The physics flag selects a separate port, allowlist and usage file.

```sh
npm ci --ignore-scripts --prefix projects/academy
node projects/academy/serve.mjs --physics
```

Open [the local lab](http://127.0.0.1:8803/physics/). Without credentials the free simulation and recorded example still work. To enable live calls, set `OPENAI_API_KEY` in an ignored `projects/physics/.env` file and restart. Alternatively pass an existing private file as `node projects/academy/serve.mjs --physics path/to/private/.env`. Keep that file outside the public assets. The local runner binds to loopback only. For a phone use the HTTPS Pages link and your personal Worker.

### Your first local call

1. Choose **Blind test → Try with voice**, or use **Talk to GPT-Live** from any experiment. Choose your time limit and review the estimate.
2. For one minute, click **Start paid call · $0.07** and allow microphone access. This approves the call in the same tab. Keep the lab visible. GitHub Pages uses your separate Worker approval window.
3. Look for **On air** beside GPT-Live 1.2. When the frame counter starts, press **Guide me** for spoken instructions. If playback is blocked, press **Tap to hear GPT-Live**. Captions appear in the same panel.
4. Press **End call** when finished. Hiding the tab also ends the call. If you see **Usage unconfirmed**, inspect the events under **API inspector** and check OpenAI usage before retrying. A start can cost money even if no speech arrived.

5. **Restart GPT-Live** opens the price confirmation with your last starting duration. It keeps the lab settings and starts a new conversation. Use **Extend session** before cutoff to preserve the conversation.

The loopback server sends the close command while the browser is still connected so both can receive the final session event. The browser falls back to the data channel if needed. A delayed release request can only target the matching lab ticket. If another tab has a call, confirm whether to replace it in the lab. If closure cannot be verified, wait and retry. The daily allowance still counts the full reservation.

## Verify without an API charge

```sh
node --test projects/physics/test.mjs gateway/test/worker.test.js gateway/test/academy.test.js
python -m pip install playwright
python -m playwright install chromium
python projects/physics/test_browser.py
```

The Node tests exercise symmetry, momentum balance, step halving, trial outcomes, media validation and the video reservation. The Chromium test uses a synthetic microphone, an intercepted approval route and a second WebRTC peer that decodes canvas video. Both approval paths exercise cancellation, extension, the warning and retained media. The **Guide me** test checks the outgoing instruction and a matching caption, then verifies playback and incoming audio energy from a synthetic tone. Add `--published` to load the public Pages build while keeping the simulated gateway. These tests never submit a paid request.
