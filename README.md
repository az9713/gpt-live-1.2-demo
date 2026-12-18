# GPT-Live 1.2 demos

A collection of small experiments in what changes when an AI can listen and speak at the same time. Each project includes a playable browser edition, its own code and a guide to how it uses the model.

## 01 · Avadhāna — Can I distract you?

**[Play Avadhāna on GitHub Pages](https://az9713.github.io/gpt-live-1.2-demo/avadhana/)** · [The art behind the game](projects/avadhana/AVADHANA.md) · [How the GPT-Live API works](projects/avadhana/GPT-LIVE.md)

[![An elephant rides a bicycle past a golden moon. Click to play Avadhāna.](projects/avadhana/preview.png)](https://az9713.github.io/gpt-live-1.2-demo/avadhana/)

Hold three words in your head. Answer a ridiculous question. Count backwards. What survived? If that feels too easy, try composing a poem between riddles.

| Pick an experience | What you hear | What you need |
| --- | --- | --- |
| [Play for free](https://az9713.github.io/gpt-live-1.2-demo/avadhana/) | Text prompts and occasional bell cues | A browser. No account or microphone. |
| [Play with voice](https://az9713.github.io/gpt-live-1.2-demo/avadhana/) | Browser narration. Tap **Dictate answer** on supported devices or use keyboard dictation. | No API key. The browser or operating system may use its own speech service. |
| [Run the GPT-Live coach](projects/avadhana/README.md#run-the-gpt-live-coach) | A conversational partner that hears you, reacts and changes cards when you say “next card” | A local Python server and your own funded OpenAI API project with model access. |

The hosted game makes **zero OpenAI API calls**. GitHub Pages serves static files. For actual GPT-Live sessions, only your local server reads your key. Never paste a key into the public game.

### Choose your first round

[The secret](https://az9713.github.io/gpt-live-1.2-demo/avadhana/#play/0/0) · [The interruption](https://az9713.github.io/gpt-live-1.2-demo/avadhana/#play/1/7) · [The troublesome poet](https://az9713.github.io/gpt-live-1.2-demo/avadhana/#play/2/12) · [An orchestra of distractions](https://az9713.github.io/gpt-live-1.2-demo/avadhana/#play/3/21) · [The gathering](https://az9713.github.io/gpt-live-1.2-demo/avadhana/#play/4/42)

**My recommendation** is to try the poet after the introductory round. Notice how you return to an image after a riddle. That moment is the reason for the game.

## Project directory

| Project | Browser edition | Local service and guides |
| --- | --- | --- |
| 01 · Avadhāna | [Play](https://az9713.github.io/gpt-live-1.2-demo/avadhana/) · [Source](docs/avadhana/) | [Setup, privacy, tests and phone access](projects/avadhana/) |

[Browse the collection](https://az9713.github.io/gpt-live-1.2-demo/) · [Add another project](projects/README.md)
