"""Exercise the physics lab with synthetic WebRTC peers and no OpenAI requests."""

from pathlib import Path
import sys
from playwright.sync_api import Error, expect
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
).replace(
    "events.push(msg);",
    """events.push(msg);
     if (msg.content?.startsWith("UI STATUS")) return;
     if (msg.type === 'session.instructions.append' && msg.content.includes('one step at a time')) {
       const tone = audio.createOscillator();
       tone.connect(dest);
       tone.start();
       tone.stop(audio.currentTime + 0.4);
       dc.send(JSON.stringify({type:'session.output_transcript.delta',delta:'Press Run to begin.'}));
       return;
     }""",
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
    calls, errors, extensions = [], [], []
    releases, conflicts = [], []
    ticket = "00000000-0000-4000-8000-000000000001"
    context.on("page", lambda t: t.on("pageerror", lambda err: errors.append(str(err))))
    peer = context.new_page()

    local = "http://127.0.0.1:8803"

    def route(r):
        req = r.request
        loopback = req.url.startswith(local + "/")
        if req.url.startswith(SITE) or (loopback and req.method == "GET"):
            if online and not loopback:
                return r.continue_()
            path = (
                ROOT
                / "docs"
                / urlparse(req.url).path.removeprefix("/gpt-live-1.2-demo/").lstrip("/")
            )
            if path.is_dir():
                path = path / "index.html"
            if loopback and path.name == "index.html":
                return r.fulfill(
                    body=path.read_text(encoding="utf-8").replace(
                        'data-runner="cloud"', 'data-runner="local"'
                    ),
                    content_type="text/html; charset=utf-8",
                )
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
        if req.url == local + "/release":
            assert (
                req.headers["origin"] == local and req.headers["x-live-approval"] == "1"
            )
            assert req.post_data_json == {"ticket": ticket}
            releases.append(True)
            if len(releases) == 1:
                peer.evaluate(
                    "dc.send(JSON.stringify({type:'session.closed',usage:{seconds:15}}))"
                )
                return r.fulfill(json={})
            return r.fulfill(status=503, json={})
        if req.url in {WORKER + "/extend", local + "/extend"}:
            assert req.headers["origin"] == (local if loopback else WORKER)
            assert req.headers["x-live-approval"] == "1"
            data = req.post_data_json
            assert data == {"ticket": ticket, "seconds": 360}
            extensions.append(req.url)
            return r.fulfill(json={"seconds": 360, "remaining": 321000})
        if req.url in {WORKER + "/start", local + "/start"}:
            assert (
                req.headers["origin"] == (local if loopback else WORKER)
                and req.headers["x-live-approval"] == "1"
            )
            body = req.post_data_json
            restart = not loopback and len(calls) == 1
            assert body["project"] == "physics"
            assert body["seconds"] == (600 if restart else 60)
            if restart:
                assert body["level"] == 3
                assert body.pop("previousTicket") == ticket
            if loopback and len(calls) == 1:
                assert body.pop("previousTicket") == ticket
            if loopback and len(calls) == 2:
                if not conflicts:
                    conflicts.append(True)
                    return r.fulfill(status=409, json={"conflict": ticket})
                assert body.pop("previousTicket") == ticket
            assert set(body) == {"project", "level", "coach", "seconds", "sdp"}
            assert "m=video" in body["sdp"] and "H264/90000" in body["sdp"]
            calls.append(True)
            return r.fulfill(
                json={
                    "sdp": peer.evaluate(VIDEO, body["sdp"]),
                    "remaining": 598000 if restart else 29500,
                    "ticket": ticket,
                    "uiContext": True,
                }
            )
        errors.append("unexpected network request")
        r.abort()

    context.route("**/*", route)
    peer.goto(SITE)
    t = context.new_page()

    t.add_init_script("""
    const RTC=window.RTCPeerConnection;
    window.RTCPeerConnection=class extends RTC {
      constructor(...args){ super(...args); window.labPeer=this; }
    };
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      if(this.srcObject instanceof MediaStream)window.labAudio=this;
      return play.apply(this,args);
    };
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

    def guide_me():
        expect(t.locator("#visionState")).to_contain_text("On air")
        button = t.get_by_role("button", name="Guide me", exact=True)
        expect(button).to_be_enabled()
        button.click()
        expect(t.locator("#caption")).to_contain_text("Press Run to begin.")
        assert peer.evaluate(
            "events.at(-1).type==='session.instructions.append' && events.at(-1).content.includes('one step at a time')"
        )
        t.wait_for_function("""async () => {
          if (!window.labAudio || labAudio.paused || labAudio.muted || !labAudio.currentTime) return false;
          const report=await labPeer.getStats();
          return [...report.values()].some(s=>s.type==='inbound-rtp' && s.kind==='audio' && s.totalAudioEnergy>0);
        }""")

    def extend_session(loopback):
        # The fake answer starts just inside the last 30 seconds.
        expect(t.locator("#timeWarning")).to_contain_text("30-second warning")
        expect(t.locator("#spend")).to_have_attribute("max", "60")
        t.evaluate("window.originalPeer=labPeer")
        old_caption = t.inner_text("#caption")
        previous = len(extensions)
        for confirm in [False, True]:
            if loopback:
                tap("extend")
                expect(t.locator("#extensionPrice")).to_contain_text("$0.35")
                tap("confirmTime" if confirm else "cancelTime")
            else:
                with t.expect_popup() as w:
                    tap("extend")
                popup = w.value
                expect(popup.locator("#title")).to_have_text("Extend Phase Lab")
                expect(popup.locator("#details")).to_contain_text("$0.35")
                # Cancel calls window.close() synchronously. Chromium can close
                # the target before the click acknowledgement reaches Playwright.
                with popup.expect_event("close"):
                    try:
                        popup.click("#approve" if confirm else "#cancel")
                    except Error:
                        if not popup.is_closed():
                            raise
                expect(t.locator("#toast")).to_contain_text(
                    "Added 5 minutes" if confirm else "Extension cancelled"
                )
            expect(t.locator("#extend")).to_be_enabled()
            assert len(extensions) == previous + int(confirm)
            if not confirm:
                expect(t.locator("#timeWarning")).to_be_visible()
                expect(t.locator("#spend")).to_have_attribute("max", "60")
        expect(t.locator("#timeWarning")).to_be_hidden()
        expect(t.locator("#spend")).to_have_attribute("max", "360")
        expect(t.locator("#visionState")).to_contain_text("On air · 5:")
        expect(t.locator("#billNote")).to_contain_text("$0.42")
        expect(t.locator("#caption")).to_have_text(old_caption)
        assert t.evaluate(
            "labPeer===originalPeer && sent.length===1 && sent[0].track.readyState==='live'"
        )
        assert peer.evaluate(
            "dc.readyState==='open' && !events.some(e=>e.type==='session.close')"
        )
        peer.evaluate("""()=>{
           for (const seconds of [20,24,24]) dc.send(JSON.stringify({type:'session.usage.updated',usage:{seconds}}))
        }""")
        t.wait_for_function(
            "document.querySelector('#spend').value>=24 && document.querySelector('#spend').value<26"
        )
        assert t.evaluate(
            "document.querySelector('#callCost').textContent===document.querySelector('#totalCost').textContent"
        )
        tap("probe")
        expect(t.locator("#caption")).to_contain_text("Your first cue")

    def mode(i):
        t.locator(f'[data-go="mode"][data-id="{i}"]').click()

    expect(t.locator("#theta")).to_have_text("16.0°")
    expect(t.locator("#totalCost")).to_have_text("$0.000")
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
    expect(t.locator("#blindHint")).to_be_visible()
    assert not calls and t.evaluate("mics.length===0 && sent.length===0")
    t.evaluate("window.deny=true")
    tap("connect")
    assert [
        x.split(" min")[0] for x in t.locator("#seconds option").all_text_contents()
    ] == ["1", "3", "5", "10", "15", "30"]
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
    expect(t.get_by_role("button", name="Guide me", exact=True)).to_have_count(0)
    popup.click("#approve")
    expect(t.locator("#stream")).to_contain_text("frames sent")
    expect(t.locator("#blindHint")).to_be_hidden()
    peer.wait_for_function("window.testVideo?.videoWidth>0")
    expect(t.locator("#caption")).to_have_text("Your first cue")
    assert t.evaluate(
        "mics.length===2 && mics.every(o=>o.video===false) && sent.length===1 && sent[0].canvas==='rig'"
    )
    assert peer.evaluate(
        """events.length===2 && events[0].type==="session.thinking.append" && events[0].content.includes("0.1×, 0.25×, 0.5×, 1×, 1.5×") &&
        events[0].content.includes("Balance | blind test") &&
        events[1].content.includes('Which side') && events.every(e=>!e.content.includes('°'))"""
    )
    for speed in ["0.5", "1.5"]:
        t.select_option("#speed", speed)
        peer.wait_for_function(
            "s=>events.at(-1)?.content.includes('Playback speed '+s+'×')", arg=speed
        )
        assert peer.evaluate(
            "events.at(-1).content.startsWith('UI STATUS') && !events.at(-1).content.includes('°')"
        )
    guide_me()
    assert peer.evaluate("events.at(-1).content.includes('Advance one frame')")
    peer.evaluate("""()=>{
      for (const delta of ['1.', '5', ' times.']) {
        dc.send(JSON.stringify({type:'session.input_transcript.delta',delta:'a'}))
        dc.send(JSON.stringify({type:'session.output_transcript.delta',delta}))
      }
    }""")
    expect(t.locator("#caption")).to_contain_text("1.5 times.")
    expect(t.locator("#caption")).to_contain_text("Press Run to begin.")
    extend_session(False)
    print(
        "Worker extension, cancelled approval, warning, meter and retained channel passed."
    )
    print(
        "Pages popup approval, On air, Guide me instruction, caption and test audio passed."
    )
    tap("step")
    # The position and first-frame measurement render on the next animation frame.
    expect(t.locator("#firstFrame")).to_be_visible()
    expect(t.locator("#firstResult")).to_contain_text(
        "left" if t.inner_text("#pos").startswith("-") else "right"
    )
    assert (
        f"{abs(float(t.inner_text('#pos').split()[0])) * 1000:.2f} mm"
        in t.inner_text("#firstResult")
    )
    assert peer.evaluate("events.every(e=>!e.content?.includes('mm '))")
    tap("newPose")
    expect(t.locator("#firstFrame")).to_be_hidden()
    mode(1)
    tap("play")
    expect(t.locator("#status")).to_contain_text("Track limit")
    tap("sheet")
    peer.wait_for_function(
        "events.some(e=>e.content?.includes('Inspect the four frames'))"
    )
    assert peer.evaluate(
        "events.some(e=>e.content?.includes('Delay | four-frame comparison') && e.content.includes('Sensor delay'))"
    )
    tap("mute")
    tap("api")
    expect(t.locator("#packets")).to_contain_text("session.started")
    tap("close")
    tap("end")
    expect(t.locator("#partner")).to_contain_text("15 s")
    expect(t.locator("#totalCost")).to_have_text("$0.018")
    expect(t.locator("#billNote")).to_contain_text("15 s reported")
    assert t.evaluate("sent[0].track.readyState==='ended'")
    assert not errors and len(calls) == 1, errors
    peer.reload()
    tap("connect")
    expect(t.locator("#origin")).to_have_value(WORKER)
    t.select_option("#seconds", "3")
    tap("prepare")
    with t.expect_popup() as second:
        tap("approve")
    approval = second.value
    expect(approval.locator("#details")).to_contain_text("600 seconds")
    expect(approval.locator("#details")).to_contain_text("$0.700")
    expect(approval.locator("#stop")).to_be_hidden()
    approval.click("#approve")
    expect(t.locator("#stream")).to_contain_text("frames sent")
    expect(t.locator("#spend")).to_have_attribute("max", "600")
    expect(t.locator("#timeWarning")).to_be_hidden()
    expect(t.locator("#speed")).to_have_value("1.5")
    tap("end")
    expect(t.locator("#partner")).to_contain_text("15 s")
    expect(t.locator("#totalCost")).to_have_text("$0.035")
    tap("connect")
    expect(t.locator("#seconds")).to_have_value("3")
    tap("close")
    assert len(calls) == 2 and not errors, errors
    print("Pages restart, ten-minute approval, speed, duration and visit meter passed.")
    if not online:
        calls.clear()
        # Use only intercepted requests, even if the real loopback server is running.
        peer.reload()
        for interrupt in [False, True]:
            if not interrupt:
                t.goto(local + "/physics/")
            if interrupt:
                t.evaluate("""()=>{
                  const observer=new MutationObserver(()=>{
                    if(document.querySelector('#msg')?.textContent.includes('Connecting to OpenAI')){
                      observer.disconnect();
                      Object.defineProperty(document,'hidden',{value:true});
                      document.dispatchEvent(new Event('visibilitychange'));
                    }
                  });
                  observer.observe(document,{subtree:true,childList:true});
                }""")
            tap("connect")
            if not interrupt:
                t.select_option("#seconds", "3")
                expect(t.locator('[data-go="prepare"]')).to_have_text(
                    "Start paid call · $0.70"
                )
                t.select_option("#seconds", "0")
            expect(t.locator('[data-go="prepare"]')).to_have_text(
                "Start paid call · $0.07"
            )
            assert len(calls) == (1 if interrupt else 0)
            tap("prepare")
            assert len(context.pages) == 2
            if interrupt:
                expect(t.locator("#partner")).to_contain_text(
                    "hidden during connection"
                )
                tap("api")
                expect(t.locator("#packets")).to_contain_text("tab.hidden")
                assert float(t.inner_text("#totalCost")[1:]) > float(
                    t.inner_text("#callCost")[1:]
                )
                expect(t.locator("#billNote")).to_contain_text("unconfirmed")
                tap("close")
            else:
                expect(t.locator("#stream")).to_contain_text("frames sent")
                guide_me()
                extend_session(True)
                tap("end")
                expect(t.locator("#partner")).to_contain_text("15 s")
                expect(t.locator('#partner [data-go="connect"]')).to_have_text(
                    "Restart GPT-Live"
                )
                assert len(releases) == 1
                peer.reload()
        assert not errors and len(calls) == 2, errors
        t.reload()
        tap("connect")
        tap("prepare")
        expect(t.locator("#pop")).to_have_text("End other call & start · $0.07")
        assert len(calls) == 2 and len(releases) == 2
        tap("approve")
        expect(t.locator("#stream")).to_contain_text("frames sent")
        tap("end")
        expect(t.locator("#partner")).to_contain_text("15 s")
        assert not errors and len(calls) == 3 and len(releases) == 3, errors
        print(
            "Automatic release, ticketed restart, conflict approval and UI status passed."
        )
        print(
            "Local same-tab approval, On air, Guide me and hidden-tab diagnosis passed."
        )
    print(
        "Physics passed free trials, recording, exports, mobile layout, denied mic, approval, WebRTC canvas video, visual prompts and shutdown."
    )
    browser.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        run(p, "--published" in sys.argv)
