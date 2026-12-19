# Your personal GPT-Live gateway

[Play Avadhāna](https://az9713.github.io/gpt-live-1.2-demo/avadhana/) · [Project collection](../README.md) · [How the game works](../projects/avadhana/GPT-LIVE.md)

**Goal** — Speak with the real GPT-Live 1.2 coach on GitHub Pages, billed to your own OpenAI API project. A small Cloudflare Worker in your account starts calls. Your computer can stay off. There is no Python, command line or app installation for players.

For a free round, choose **Play for free** or **Play with voice**. You can skip this entire guide. Browser speech may use a device provider.

## What you need

- A browser that supports WebRTC, microphone access and opening a second window. Start in Safari on iPhone or a recent desktop browser. Avoid embedded social media browsers.
- Your own GitHub and [Cloudflare](https://dash.cloudflare.com/) accounts. You need permission to create Workers, a Durable Object and an Access application. The gateway uses [SQLite-backed Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/), supported on Workers Free. Check account limits and any plan charges.
- An [OpenAI API project](https://platform.openai.com/) with billing or credits and access to [gpt-live-1.2](https://developers.openai.com/api/docs/models/gpt-live-1.2). The API project pays for live audio and, in the physics lab, simulation video. A ChatGPT subscription alone does not configure API billing.

**Keep your key out of the game, the repository and chat.** Only the Cloudflare secret editor needs it. Never use a Worker supplied by a stranger. It controls the connection your microphone makes.

## 1. Deploy a copy in your own account

1. Sign in to GitHub and Cloudflare. Review the [Worker](worker.js), [session policy](projects.js), [meter](meter.js) and [deployment configuration](../wrangler.jsonc). These are the files that will run with your credential.
2. Click **[Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/az9713/gpt-live-1.2-demo)**. Check that the source is `az9713/gpt-live-1.2-demo`. Choose your own Cloudflare account. Authorize the Cloudflare Git integration for the repository you intend to use.
3. Name your copy and Worker, for example `personal-live-gateway`. Prefer a private copy if offered. Keep the repository root as the build directory. The root `wrangler.jsonc` points to `gateway/worker.js` and declares the SQLite Durable Object named `PersonalMeter` with binding `METER`. There is no frontend build step or static asset upload. Keep the default Wrangler deploy command. Do not put secrets in build variables.
4. Choose **Deploy**. When Cloudflare asks for a workers.dev subdomain, choose a name you control. In **Workers & Pages**, select the new Worker and copy its HTTPS address. It should look like `https://personal-live-gateway.your-subdomain.workers.dev`.
5. At this point the Worker has no OpenAI credential. Opening it may show **Owner sign-in required**. That is expected. If it returns a public approval form before you configure Access and both secrets, stop and check which code is deployed.

If the button is unavailable, fork the repository, then use **Workers & Pages → Create application → Import a repository**. Select your copy, the main branch and repository root. Choose a Worker with Wrangler deployment. Check that the Worker name matches the configuration. Do not choose a Pages-only deployment or add a static assets binding. Cloudflare documents the [deploy button](https://developers.cloudflare.com/workers/platform/deploy-buttons/) and [Access limitations for static assets](https://developers.cloudflare.com/workers/configuration/cloudflare-access/).

## 2. Lock it to your login

1. In **Workers & Pages**, open your Worker, then **Access → Protect this Worker behind Access**. Complete the Zero Trust organization setup if prompted. Worker-level protection covers Worker routes and previews.
2. Choose **Cloudflare account** for a personal account. For a narrower email rule, edit the application in **Zero Trust → Access → Applications**. Use an **Allow** policy for your individual email address with a configured login method such as an email one-time PIN. Remove broader allow policies and avoid Bypass or Everyone.
3. Open the Worker address in a private window. Confirm that Cloudflare asks you to sign in. Use the email you want to authorize. The gateway also checks the authenticated email on every request. It stays locked until step 3.
4. Keep this protection enabled. The code reads Cloudflare’s verified [Access identity](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#read-authenticated-user-identity-with-ctxaccess). An unprotected Worker or a missing identity fails closed, even with a forged email header.

## 3. Put the credential in Cloudflare

1. In OpenAI Platform, select a dedicated project and open [API keys](https://platform.openai.com/api-keys). Create a project key or a dedicated service account key. Use restricted permissions with **Live API write** access where available. Check model access too. Never use an organization admin key. See [API key permissions](https://developers.openai.com/api/docs/guides/api-keys).
2. In your Worker, go to **Settings → Variables and Secrets → Add**. Choose **Secret** for both entries below. Use the runtime settings, outside the build configuration.

| Name | Value |
| --- | --- |
| `OWNER_EMAIL` | Your exact Cloudflare Access sign-in email |
| `OPENAI_API_KEY` | Your dedicated OpenAI API credential, without quotes or a Bearer prefix |

3. Save and deploy the settings. Clear your clipboard after pasting. See [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/).
4. Open the Worker address directly and sign in. **Gateway ready** confirms your identity and that a secret is configured. This does not make a paid request or validate your OpenAI balance. Open a supported app to supply a WebRTC offer for a new session. Bookmark this URL for the emergency stop.

## Use the physics lab

The [Phase Lab simulator](https://az9713.github.io/gpt-live-1.2-demo/physics/) and its recorded test are free. Redeploy the latest Worker for 10-, 15- and 30-minute calls and in-call extensions, even if a previous release already supports Phase Lab video. If you just deployed the latest code and configured Access and both secrets above, start at step 3.

1. Update the repository connected to the Worker. Review the upstream changes, then sync your fork. For an independent copy, update [the gateway files](./), [the Academy module](../docs/academy/session.mjs) and [the lab timing module](../docs/physics/timing.mjs) at their original paths. Preserve the Worker name, `METER` binding, migrations, Access policy and runtime secrets. Keep your credential out of source control.
2. Deploy the updated branch to the same Worker in **Workers & Pages**. Check the deployment succeeded. Confirm a private window requires Access sign-in. Sign in as the owner at the Worker URL and check for **Gateway ready**.
3. Open the lab in a current browser supporting WebRTC, canvas capture and H.264 encoding. Choose **Blind test** and **Connect lab partner**. Supply just the HTTPS address of your own Worker, select **1 min** and press **Prepare microphone**. The browser opens the microphone with its track muted. The simulation canvas will supply the video.
4. Choose **Open approval window** and verify the address, **Phase Lab**, **Microphone and simulation video** and the $0.07 one-minute estimate. Cancel if anything looks unfamiliar. If you still see **Gateway ready** with no approval button, check the latest deployment and try reopening the popup from the lab.
5. Approve and return to the lab. Keep the tab visible. Once **On air** appears and the frame counter starts, choose **Guide me** to hear one step at a time. If your browser blocks audio, choose **Tap to hear GPT-Live**. You can also ask questions aloud. Choose **Delay**, run the trial, then show **4 frames**. Only the rig is captured, including visible annotations. The client never requests desktop or camera access. **Mute** silences your microphone while video and billing continue.
6. To continue before cutoff, choose **Extend session**. Verify the additional five minutes and $0.35 estimate, approve in the Worker and return to the lab immediately. A fresh approval is required for each extension. The same call stays connected. If no extension is approved, the previous cutoff applies.
7. Select **End call** and check usage. Use **Restart GPT-Live** in the lab to request another call. The updated Worker attempts to close the matching previous call at approval. If a different lab call is still open, the approval window asks before replacing it. If closure is unconfirmed the gateway keeps the reservation. See the [experiment and API guide](../projects/physics/) for the limits of visual sampling.

## Use The Human Academy

Already have a Worker for Avadhāna? The first release knows only project `avadhana`. If the approval window just says **Gateway ready**, confirm you have the new version.

1. Update the repository connected to your Worker. For a fork, review the upstream changes and use **Sync fork**. If your deployment created an independent copy, bring in the new [gateway files](./) and [Academy session module](../docs/academy/session.mjs) at their original paths. The Worker imports that module at build time. Keep your Worker name, existing `METER` binding and migration history. Never copy secrets into the repository.
2. Deploy the updated branch in **Workers & Pages**. Confirm the latest deployment succeeded and check Access and both runtime secrets. You can keep the same Worker URL. All three applications share one active slot and daily allowance.
3. Open [The Human Academy](https://az9713.github.io/gpt-live-1.2-demo/academy/) in the same browser. Play the sample or preview the request for free. For a live test choose **1 min**, select **Start live session**, enter your own Worker address and prepare the microphone.
4. Choose **Open approval window**. Check that it says **The Human Academy**. Expand **Session instructions** and verify the brief, level, approach, timing and cost. If anything is unexpected, cancel. Your prompt is sent to your Worker on approval and then to OpenAI. Keep credentials and sensitive details out of it.
5. Approve and return to the studio. Open **Inspect API**, interrupt the coach and ask for a hint. End the call and review the usage report. The [Academy walkthrough](../projects/academy/README.md) explains what each event tells you.

## 4. Play your first round

1. In the same browser, visit [Avadhāna](https://az9713.github.io/gpt-live-1.2-demo/avadhana/). Tap **GPT-Live 1.2 coach**. For a different level, select a challenge and use its GPT-Live option.
2. Choose a coach. Paste the **Worker address only**. No path, query string, API key or Cloudflare token. Check the hostname against the dashboard. Select **Remember this address** only on a personal device. The address can be reused by other games on the same site.
3. Select **60 s** for your first attempt. You can disable spoken card advancement. Tap **Prepare microphone** and grant permission. The mic track starts muted. No OpenAI call has started.
4. Tap **Open my gateway**. Sign in if asked. In the new window check the project, level, coach, duration and estimated cost. Choose **Cancel** to return without starting a paid call. Choose **Approve paid round** only for a round you requested. This is when billing can start.
5. Return to the game if your browser leaves the other tab open. Wait for the first cue. If prompted, tap **Tap to hear coach**. Answer, then say “next card” or tap Continue. You can edit the transcript before continuing.
6. **Mute** stops sending your voice while time continues. **End voice** stops your microphone, requests closure and lets you finish the cards for free. Check the final usage message. If you stop early, the gateway holds the slot until the original cutoff. To play again immediately, open your Worker and choose **End previous session**, confirm, then start another round.

**On iPhone** — Sign in at the Worker once in Safari before playing. Open the game in the same Safari profile. Allow the approval window when prompted. Keep the game in the foreground while talking. After approval, leaving the active game tab ends voice as a precaution. Headphones help if the phone picks up the coach’s speech.

## Cost and limits

[Audio pricing](https://developers.openai.com/api/docs/models/gpt-live-1.2) is $0.05 per active minute at publication. A WebRTC start [charges 15 seconds upfront](https://developers.openai.com/api/docs/guides/voice-webrtc), credited toward the running call. A failed connection after creation can still cost about $0.0125. The game shows estimated dollars and time left. Check [OpenAI usage](https://platform.openai.com/usage) for billing.

| Round | Maximum selected time | Estimated audio cost |
| --- | ---: | ---: |
| Short option on any level | 60 s | $0.050 |
| The secret | 90 s | $0.075 |
| The interruption | 140 s | $0.117 |
| The troublesome poet | 220 s | $0.183 |
| An orchestra of distractions | 240 s | $0.200 |
| The gathering | 420 s | $0.350 |

The gateway admits one call at a time across projects. It reserves the selected duration plus 30 seconds of margin against **6,000 audio-equivalent seconds per UTC day** per deployment. This is a $5 allowance at the listed rates. The [video rate](https://developers.openai.com/api/docs/pricing) of $0.07/min means a physics session uses 1.4 times the reservation. A one-minute call reserves 90 units for audio or 126 for video, even if you end it after 15 seconds. Each approved five-minute lab extension reserves another 420 units. The gateway verifies the call ticket and target duration, then moves the alarm without creating a new session. Repeated approvals for the same target time reserve only once. The meter in the lab shows estimated use. The reservation protects the daily allowance and can be higher than usage. This avoids trusting browser-reported usage. A definite upstream 4xx rejection releases the reservation. Unknown outcomes retain it. Midnight UTC resets the daily counter for new reservations. Each local runner uses a separate ledger.

**This is an admission limit, not a guaranteed dollar cap.** A browser timer and an independent Durable Object alarm request closure. Alarms can be late, remote calls can fail and prices can change. Another Worker or another application has separate usage. Never assume that closing a tab proves billing ended.

## If something goes wrong

| Symptom | Action |
| --- | --- |
| Owner sign-in required | Check the Access application, email and exact Worker address. Sign in through a browser. Check that the deployment has no static assets binding. |
| Gateway ready with no approval button | A direct visit only shows status. If a login redirect interrupted the link to the game, close the window and reopen it from the game after signing in. Check pop-up permissions. |
| Cannot start the microphone | Use HTTPS, grant site microphone permission and close other audio apps. Try Safari or Chrome directly. |
| OpenAI declined the session | Check the project, Live API permissions, model access and billing. A 429 can mean quota or rate limits. Avoid repeated retries. |
| Already reserved | Wait for the previous cutoff or use **End previous session** in the Worker window. This can interrupt a call on your other device. |
| No audio or usage unconfirmed | End voice. Check the Worker stop control, network, output device and OpenAI usage before retrying. Some networks block WebRTC traffic. |
| Daily allowance reached | Wait until midnight UTC. Early stops keep their reservation. |
| You suspect exposure | Stop the call, revoke the key in the OpenAI dashboard, check usage and rotate the Worker secret. Do not post keys, connection offers or private diagnostic logs in issues. |

## Privacy, maintenance and removal

- The Pages app and Worker exchange WebRTC connection descriptions using exact window and origin checks. An offer can contain network information. The Worker uses its own authenticated origin for the paid request. No Access cookie or API credential is sent to Pages. Origin checks cover the whole `az9713.github.io` origin, so check the game path before approving. Never accept a surprise approval.
- Microphone and coach audio flow between your browser and OpenAI. The physics lab adds a one-way H.264 video track from its apparatus canvas and sends interface context such as playback speed, active experiment and available controls. Slider values and the blind answer are excluded from the context. The game sees captions and sends game instructions and review checks. The Worker may receive recent audio and transcripts when it briefly attaches to close a call. It discards them. The meter stores the UTC day, reserved time, active session ID and deadline. For a lab call, it also holds a random extension ticket and approved duration. Application recording and Worker observability are disabled. Cloudflare Access and OpenAI have their own service logs and [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data).
- A Worker secret is accessible to its deployed code. Protect your Cloudflare and source accounts. Review updates before merging into a branch connected to automatic deployment. Readers deploy their own copy. New project support requires updating that copy.
- Remove the saved address through **Voice & privacy → Forget gateway address**. This only clears the browser preference. To retire the gateway, stop any call, revoke the dedicated OpenAI key, remove the Worker and clean up its Access application and connected build configuration.

## For developers

See [the integration guide](../projects/avadhana/GPT-LIVE.md#the-shared-webrtc-gateway). Register new projects in [projects.js](projects.js). Keep the allowed frontend origin in [worker.js](worker.js) pinned to your own trusted Pages origin when self-hosting. Keep the controller and browser on separate origins.

From the repository root, these checks require Node 22.19+ and, for the browser test, Python with Playwright and Chromium. They use no credentials or paid sessions.

```sh
node --test gateway/test/worker.test.js
npx --yes wrangler@4.176.0 deploy --dry-run
python -m pip install playwright
python -m playwright install chromium
python gateway/test/browser.py
```

The first test mocks OpenAI and storage. The last runs the actual approval HTML and a synthetic WebRTC peer in Chromium with intercepted HTTP requests. To verify a deployed copy, first check signed-out denial, owner sign-in and Cancel. Then opt into one short paid round, confirm audio and captions, end it and check usage. Test the independent cutoff by leaving a short round connected without muting or switching tabs until it ends.
