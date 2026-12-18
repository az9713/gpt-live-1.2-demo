"""Exercise the Academy with synthetic WebRTC peers and no OpenAI requests."""

from pathlib import Path
import sys
import json
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "gateway" / "test"))
from browser import PEER, SITE, WORKER, APPROVAL  # noqa: E402


def run(p, online=False):
    browser = p.chromium.launch(
        args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"]
    )
    context = browser.new_context(
        viewport={"width": 390, "height": 844},
        permissions=["microphone"],
        reduced_motion="reduce",
    )
    context.set_default_timeout(10000)
    calls, errors = [], []
    context.on("page", lambda t: t.on("pageerror", lambda err: errors.append(str(err))))
    peer = context.new_page()

    def route(r):
        req = r.request
        if req.url.startswith(SITE):
            if online:
                return r.continue_()
            path = (
                ROOT
                / "docs"
                / urlparse(req.url).path.removeprefix("/gpt-live-1.2-demo/")
            )
            if path.is_dir():
                path = path / "index.html"
            return r.fulfill(
                path=path,
                content_type={
                    ".js": "text/javascript",
                    ".mjs": "text/javascript",
                    ".html": "text/html; charset=utf-8",
                    ".svg": "image/svg+xml",
                    ".png": "image/png",
                    ".mp3": "audio/mpeg",
                    ".json": "application/json",
                    ".css": "text/css",
                }[path.suffix],
            )
        if req.url == WORKER + "/":
            return r.fulfill(**APPROVAL)
        if req.url == WORKER + "/start":
            assert (
                req.headers["origin"] == WORKER
                and req.headers["x-live-approval"] == "1"
            )
            body = req.post_data_json
            assert body["project"] == "academy" and body["seconds"] == 60
            assert body["brief"]["eagerness"] == "high" and body["brief"][
                "prompt"
            ].endswith("test my proof.")
            calls.append(True)
            return r.fulfill(
                json={"sdp": peer.evaluate(PEER, body["sdp"]), "remaining": 59000}
            )
        errors.append("unexpected network request")
        r.abort()

    context.route("**/*", route)
    peer.goto(SITE)
    t = context.new_page()
    t.goto(SITE + "academy/")

    def tap(a):
        t.locator('[data-action="' + a + '"]:visible').first.click()

    t.wait_for_selector("#name")
    t.wait_for_function("document.querySelector('#count').textContent==='20'")
    assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
    tap("sample")
    t.wait_for_function("document.querySelector('audio')?.currentTime>0")
    assert t.locator("#conversation article").count() == 3
    tap("back")
    tap("browse")
    t.fill("#search", "improv partner")
    tap("pick")
    assert t.inner_text("#name") == "Improv partner"
    tap("browse")
    tap("custom")
    tap("interview")
    assert "goal" in t.input_value("#prompt")
    t.fill("#prompt", "Argue gently, then test my proof.")
    t.select_option("#timing", "high")
    t.select_option("#duration", "0")
    tap("save")
    t.fill("#label", "My teacher")
    tap("saveNow")
    assert t.inner_text("#name") == "My teacher"
    tap("showTrace")
    data = json.loads(t.inner_text("#request"))
    assert (
        data["session"]["model"] == "gpt-live-1.2"
        and data["session"]["speech_eagerness"] == "high"
    )
    assert data["session"]["store"] is False
    tap("start")
    t.fill("#address", WORKER)
    t.check("#saveURL")
    tap("prepare")
    with t.expect_popup() as pop:
        tap("approve")
    popup = pop.value
    popup.wait_for_selector("#approve")
    assert "test my proof" in popup.text_content("#prompt")
    assert not calls
    popup.click("#approve")
    t.wait_for_selector("#conversation article.ai")
    tap("hint")
    tap("review")
    tap("harder")
    t.fill("#steer input", "Ask a question.")
    t.press("#steer input", "Enter")
    peer.wait_for_function("events.length===5")
    assert peer.evaluate("events.every(e=>e.type==='session.instructions.append')")
    assert "session.started" in t.inner_text("#events")
    peer.evaluate(
        "dc.send(JSON.stringify({type:'session.input_transcript.delta',delta:'I claim <script>no</script>'}))"
    )
    t.wait_for_function(
        "document.querySelector('#conversation').textContent.includes('I claim')"
    )
    assert t.locator("#conversation script").count() == 0
    tap("stop")
    t.wait_for_selector('[data-action="saveJournal"]')
    assert "15 s" in t.inner_text("#state")
    assert not t.evaluate("localStorage.getItem('academy-v1/journal')")
    tap("saveJournal")
    tap("journal")
    assert t.locator(".record").count() == 1
    tap("dismiss")
    tap("back")
    assert not errors and len(calls) == 1, errors
    print(
        "Academy passed recording, custom roles, request preview, approval, live event trace, coaching, transcript and journal tests."
    )
    browser.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        run(p, "--published" in sys.argv)
