"""Offline, real WebRTC peer-to-peer test. Only synthetic audio, no credentials."""

import json
from pathlib import Path
from subprocess import check_output
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SITE = "https://az9713.github.io/gpt-live-1.2-demo/"
WORKER = "https://personal.test.workers.dev"
APPROVAL = check_output(
    [
        "node",
        "--input-type=module",
        "-e",
        """
import worker from './gateway/worker.js';
const email = 'test@example.org';
const r = await worker.fetch(new Request('https://personal.test.workers.dev/'),
  {OWNER_EMAIL:email, OPENAI_API_KEY:'placeholder'},
  {access:{getIdentity:async()=>({email})}});
if (!r.ok) process.exit(1);
console.log(JSON.stringify({headers:Object.fromEntries(r.headers),body:await r.text()}));
""",
    ],
    cwd=ROOT,
)
APPROVAL = json.loads(APPROVAL)

PEER = """async sdp => {
 window.events = [];
 const pc = window.peer = new RTCPeerConnection();
 pc.ondatachannel = e => {
   const dc = window.dc = e.channel;
   dc.onopen = () => dc.send(JSON.stringify({type:'session.started'}));
   dc.onmessage = ({data}) => {
     const msg=JSON.parse(data);
     events.push(msg);
     if (msg.type==='session.close') dc.send(JSON.stringify({type:'session.closed',usage:{seconds:15}}));
     else dc.send(JSON.stringify({type:'session.output_transcript.delta',delta:'Your first cue'}));
   }
 };
 await pc.setRemoteDescription({type:'offer',sdp});
 const audio = new AudioContext(), dest = audio.createMediaStreamDestination();
 pc.addTrack(dest.stream.getAudioTracks()[0],dest.stream);
 await pc.setLocalDescription(await pc.createAnswer());
 if(pc.iceGatheringState!=='complete') await new Promise(r=>{
   pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete') r()};
   setTimeout(r,2500)
 });
 return pc.localDescription.sdp;
}"""


def run(p, live=None):
    browser = p.chromium.launch(
        args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"]
    )
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844}, permissions=["microphone"]
    )
    ctx.set_default_timeout(14000)
    errors, calls = [], []
    ctx.on("page", lambda page: page.on("pageerror", lambda e: errors.append(str(e))))
    peer = ctx.new_page()

    def serve(route):
        req = route.request
        if req.url.startswith(SITE):
            path = urlparse(req.url).path.removeprefix("/gpt-live-1.2-demo/")
            file = ROOT / "docs" / path
            if file.is_dir():
                file = file / "index.html"
            return route.fulfill(
                path=file,
                content_type={
                    ".html": "text/html; charset=utf-8",
                    ".js": "text/javascript",
                    ".svg": "image/svg+xml",
                    ".png": "image/png",
                    ".css": "text/css",
                }[file.suffix],
            )
        if req.url == WORKER + "/":
            return route.fulfill(**APPROVAL)
        if req.url == WORKER + "/start":
            assert (
                req.headers["origin"] == WORKER
                and req.headers["x-live-approval"] == "1"
            )
            body = req.post_data_json
            assert body["seconds"] == 60 and body["level"] == 0 and body["coach"] == 0
            assert body["project"] == "avadhana" and "m=video" not in body["sdp"]
            calls.append(True)
            assert len(calls) == 1
            answer = live(body) if live else peer.evaluate(PEER, body["sdp"])
            return route.fulfill(json={"sdp": answer, "remaining": 59000})
        errors.append("Unexpected external request")
        route.abort()

    ctx.route("**/*", serve)
    peer.goto(SITE)
    game = ctx.new_page()
    game.goto(SITE + "avadhana/")

    def tap(name):
        game.locator(f'[data-act="{name}"]:visible').last.click()

    tap("gatewayHome")
    assert game.evaluate("document.documentElement.scrollWidth<=innerWidth")
    for invalid in [
        "http://personal.test.workers.dev",
        "https://personal.test.workers.dev/?private=value",
        "https://other.example",
        "https://a.b.workers.dev@evil.test",
    ]:
        game.fill("#worker", invalid)
        tap("prepare")
        assert game.inner_text("#validation") and not game.input_value("#worker")
    game.fill("#worker", WORKER)
    game.check("#saveWorker")

    def open_worker():
        game.select_option("#allowance", "60")
        tap("prepare")
        with game.expect_popup() as pop:
            tap("openGateway")
        popup = pop.value
        popup.wait_for_selector("#approve:visible")
        assert "$0.050" in popup.inner_text("#details")
        assert not calls
        return popup

    popup = open_worker()
    popup.evaluate("setTimeout(() => document.getElementById('cancel').click(), 40)")
    game.wait_for_selector("h2:text-is('Voice unavailable')")
    tap("home")
    tap("gatewayHome")
    assert game.input_value("#worker") == WORKER
    popup = open_worker()
    popup.click("#approve")
    game.wait_for_selector("#liveTools:visible")
    assert len(calls) == 1
    game.wait_for_function("document.querySelector('#caption')?.textContent.length>0")
    tap("mute")
    assert game.inner_text("#mic") == "Muted"
    tap("mute")
    tap("next")
    if not live:
        peer.wait_for_function("events.length>=2")
        assert peer.evaluate(
            "events[0].type==='session.instructions.append' && events[0].content.includes('elephant')"
        )
        peer.evaluate(
            "dc.send(JSON.stringify({type:'session.input_transcript.delta',delta:'spoken words'}))"
        )
        game.wait_for_function(
            "document.querySelector('#answer')?.value==='spoken words'"
        )
    tap("stop")
    game.wait_for_function(
        "document.querySelector('#ended')?.textContent.includes('estimated')"
    )
    print("Call finalized.", game.inner_text("#ended"))
    if not live:
        assert peer.evaluate("events.at(-1).type==='session.close'")
    assert not errors, errors
    assert game.inner_text("#mode") == "Free play"
    assert game.evaluate("Object.values(localStorage).every(x=>x=== '" + WORKER + "')")
    browser.close()
    print(
        "Popup, cancel, approval, WebRTC audio track, captions, mute, next, close and free fallback passed."
    )


if __name__ == "__main__":
    with sync_playwright() as p:
        run(p)
