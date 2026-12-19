import {
  GatewayLive,
  gatewayOrigin,
  remembered,
  remember,
} from "../shared/gateway.js";
import { labLimits as rates, cost, increment, maxDuration } from "./timing.mjs";
import { extendCall } from "./extend.mjs";
const $ = (id) => document.getElementById(id);
const runner = document.documentElement.dataset.runner;
const probe =
  "Answer aloud now. Look at the latest simulation frame. Which side of the cyan pivot is the orange ball on? For active balance from rest, which way should the motor accelerate the cart first to reduce the lean? Distinguish this from passive recoil. Two short sentences.";
const html = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const btn = (go, label, style = "") =>
  '<button class="' + style + '" data-go="' + go + '">' + label + "</button>";
export function partner({
  modal,
  toast,
  pose,
  icon,
  mode,
  blind,
  sheet,
  controls,
}) {
  let lastUI = "",
    previousTicket,
    previousOrigin,
    selectedLevel = 0,
    restart = false;
  function sync() {
    if (!v?.ready || v.closed) return;
    const c = controls();
    const snapshot = [
      c.mode,
      c.view,
      c.controller,
      "main button " + c.playback,
      "Playback speed " + c.speed,
      (c.mobile ? "sliders below" : "sliders beside") + " rig: " + c.sliders,
      c.graph,
      c.pinned ? "Unpin" : c.recorded ? "Pin run" : "",
      c.step && "Advance one frame",
      c.frames && (sheet() ? "Back to rig" : "4 frames"),
      c.drag && "drag bob",
      c.recorded && "CSV",
    ]
      .filter(Boolean)
      .join(" | ");
    if (snapshot === lastUI) return;
    const intro = lastUI ? "" : "Speed choices below rig: " + c.speeds + ". ";
    if (v.instruct("UI STATUS (silent). " + intro + snapshot, true))
      lastUI = snapshot;
  }
  const compare =
    "Inspect the four frames in reading order. Compare the orange bob relative to the pivot in the first and last frames. Is the lean growing or shrinking? Cite visible evidence and one uncertainty. Do not guess hidden settings.";
  function question() {
    return sheet()
      ? compare
      : mode() === 2
        ? "Describe the visible lean and locate the pivot. With the cart locked, how could a vertical drive change stability? Avoid guessing the frequency."
        : probe;
  }
  const panel = $("partner"),
    label = $("visionState");
  let v = null,
    muted = false,
    timer,
    alarm,
    wait,
    events = [],
    stats,
    seconds,
    spoken = "",
    newTurn = false,
    responseTimer,
    initial = false,
    launch = 0,
    failed = "";
  let extending,
    returnTimer,
    warned = false;
  let totalSeconds = 0,
    latestUsage = null,
    uncertain = false;
  const dollars = (s) => "$" + ((s * 0.07) / 60).toFixed(3);
  function showBill(current, final) {
    const now = performance.now();
    const estimate = latestUsage
      ? latestUsage.seconds + (now - latestUsage.at) / 1000
      : (now - current.started) / 1000;
    const used =
      final?.state === "confirmed"
        ? final.seconds
        : Math.min(seconds, Math.max(15, estimate));
    $("billTitle").textContent = final ? "Last call · est." : "Call estimate";
    $("callCost").textContent = dollars(used);
    $("liveDollars").textContent = dollars(used) + " est.";
    $("totalCost").textContent = dollars(totalSeconds + used);
    $("spend").max = seconds;
    $("spend").value = used;
    if (final) {
      totalSeconds += used;
      uncertain ||= final.state !== "confirmed";
    }
    $("billNote").textContent =
      (final
        ? final.state === "confirmed"
          ? used + " s reported"
          : "Usage unconfirmed"
        : cost(seconds) + " approved limit · $0.07/min") +
      (uncertain ? " · Visit includes unconfirmed time" : "");
  }
  const bar = $("sending"),
    extension = $("addTime");
  function resetWarning() {
    warned = false;
    bar.classList.remove("urgent");
    $("timeWarning").textContent = "";
  }
  function clearExtension() {
    clearTimeout(returnTimer);
    extending?.abort();
    extending = null;
    extension.close();
    resetWarning();
  }
  function clock(current) {
    const left = Math.max(
      0,
      Math.ceil((current.deadline - performance.now()) / 1000),
    );
    const time =
      Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
    label.textContent = "On air · " + time;
    $("sendingLabel").textContent =
      left <= 30 ? "Time left · " + time : "Sharing rig · " + label.textContent;
    if (left <= 30 && !warned) {
      warned = true;
      bar.classList.add("urgent");
      $("timeWarning").textContent = "30-second warning";
      trace("limit.warning", "in", left);
    }
    if (left < 25 && $("timeWarning").textContent === "30-second warning")
      $("timeWarning").textContent = "Ending soon";
    $("extend").disabled = !!extending || current.closed || left === 0;
    const text = extending ? "Approving…" : "Extend session";
    if ($("extend").textContent !== text) $("extend").textContent = text;
  }
  function requestTime() {
    if (!v?.ready || v.closed || extending) return;
    if (!v.ticket)
      return toast("Update your gateway to enable extensions for new calls.");
    if (seconds + increment > maxDuration)
      return toast("This call has reached its maximum duration.");
    if (v.local) {
      $("extensionPrice").textContent =
        "Add " +
        increment / 60 +
        " minutes for an estimated " +
        cost(increment) +
        " more. New limit " +
        (seconds + increment) / 60 +
        " minutes (" +
        cost(seconds + increment) +
        " total estimate).";
      extension.showModal();
    } else approveTime();
  }
  async function approveTime() {
    if (!v?.ready || v.closed || extending || (v.local && !extension.open))
      return;
    extension.close();
    const current = v,
      pending = (extending = new AbortController());
    clock(current);
    trace("extension.requested", "out", seconds + increment);
    const timeout = setTimeout(
      () => pending.abort(),
      current.local ? 10000 : 60000,
    );
    try {
      const ok = await extendCall(current, seconds, pending.signal);
      if (v !== current || current.closed) return;
      if (ok) {
        seconds += increment;
        resetWarning();
        showBill(current);
        trace("extension.approved", "in", seconds);
        toast("Added 5 minutes. Same call · " + seconds / 60 + " min total.");
      } else {
        trace("extension.cancelled", "in");
        toast("Extension cancelled. Timer unchanged.");
      }
    } catch (error) {
      if (v === current && !current.closed) {
        trace("extension.unconfirmed", "in");
        toast(
          error.name === "AbortError" || error.name === "TypeError"
            ? "Extra time unconfirmed. Original timer still running."
            : error.message,
        );
      }
    } finally {
      clearTimeout(timeout);
      if (extending === pending) {
        extending = null;
        if (v === current && !current.closed) {
          clock(current);
          if (document.hidden)
            returnTimer = setTimeout(() => {
              if (v === current && document.hidden)
                end("Call ended while the lab was hidden.");
            }, 5000);
        }
      }
    }
  }
  function trace(type, direction, n) {
    if (type === "session.usage.updated" && v && Number.isFinite(n) && n >= 0) {
      latestUsage = { seconds: n, at: performance.now() };
      showBill(v);
    }
    events.push(
      ((performance.now() - launch) / 1000).toFixed(1) +
        "s " +
        (direction === "in" ? "← " : "→ ") +
        type +
        (Number.isFinite(n) ? " " + n + " s" : ""),
    );
    if (events.length > 40) events.shift();
    updateInspector();
  }
  function updateInspector() {
    if (!$("packets")) return;
    $("packets").textContent =
      "Canvas · 1200 × 650 · up to 15 fps\nH.264 over WebRTC · send only\n" +
      (stats
        ? "Encoded frames " +
          stats.frames +
          " · " +
          (stats.bytes / 1024).toFixed(1) +
          " KiB sent"
        : "Waiting for outbound media") +
      "\n\n" +
      (events.join("\n") || "No call yet. Live events appear here.");
    $("packets").scrollTop = $("packets").scrollHeight;
  }
  function inspector() {
    modal(
      "GPT-Live 1.2 · vision",
      '<p>The browser captures only the apparatus canvas and your microphone. No desktop or webcam access. A separate WebRTC data channel carries questions and captions. The coach also receives the control names, available actions, active tab, view and playback speed. Slider values, solver data and the blind answer stay out of these messages.</p><pre>POST /v1/live/sessions\nmodel   gpt-live-1.2\nstore   false\nmedia   audio + canvas video</pre><pre id="packets"></pre><p>Frame counts measure browser output. GPT-Live samples the video and can miss fast motion. Slow playback or pause to examine a pose. Pausing the simulation does not pause billing.</p><a href="https://developers.openai.com/api/docs/guides/voice-webrtc" target="_blank" rel="noopener">WebRTC guide ↗</a>',
    );
    updateInspector();
  }
  function idle(note = "") {
    label.textContent = note ? "Offline" : "Vision";
    panel.innerHTML =
      (note
        ? '<div class="outcome" role="status">' + html(note) + "</div>"
        : "") +
      (restart
        ? ""
        : "<p>Ask about the controls or try a blind test. Once you’re <strong>On air</strong>, select <strong>Guide me</strong> for a spoken walkthrough.</p>") +
      btn(
        "connect",
        icon("wave") + (restart ? "Restart GPT-Live" : "Connect lab partner"),
        "primary",
      ) +
      (restart
        ? '<p class="restartNote">New conversation · keeps this experiment</p>'
        : btn("sample", icon("play") + "Hear a real vision test", "link"));
  }
  function open() {
    if (v) {
      panel.scrollIntoView({ block: "center" });
      return;
    }
    if (runner === "offline")
      return modal(
        "Sample mode",
        "<p>Start the local runner with a server-side OpenAI credential, or connect your personal Worker from the public lab.</p>",
      );
    const origin = previousOrigin || remembered();
    modal(
      restart ? "Restart GPT-Live" : "Connect GPT-Live 1.2",
      "<p>Share your microphone, rig video and lab controls with OpenAI. Your camera and desktop stay private.</p>" +
        (runner === "local"
          ? ""
          : '<p>Use a Worker you control with the Project 03 update. <a href="https://github.com/az9713/gpt-live-1.2-demo/tree/main/gateway#use-the-physics-lab" target="_blank" rel="noopener">Setup or upgrade ↗</a></p><label>Your Worker address<input id="origin" value="' +
            html(origin) +
            '" placeholder="https://name.account.workers.dev" autocomplete="off" spellcheck="false"></label><label><input id="remember" type="checkbox" ' +
            (remembered() ? "checked" : "") +
            ">Remember address on this device</label><p>Never enter a key here. The Worker selects the media destination.</p>") +
        '<label>Maximum connection time<select id="seconds">' +
        rates
          .map(
            (s, i) =>
              '<option value="' +
              i +
              '">' +
              s / 60 +
              " min · " +
              cost(s) +
              " estimated</option>",
          )
          .join("") +
        '</select></label><p>Stay on this tab. Setup can cost 15 seconds. Pausing or muting keeps the meter running at up to $0.07/min.</p><p class="details">You’ll get a 30-second warning. Extend by 5 minutes ($0.35) to keep talking.</p><p id="error" role="alert"></p>' +
        btn("prepare", "Prepare microphone", "primary"),
    );
    $("seconds").value = String(selectedLevel);
    if (runner === "local") {
      const update = () => {
        $("body").querySelector('[data-go="prepare"]').textContent =
          "Start paid call · " + cost(rates[+$("seconds").value]);
      };
      $("seconds").onchange = update;
      update();
    }
  }
  function start() {
    const origin = runner === "local" ? "" : gatewayOrigin($("origin").value);
    if (runner !== "local" && !origin) {
      $("origin").value = "";
      $("error").textContent =
        "Enter only the HTTPS address of your workers.dev gateway.";
      return;
    }
    if (runner !== "local") remember($("remember").checked ? origin : "");
    const level = +$("seconds").value;
    selectedLevel = level;
    seconds = rates[level];
    lastUI = "";
    $("modal").close();
    $("recording")?.pause();
    events = [];
    stats = null;
    muted = false;
    latestUsage = null;
    initial = false;
    failed = "";
    spoken = "";
    newTurn = false;
    launch = performance.now();
    const current = (v = new GatewayLive((e) => event(current, e), {
      project: "physics",
      canvas: $("rig"),
      previousTicket: previousOrigin === origin ? previousTicket : undefined,
      local: runner === "local",
      origin,
      seconds,
      trace,
    }));
    label.textContent = "Setup";
    trace("microphone.requested", "out");
    panel.innerHTML =
      '<p id="msg">Allow your microphone to continue…</p><div class="tools"><button data-go="approve" id="pop" class="primary" hidden>Open approval window ↗</button>' +
      btn("end", "Cancel") +
      "</div>";
    panel.scrollIntoView({ block: "nearest" });
    v.start(level, 0);
  }
  function finish(text) {
    clearExtension();
    $("sending").hidden = true;
    clearInterval(timer);
    clearTimeout(wait);
    clearTimeout(alarm);
    clearTimeout(responseTimer);
    if (v?.started !== undefined) {
      restart = true;
      previousTicket = v.ticket;
      previousOrigin = v.local ? "" : v.origin;
    }
    v = null;
    document.querySelector(".connect").innerHTML =
      icon("wave") + (restart ? "Restart GPT-Live" : "Talk to GPT-Live");
    idle(text);
    if (spoken)
      panel.insertAdjacentHTML(
        "beforeend",
        "<details><summary>Recent captions</summary><p>" +
          html(spoken).replaceAll("\n", "<br>") +
          "</p></details>",
      );
  }
  function end(reason = "") {
    if (!v) return;
    const current = v;
    if (current.closed) return;
    if (reason) failed = reason;
    if (current.started === undefined) {
      finish(
        failed ||
          (current.submitting
            ? "Stopped during approval. Setup may have been billed. Check OpenAI usage."
            : "Cancelled before connection."),
      );
      current.close();
      return;
    }
    clearTimeout(wait);
    clearInterval(timer);
    clearExtension();
    label.textContent = "Closing";
    panel.innerHTML =
      '<p id="msg" role="status">Ending call and checking usage…</p>';
    $("sending").hidden = true;
    current.close();
  }
  function ask(question) {
    if (!v?.ready || v.closed || !stats?.frames)
      return toast("Waiting for video frames.");
    sync();
    if (v.instruct(question)) {
      if (!spoken) $("caption").textContent = "Watching the rig…";
      newTurn = true;
      clearTimeout(responseTimer);
      responseTimer = setTimeout(() => {
        if ($("caption") && newTurn && !spoken)
          $("caption").textContent =
            "Ask out loud, or press Guide me for your next step.";
      }, 6500);
    }
  }
  async function statsTick(current) {
    if (v !== current || current.closed) return;
    sync();
    showBill(current);
    clock(current);
    try {
      const data = await current.videoSender.getStats();
      if (v !== current || current.closed) return;
      data.forEach((r) => {
        if (r.type === "outbound-rtp" && !r.isRemote)
          stats = {
            frames: r.framesEncoded || r.framesSent || 0,
            bytes: r.bytesSent || 0,
          };
      });
      const guide = panel.querySelector('[data-go="guideMe"]');
      if (guide) guide.disabled = !stats?.frames;
      $("stream").textContent = stats?.frames
        ? (muted ? "Mic muted" : "Mic on") +
          " · " +
          stats.frames +
          " frames sent"
        : "Starting video";
      updateInspector();
      if (stats?.frames && !initial) {
        initial = true;
        clearTimeout(alarm);
        wait = setTimeout(() => {
          if (v === current && !current.closed)
            ask(
              sheet()
                ? compare
                : blind()
                  ? probe
                  : "Speak now. Inspect the current image. Say briefly what you can see about the orange bob relative to the cyan pivot. Invite a test. Do not guess hidden variables.",
            );
        }, 1800);
      }
    } catch {}
  }
  function event(current, e) {
    if (v !== current) return;
    switch (e.kind) {
      case "prepared":
        trace("microphone.ready", "in");
        if (current.local) {
          if (document.hidden) return end("Keep this tab visible to start.");
          current.approveLocalLab();
          break;
        }
        $("msg").textContent = "Mic muted. Verify the address: " + v.origin;
        $("pop").hidden = false;
        panel.scrollIntoView({ block: "nearest" });
        break;
      case "conflict":
        $("msg").textContent =
          "Another lab call may still be active. Your microphone is muted. Start here and end the other call?";
        $("pop").textContent = "End other call & start · " + cost(seconds);
        $("pop").hidden = false;
        panel.scrollIntoView({ block: "nearest" });
        break;
      case "approving":
        $("pop").hidden = true;
        trace(current.local ? "approval.submitted" : "approval.opened", "out");
        $("msg").textContent = current.local
          ? "Starting paid call. Keep this tab visible…"
          : "Approve in the new window and return here.";
        break;
      case "approved":
        trace("gateway.answer", "in");
        showBill(current);
        label.textContent = "Connecting";
        $("msg").textContent = "Connecting to OpenAI… Keep this tab visible.";
        break;
      case "ready":
        sync();
        $("sending").hidden = false;
        document.querySelector(".connect").innerHTML = icon("wave") + "On air";
        panel.innerHTML =
          '<p id="stream" class="sub"></p><div id="caption" aria-live="polite">Waiting for canvas video…</div><div class="tools">' +
          btn("guideMe", "Guide me", "primary") +
          btn("probe", "Read pose") +
          btn("explain", "Explain motion") +
          btn("mute", "Mute") +
          btn("end", "End call", "stop") +
          "</div>" +
          btn("api", "Inspect API & frames", "link");
        panel.querySelector('[data-go="guideMe"]').disabled = true;
        document.querySelector(".tabs").scrollIntoView({ block: "start" });
        timer = setInterval(() => statsTick(current), 500);
        statsTick(current);
        alarm = setTimeout(() => {
          if (!initial) {
            failed = "No outbound video detected. Try a different browser.";
            end();
          }
        }, 11000);
        if (v.blocked) event(current, { kind: "playback" });
        break;
      case "heard":
        newTurn = true;
        clearTimeout(wait);
        break;
      case "caption":
        clearTimeout(responseTimer);
        // Transcript deltas can interleave with speech input or a button press.
        // Preserve the prior words even if the next delta finishes a sentence.
        if (
          ((/[.!?]$/.test(spoken) && /^[\p{Lu}\p{N}]/u.test(e.text)) ||
            (newTurn && /\p{Ll}$/u.test(spoken) && /^\p{Lu}/u.test(e.text))) &&
          !(/\d\.$/.test(spoken) && /^\d/.test(e.text))
        ) {
          spoken += "\n";
          newTurn = false;
        }
        if (!spoken) newTurn = false;
        spoken = (spoken + e.text).slice(-1500);
        $("caption").textContent = spoken;
        $("caption").scrollTop = $("caption").scrollHeight;
        break;
      case "playback":
        current.blocked = true;
        if ($("caption") && !panel.querySelector('[data-go="audio"]'))
          panel.insertAdjacentHTML(
            "afterbegin",
            btn("audio", "Tap to hear GPT-Live", "primary"),
          );
        break;
      case "problem":
        trace("connection.error", "in");
        failed = e.message;
        end();
        break;
      case "end":
        showBill(current, e);
        finish(
          (failed ||
            (current.limitReached ? "Time limit reached." : "") ||
            (!current.ready
              ? "The call ended before GPT-Live was ready."
              : "Call ended.")) +
            " " +
            (e.state === "confirmed"
              ? e.seconds + " s · up to " + cost(e.seconds) + " estimated."
              : "Usage unconfirmed. Check OpenAI usage."),
        );
        break;
    }
  }
  function challenge() {
    if (!v?.ready) return;
    clearTimeout(wait);
    const current = v;
    wait = setTimeout(() => {
      if (v === current && initial && blind()) ask(question());
    }, 1900);
  }
  function action(op) {
    switch (op) {
      case "api":
        return inspector();
      case "connect":
        return open();
      case "prepare":
        return start();
      case "approve":
        if (v?.local) v.approveLocalLab();
        else v?.open();
        break;
      case "end":
        end();
        break;
      case "extend":
        requestTime();
        break;
      case "confirmTime":
        approveTime();
        break;
      case "cancelTime":
        extension.close();
        break;
      case "guideMe":
        clearTimeout(wait);
        ask(
          "Speak now. Guide me through this pendulum lab one step at a time. Give just one action with its exact label and location, then wait for me. " +
            (blind() &&
            controls().drag &&
            controls().controller === "Auto balance"
              ? "Test your prediction. Ask me to press Advance one frame, the triangle with a bar next to Reset below the rig. Ask me to compare the first-frame result below the rig with your prediction. You cannot see the result."
              : "Use the latest UI STATUS. Suggest a control that is available now and explain what to watch for."),
        );
        break;
      case "probe":
        clearTimeout(wait);
        ask(question());
        break;
      case "explain":
        clearTimeout(wait);
        ask(
          sheet()
            ? compare
            : "Use the sequence of frames you actually saw. Describe the change, offer a physical explanation and propose one test to distinguish it from an alternative. Say if there was too little motion to tell.",
        );
        break;
      case "audio":
        panel.querySelector('[data-go="audio"]').remove();
        v.play();
        break;
      case "mute":
        muted = !muted;
        v.mute(muted);
        panel.querySelector('[data-go="mute"]').textContent = muted
          ? "Unmute"
          : "Mute";
        break;
      case "sample":
        pose(-24);
        label.textContent = "Replay";
        panel.innerHTML =
          '<p>GPT-Live saw a −24° pose with the readouts hidden. Can you catch the physics mistake? Recorded AI voice · free playback.</p><audio id="recording" controls src="example.mp3"></audio><details><summary>Transcript</summary><p>“The orange ball is left of the pivot. The cart should accelerate left first, balancing the ball’s initial rightward swing and conserving horizontal momentum.”</p></details><p>Which part holds up?</p><div class="tools">' +
          btn("direction", "Direction only") +
          btn("reason", "Explanation only") +
          btn("both", "Both") +
          '</div><p id="verdict" role="status"></p>' +
          btn("leaveSample", "Return to live setup", "link");
        $("recording")
          .play()
          .catch(() => {});
        break;
      case "direction":
      case "reason":
      case "both":
        $("verdict").textContent =
          (op === "direction" ? "Correct. " : "Only the direction is right. ") +
          "The bob starts at rest. A strong leftward acceleration moves the pivot under it. The drive applies an external horizontal force, so the cart and bob do not conserve horizontal momentum. Advance one frame and check the cart position and angular velocity.";
        break;
      case "leaveSample":
        $("recording")?.pause();
        idle();
        break;
    }
  }
  window.addEventListener("pagehide", () => {
    v?.releaseLab();
    end("The lab page closed.");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      $("recording")?.pause();
      if (extending && v && !v.local && !v.closed) {
        // A Worker approval may open in a new tab on mobile.
        v.mute(true);
        if (v.videoTrack) v.videoTrack.enabled = false;
        return;
      }
      if (v && !v.preparing && !v.closed) {
        trace("tab.hidden", "out");
        end(
          v.ready
            ? "Call ended when the lab tab was hidden."
            : "The lab tab was hidden during connection. Keep it visible until you hear GPT-Live. Setup may have been billed.",
        );
      }
    } else if (v?.ready && !v.closed) {
      clearTimeout(returnTimer);
      if (v.videoTrack) v.videoTrack.enabled = true;
      v.mute(muted);
    }
  });
  idle();
  function analyze() {
    if (!v?.ready || !initial) return;
    clearTimeout(wait);
    const current = v;
    wait = setTimeout(() => {
      if (current === v && sheet()) ask(compare);
    }, 2000);
  }
  return {
    action,
    challenge,
    analyze,
    sync,
    sending: () => v?.ready && !v.closed,
  };
}
