"""Offline UI tests against a running localhost server. No paid connection."""

from playwright.sync_api import sync_playwright
from urllib.request import urlopen
from urllib.error import HTTPError
import tempfile
from pathlib import Path

URL = "http://127.0.0.1:8796/"
for path in (
    ".env",
    "server.py",
    "usage.sqlite",
    "%2eenv",
    "..%2f.env",
    "public/../.env",
    ".git/config",
    "../.env",
):
    try:
        with urlopen(URL + path) as res:
            raise AssertionError(path)
    except HTTPError as err:
        assert err.code in (400, 403, 404)
print("Private files inaccessible")
with sync_playwright() as p:
    b = p.chromium.launch()
    t = b.new_page(permissions=[])
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.on("websocket", lambda w: errors.append("unexpected WS"))
    t.on(
        "request",
        lambda r: errors.append("unexpected remote")
        if not r.url.startswith(URL)
        else None,
    )
    t.set_default_timeout(2900)

    def click(act):
        t.locator('[data-act="' + act + '"]:visible').last.click()

    def close():
        t.locator("#close").click()

    def snap(n):
        t.screenshot(path=str(Path(tempfile.gettempdir()) / ("ava" + n + ".png")))

    t.goto(URL)
    t.locator("h1").wait_for()
    snap("desktop")
    click("demo")
    for j in range(1, 5):
        click("demo:" + str(j))
    close()
    click("origins")
    click("choose:4")
    close()
    click("goals")
    click("depth")
    click("choose:0")
    close()
    click("coach")
    click("pick:1:home")
    click("passport")
    t.check("#remember")
    close()
    t.clock.install()
    for j in range(5):
        t.set_viewport_size({"width": [390, 1280, 320, 780, 1360][j], "height": 870})
        if j == 0:
            snap("mobile2")
        click("choose:" + str(j))
        if j == 0:
            t.check("#expert")
        click("free")
        count = 0
        while t.locator("#question").count():
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
                j,
                count,
            )
            if t.locator("#bell").count():
                t.clock.fast_forward(2500)
                t.clock.fast_forward(2500)
                t.clock.fast_forward(2500)
                t.clock.fast_forward(2000)
            if t.locator("#answer").count():
                t.fill("#answer", "the wind <x> & some light")
            t.click("#next")
            count += 1
            assert count < 20
        print("Level", j + 1, count)
        assert t.locator(".stamp").count() >= 1
        assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if j == 0:
            click("edit")
            t.fill("#edit3", "test correction")
            click("recheck")
            assert "test correction" in t.inner_text("main")
            click("share")
            code = t.input_value("#code")
            close()
            click("side")
            close()
            click("rhythm")
            close()
        click("home")
    t.reload()
    click("passport")
    assert t.locator("#content .stamp").count() == 5
    click("forget")
    close()
    click("join")
    t.fill("#join", code)
    click("openCode")
    assert "Shared challenge" in t.inner_text("#content")
    close()
    t.goto(URL + "#play/0/0")
    click("free")
    click("pause")
    t.click("#next")
    t.click("#next")
    t.fill("#answer", "eleven")
    t.click("#next")
    t.fill("#answer", "elephant moon bicycle")
    t.click("#next")
    assert "All three words came back" in t.inner_text("main")
    assert t.locator(".answer.retry").count() == 0
    assert not errors, errors
    print(
        "Passed 5 levels, onboarding, recall, sharing, offline privacy, responsive layouts and saved progress."
    )
    b.close()
