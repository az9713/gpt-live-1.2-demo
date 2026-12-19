# GPT-Live 1.2 demos

A collection of small experiments in what changes when an AI can see, listen and speak in real time. Each project includes a playable browser edition, its own code and a guide to how it uses the model.

## 03 · Phase Lab — Inverted pendulum

**[Open the physics lab](https://az9713.github.io/gpt-live-1.2-demo/physics/)** · [Experiments, equations and API guide](projects/physics/) · [Enable live vision](gateway/README.md#use-the-physics-lab)

[![A simulated cart and inverted pendulum with controls and a phase plot](docs/physics/preview.png)](https://az9713.github.io/gpt-live-1.2-demo/physics/)

Drag the orange bob, catch it with a moving cart, delay the controller or shake the pivot. **Hear a real vision test** plays a recorded GPT-Live answer. Can you spot the physics error? The simulator, recording, plots and CSV export work for free.

For live reasoning, select **Blind test → Try with voice**. Ask GPT-Live which way to accelerate. Press **Advance one frame** and compare its prediction with the measured motion beneath the rig. The coach receives your microphone audio, the rig video and interface details such as playback speed and available controls. The blind angle, slider values and first-frame measurement stay out of the interface updates. A one-minute video session costs about $0.07. Choose up to 30 minutes initially. The cost meter tracks estimated spending, and **Extend session** adds five minutes to the same conversation after approval. Existing Workers need the [latest Project 03 update](gateway/README.md#use-the-physics-lab).

## 02 · The Human Academy — one API, twenty roles

**[Open the GPT-Live studio](https://az9713.github.io/gpt-live-1.2-demo/academy/)** · [API walkthrough](projects/academy/README.md) · [Setup and upgrade](gateway/README.md#use-the-human-academy)

[![The Human Academy studio with a statistical mechanics oral exam, session controls and API inspector](projects/academy/preview.png)](https://az9713.github.io/gpt-live-1.2-demo/academy/)

Tap **Hear an oral exam** for a 14-second recording of two AI voices. Notice how the examiner picks up the word “ways”. Then edit the prompt, change reply timing and open **Inspect API** to see the JSON change. No account or API charge for these steps.

For a two-way conversation, connect your [personal Worker](gateway/README.md) or [local server](projects/academy/README.md#run-locally). Choose a one-minute trial, interrupt the model and watch the actual WebRTC data-channel events. Existing Avadhāna Workers need the [Academy update](gateway/README.md#use-the-human-academy).

## 01 · Avadhāna — Can I distract you?

**[Play Avadhāna on GitHub Pages](https://az9713.github.io/gpt-live-1.2-demo/avadhana/)** · [The art behind the game](projects/avadhana/AVADHANA.md) · [How the GPT-Live API works](projects/avadhana/GPT-LIVE.md)

[![An elephant rides a bicycle past a golden moon. Click to play Avadhāna.](projects/avadhana/preview.png)](https://az9713.github.io/gpt-live-1.2-demo/avadhana/)

Hold three words in your head. Answer a ridiculous question. Count backwards. What survived? If that feels too easy, try composing a poem between riddles.

| Pick an experience | What you hear | What you need |
| --- | --- | --- |
| [Play for free](https://az9713.github.io/gpt-live-1.2-demo/avadhana/) | Text prompts and occasional bell cues | A browser. No account or microphone. |
| [Play with voice](https://az9713.github.io/gpt-live-1.2-demo/avadhana/) | Browser narration. Tap **Dictate answer** on supported devices or use keyboard dictation. | No API key. The browser or operating system may use its own speech service. |
| [GPT-Live on GitHub Pages](gateway/README.md) | A live AI coach that listens while speaking. Approve each round in your own Cloudflare Worker. | Your OpenAI API project and Cloudflare account. No local installation. |
| [Run the GPT-Live coach](projects/avadhana/README.md#run-the-gpt-live-coach) | A conversational partner that hears you, reacts and changes cards when you say “next card” | A local Python server and your own funded OpenAI API project with model access. |

**[Set up your personal voice gateway](gateway/README.md)** · [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/az9713/gpt-live-1.2-demo)

Free play and browser voice make zero OpenAI calls. For the real coach, select **GPT-Live 1.2 coach** in the game and enter only your own Worker’s URL. The Worker checks your Cloudflare Access identity and asks you to approve the estimated cost. Your OpenAI project pays for live audio at $0.05/min. Keep your key in a Worker secret or the optional local Python server. Never paste a key into the game.

### Choose your first round

[The secret](https://az9713.github.io/gpt-live-1.2-demo/avadhana/#play/0/0) · [The interruption](https://az9713.github.io/gpt-live-1.2-demo/avadhana/#play/1/7) · [The troublesome poet](https://az9713.github.io/gpt-live-1.2-demo/avadhana/#play/2/12) · [An orchestra of distractions](https://az9713.github.io/gpt-live-1.2-demo/avadhana/#play/3/21) · [The gathering](https://az9713.github.io/gpt-live-1.2-demo/avadhana/#play/4/42)

**My recommendation** is to try the poet after the introductory round. Notice how you return to an image after a riddle. That moment is the reason for the game.

## Project directory

| Project | Browser edition | Services and guides |
| --- | --- | --- |
| 03 · Phase Lab | [Inverted pendulum](https://az9713.github.io/gpt-live-1.2-demo/physics/) · [Source](docs/physics/) | [Physics and live vision guide](projects/physics/) · [Personal gateway](gateway/) |
| 02 · The Human Academy | [Studio](https://az9713.github.io/gpt-live-1.2-demo/academy/) · [Source](docs/academy/) | [Setup and API walkthrough](projects/academy/) · [Personal gateway](gateway/) |
| 01 · Avadhāna | [Play](https://az9713.github.io/gpt-live-1.2-demo/avadhana/) · [Source](docs/avadhana/) | [Personal gateway](gateway/) · [Local setup, privacy, tests and phone access](projects/avadhana/) |

[Browse the collection](https://az9713.github.io/gpt-live-1.2-demo/) · [Add another project](projects/README.md)
