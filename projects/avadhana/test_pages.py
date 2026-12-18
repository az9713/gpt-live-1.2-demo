"""Serve the same relative paths as Pages, or pass the deployed game URL as argv[1]."""

from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
from threading import Thread
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

DOCS = Path(__file__).resolve().parents[2] / "docs"


@contextmanager
def serve():
    if len(sys.argv) == 2:
        yield sys.argv[1]
        return
    handler = partial(SimpleHTTPRequestHandler, directory=str(DOCS))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/avadhana/"
        finally:
            server.shutdown()


# Only browser speech is simulated. The application code and DOM run unmodified.
MOCK = """
window.played = [];
Object.defineProperty(window, 'speechSynthesis', {value: {
  cancel(){}, speak(utterance){played.push(utterance.text);utterance.onend()}
}});
window.SpeechRecognition=class {
  start(){this.onresult({results:[[{transcript:window.mockWords}]]});this.onend()}
  abort(){}
};
"""


def test(url, browser):
    for width in (390, 1320):
        page = browser.new_page(viewport={"width": width, "height": 860})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("websocket", lambda w: errors.append("Unexpected WS"))

        def check(req):
            target = urlparse(req.url)
            if target.netloc != urlparse(url).netloc or target.path.endswith(
                ("/status", "/live")
            ):
                errors.append(req.url)

        page.on("request", check)
        page.set_default_timeout(10000)
        page.add_init_script(MOCK)
        page.goto(url)

        def tap(act):
            page.locator(f'[data-act="{act}"]:visible').last.click()

        assert page.locator("html").get_attribute("data-mode") == "browser"
        # The asynchronously loaded gateway module can delay insertion of the hero.
        page.wait_for_function("document.querySelector('main img')?.naturalWidth > 0")
        assert not page.locator("input[type=password]").count()
        tap("live")
        tap("narrate")
        assert "elephant" in page.evaluate("played.at(-1)")
        tap("next")
        for word in ["a bag of peanuts", "eleven", "moon bicycle elephant"]:
            page.evaluate("(w)=>window.mockWords=w", word)
            tap("dictate")
            assert word == page.input_value("#answer")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            tap("next")
        assert "All three words came back" in page.inner_text("main")
        tap("share")
        link = page.input_value("#localLink")
        assert link == url + "#play/0/0", link
        page.goto(link)
        tap("free")
        assert "elephant" in page.inner_text("main")
        assert not errors, errors
        page.close()
    # The text edition must remain playable on devices without Web Speech.
    page = browser.new_page()
    page.add_init_script(
        "for(const key of ['speechSynthesis','SpeechRecognition','webkitSpeechRecognition'])Object.defineProperty(window,key,{value:undefined})"
    )
    page.goto(url)
    page.click('[data-act="start"]')
    assert page.is_visible("#next")
    page.close()
    print(
        "Pages passed browser voice controls with mocked speech, recall, sharing, small screens and text fallback."
    )


if __name__ == "__main__":
    with serve() as url, sync_playwright() as p:
        browser = p.chromium.launch()
        test(url, browser)
        browser.close()
