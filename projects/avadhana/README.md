# Avadhāna · A game of returning to a thought

[Play the hosted edition](https://az9713.github.io/gpt-live-1.2-demo/avadhana/) · [Explore the Indian literary tradition](AVADHANA.md) · [Read the GPT-Live implementation guide](GPT-LIVE.md) · [Browser source](../../docs/avadhana/)

## Play in a minute

Open the game in Safari, Chrome or another modern browser. Tap **See an example** for a practice round, then choose **Play for free** or **Play with voice**. No registration is needed. The timer is a guide. Every level is unlocked.

For browser voice, tap **Start read-aloud**. Use **Read again** to repeat the cue. For a spoken reply, tap **Dictate answer** if available, allow the microphone and speak one answer. Check the text before moving on. You can also use the microphone on your keyboard. Browser speech availability depends on language, installed voices and browser support. The browser or keyboard provider may process speech remotely. Use text only for a private rehearsal.

Free browser voice uses [Web Speech](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API). For the real **GPT-Live 1.2 coach** on GitHub Pages, [set up your personal Cloudflare Worker](../../gateway/README.md) and approve each round in its own window. Enter only the Worker URL in the game. Your OpenAI API project pays for approved calls. If you prefer to keep the credential on your own computer, use the Python option below.

## Run the GPT-Live coach

Use a desktop with Python 3.11 or newer, a microphone, an OpenAI project with access to [gpt-live-1.2](https://developers.openai.com/api/docs/models/gpt-live-1.2) and available API credit. Keep the repository layout intact. The server reads the shared front end from `../../docs/avadhana/`.

```sh
git clone https://github.com/az9713/gpt-live-1.2-demo.git
cd gpt-live-1.2-demo/projects/avadhana
```

**Windows PowerShell**

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
notepad.exe .env
```

**macOS or Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
test -e .env || (umask 077 && cp .env.example .env)
```

Open **projects/avadhana/.env** in a private text editor. Set the value of `OPENAI_API_KEY` to your own project key, save the file and close the editor. Keep this file out of Git, screenshots, chat and web roots. Only the variable name belongs in the example file. A key exported elsewhere will not override this file.

Start the launcher from the same directory.

```powershell
# Windows
.\.venv\Scripts\python.exe launch.py
```

```sh
# macOS or Linux
.venv/bin/python launch.py
```

The launcher opens [the local game](http://127.0.0.1:8796/). To run without opening a browser, substitute `server.py` for `launch.py`. Keep the terminal open while playing. In Windows you can also double-click **Play Avadhana.cmd** after installing the requirements. Press Ctrl+C in the server terminal when finished.

1. Choose a coach. Try **Mischievous rival** for banter or **Silent observer** for space to think.
2. Tap **Play with GPT-Live**, read the price and time limit, then tap **Enable mic & start**. Headphones help prevent echo.
3. Answer naturally. When the transcript catches up, say **next card** or click Continue. You can type corrections.
4. **Mute** silences your input while billing continues. **End voice** ends the paid connection and keeps the cards playable. Switching tabs stops voice. After the last card, input is muted and the app allows up to 10.5 seconds for an observation before closing.

The audio rate used for estimates is $0.05/minute. This installation has a default $5 local allowance, shared by its browsers. A round reserves its full maximum duration plus 30 seconds for closing and setup. The app releases unused time after confirmed closure. Keep `usage.sqlite` in place. This is a local guardrail. It cannot limit other applications on your account. [Cost and failure handling](GPT-LIVE.md#usage-and-failure-handling)

## Play from your phone

For the **public browser edition**, open the [Pages link](https://az9713.github.io/gpt-live-1.2-demo/avadhana/) directly. No private network or desktop is needed.

For the **gateway coach**, follow the [phone instructions](../../gateway/README.md#4-play-your-first-round) in Safari. For the **local Python coach**, the phone needs an HTTPS route to your computer. The included optional configuration uses [Tailscale Serve with identity headers](https://tailscale.com/docs/features/tailscale-serve#identity-headers). Use personal, untagged devices on your own Tailscale account.

1. Connect the computer and phone to Tailscale. Check `tailscale serve status` and ensure port 9543 is unused. Stop this project's server if it is already running.
2. From this project directory run `python phone.py` using your virtual environment. It writes an ignored .phone.json containing a hostname and hash of the provider login. Keep the printed private HTTPS address.
3. Restart the server. In another terminal run `tailscale serve --bg --https=9543 http://127.0.0.1:8797`. Confirm the address matches and shows tailnet-only access. The local desktop listener stays on port 8796.
4. Keep the computer awake. Open the printed HTTPS address in Safari, choose GPT-Live and allow the microphone. The key stays on the computer. Other devices signed in as that owner can also connect.
5. Run `tailscale serve --https=9543 off` to remove this route. To disable its local listener too, remove only the generated .phone.json and restart the server.

Use only this authenticated proxy configuration for phone access. Do not expose the Python server publicly, enable Funnel, forward ports or share the private URL. A user with access to the local computer is inside the trust boundary.

## Troubleshooting

| Symptom | Try this |
| --- | --- |
| I see “Play with voice” instead of GPT-Live | Choose the separate GPT-Live 1.2 coach button on GitHub Pages, or start the Python server and open its URL. |
| I hear nothing in the browser edition | Check output volume, installed English voices and site audio permission. Tap Read again or switch to text. |
| No dictation button | Use keyboard dictation or type. Recognition support varies and the button appears only on answer cards. |
| The server cannot find a key | Check the exact file name, including a possible hidden .txt extension. Refresh after saving. |
| Voice refused a round | Check model access, project credit, another active session and the local remaining allowance. The app needs enough headroom for the complete round. |
| A spoken answer looks wrong | Edit the response directly or use Correct answers on the review screen. |
| My phone is denied | Check the account, hostname, Serve port, HTTPS and that the server started after phone.py ran. |

## Test without API spending

Activate the virtual environment or substitute the virtual environment's Python executable in these commands. Start `server.py` in another terminal for the last test.

```sh
python -m pip install playwright
python -m playwright install chromium
python test_budget.py
python test_pages.py
python test_free.py
```

The first test uses a mock upstream for timing and spending. The second tests the static site with simulated Web Speech plus a text-only fallback. The third exercises all five levels, mobile layouts, privacy boundaries, editing and replay on the local app. A real microphone and a funded account are needed for an end-to-end GPT-Live test.
