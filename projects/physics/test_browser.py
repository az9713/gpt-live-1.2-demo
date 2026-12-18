"""Exercise the physics lab with synthetic WebRTC peers and no OpenAI requests."""

from pathlib import Path
import sys
from playwright.sync_api import expect
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "gateway" / "test"))
from browser import PEER, SITE, WORKER, APPROVAL  # noqa: E402


VIDEO = PEER.replace(
    "pc.ondatachannel =",
    """
 pc.ontrack=e=>{
   if(e.track.kind!=="video")return;
   const el=window.testVideo=document.createElement("video");
   el.autoplay=el.muted=true;
   el.srcObject=new MediaStream([e.track]);
   document.body.append(el);
 };
 pc.ondatachannel =""",
)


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
            assert body["project"] == "physics" and body["seconds"] == 60
            assert set(body) == {"project", "level", "coach", "seconds", "sdp"}
            assert "m=video" in body["sdp"] and "H264/90000" in body["sdp"]
            calls.append(True)
            return r.fulfill(
                json={"sdp": peer.evaluate(VIDEO, body["sdp"]), "remaining": 59000}
            )
        errors.append("unexpected network request")
        r.abort()

    context.route("**/*", route)
    peer.goto(SITE)
    t = context.new_page()

    t.add_init_script("""
    const request=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.mics=[];window.sent=[];
    navigator.mediaDevices.getUserMedia=opts=>{
      mics.push(opts);
      if(window.deny)throw new DOMException("Denied","NotAllowedError");
      return request(opts);
    };
    const capture=HTMLCanvasElement.prototype.captureStream;
    HTMLCanvasElement.prototype.captureStream=function(...args){
       const stream=capture.apply(this,args);
       sent.push({canvas:this.id,track:stream.getVideoTracks()[0]});
       return stream;
    };
    """)
    t.goto(SITE + "physics/")

    def tap(a):
        t.locator('[data-go="' + a + '"]:visible').last.click()

    def mode(i):
        t.locator(f'[data-go="mode"][data-id="{i}"]').click()

    expect(t.locator("#theta")).to_have_text("16.0°")
    for width in [320, 390, 768, 1440, 390]:
        t.set_viewport_size({"width": width, "height": 844})
        assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
    tap("sample")
    t.wait_for_function("document.querySelector('audio')?.currentTime>0")
    tap("direction")
    assert "Correct" in t.inner_text("#verdict")
    tap("step")
    expect(t.locator("#pos")).to_contain_text("-0.")
    tap("leaveSample")
    tap("reset")
    tap("manual")
    tap("play")
    expect(t.locator("#status")).to_contain_text("Pole fell")
    tap("pin")
    tap("feedback")
    tap("step")
    expect(t.locator("#legend")).to_contain_text("manual")
    mode(2)
    t.locator("#frequency").fill("8")
    tap("play")
    expect(t.locator("#status")).to_contain_text("Pole fell")
    tap("graph")
    expect(t.locator("#legend")).to_contain_text("Angular velocity")
    mode(1)
    tap("play")
    expect(t.locator("#status")).to_contain_text("Track limit")
    with t.expect_download() as download:
        tap("csv")
    rows = Path(download.value.path()).read_text().splitlines()
    assert rows[-1].startswith("1.0550000,")
    tap("sheet")
    expect(t.locator("#sheet")).to_have_text("Back to rig")
    tap("blind")
    expect(t.locator("#status")).to_contain_text("Blind")
    assert not calls and t.evaluate("mics.length===0 && sent.length===0")
    t.evaluate("window.deny=true")
    tap("connect")
    t.fill("#origin", WORKER)
    tap("prepare")
    expect(t.locator("#partner")).to_contain_text("declined")
    t.evaluate("window.deny=false")
    tap("connect")
    t.fill("#origin", WORKER)
    tap("prepare")
    with t.expect_popup() as pop:
        tap("approve")
    popup = pop.value
    popup.wait_for_selector("#approve")
    assert "simulation video" in popup.inner_text(
        "#media"
    ) and "$0.07" in popup.inner_text("#details")
    assert not calls and t.evaluate("sent.length===0")
    popup.click("#approve")
    expect(t.locator("#stream")).to_contain_text("frames sent")
    peer.wait_for_function("window.testVideo?.videoWidth>0")
    expect(t.locator("#caption")).to_have_text("Your first cue")
    assert t.evaluate(
        "mics.length===2 && mics.every(o=>o.video===false) && sent.length===1 && sent[0].canvas==='rig'"
    )
    assert peer.evaluate(
        "events.length===1 && events[0].content.includes('Which side') && !events[0].content.includes('°')"
    )
    mode(1)
    tap("play")
    expect(t.locator("#status")).to_contain_text("Track limit")
    tap("sheet")
    peer.wait_for_function("events.some(e=>e.content.includes('four frames'))")
    tap("mute")
    tap("api")
    expect(t.locator("#packets")).to_contain_text("session.started")
    tap("close")
    tap("end")
    expect(t.locator("#partner")).to_contain_text("15 s")
    assert t.evaluate("sent[0].track.readyState==='ended'")
    assert not errors and len(calls) == 1, errors
    print(
        "Physics passed free trials, recording, exports, mobile layout, denied mic, approval, WebRTC canvas video, visual prompts and shutdown."
    )
    browser.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        run(p, "--published" in sys.argv)
