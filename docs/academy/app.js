import { roles } from "./roles.mjs";
import {
  lengths,
  approaches,
  depths,
  checkBrief,
  academySession,
  opening,
} from "./session.mjs";
import {
  GatewayLive,
  remembered,
  remember,
  gatewayOrigin,
} from "../shared/gateway.js";
import { artwork, icon, symbols } from "./visual.mjs";

const $ = (id) => document.getElementById(id);
const html = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const button = (act, label, style = "secondary") =>
  '<button class="' +
  style +
  '" data-action="' +
  act +
  '">' +
  label +
  "</button>";
const runner = document.documentElement.dataset.runner;
const setupURL =
  "https://github.com/az9713/gpt-live-1.2-demo/tree/main/gateway";
const price = (s) => "$" + (s / 1200).toFixed(3).replace(/0$/, "");
const clock = (s) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

const values = ($el, items) => {
  $el.innerHTML = items
    .map((v, i) => '<option value="' + i + '">' + v + "</option>")
    .join("");
};
const storageKey = "academy-v1/";
function load(k) {
  try {
    const rows = JSON.parse(localStorage.getItem(storageKey + k));
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}
function save(k, list) {
  try {
    localStorage.setItem(storageKey + k, JSON.stringify(list));
    return true;
  } catch {
    toast("Storage unavailable. Export a copy instead.");
    return false;
  }
}
let presets = load("presets").filter(
  (p) =>
    p &&
    typeof p.name === "string" &&
    checkBrief(p.brief) &&
    approaches[p.coach] &&
    lengths[p.level],
);
let journal = load("journal").filter(
  (j) => j && typeof j.text === "string" && typeof j.name === "string",
);
let active = 0,
  original = "",
  voice = null,
  timer,
  notice,
  muted = false,
  log = [],
  turns = [],
  started = 0,
  view = "config",
  feedback = "",
  liveSpec;
const samples = fetch("sample.json")
  .then((r) => r.json())
  .catch(() => null);
const pulse = artwork($("art")) || (() => {});
function toast(msg) {
  $("notice").textContent = msg;
  clearTimeout(notice);
  notice = setTimeout(() => ($("notice").textContent = ""), 3900);
}
function modal(title, body) {
  $("title").textContent = title;
  $("body").innerHTML = body;
  if (!$("dialog").open) $("dialog").showModal();
  $("dialog").scrollTop = 0;
}
function dismiss() {
  $("dialog").close();
}
function hideLibrary() {
  $("library").classList.remove("visible");
}
function library() {
  const term = $("search").value.trim().toLowerCase();
  const matches = roles
    .map((r, i) => [r[0], i, symbols[i], r.join(" ")])
    .filter((r) => r[3].toLowerCase().includes(term));
  const item = ([name, id, key]) =>
    '<button data-action="pick" data-id="' +
    id +
    '" aria-current="' +
    (active === id) +
    '">' +
    icon(key) +
    "<span>" +
    html(name) +
    "</span></button>";
  const mine = presets
    .map((v, i) => [v.name, roles.length + i, "bookmark"])
    .filter((r) => r[0].toLowerCase().includes(term));
  $("roles").innerHTML =
    (mine.length
      ? "<small>Saved presets</small>" +
        mine
          .map(
            (r) =>
              '<div class="saved">' +
              item(r) +
              '<button aria-label="Remove preset" data-action="remove" data-id="' +
              (r[1] - roles.length) +
              '">' +
              icon("x") +
              "</button></div>",
          )
          .join("") +
        "<small>Library</small>"
      : "") + matches.map(item).join("") ||
    "<small>No matches. Try a subject or create your own.</small>";
  $("count").textContent = matches.length + mine.length;
}
function select(id) {
  if (voice) return;
  if (view !== "config") back();
  active = id;
  const p = presets[id - roles.length];
  const [name, group, desc, prompt] =
    roles[id] ||
    (p
      ? [p.name, "Saved", "Your own practice brief.", p.brief.prompt]
      : [
          "Create your own",
          "Custom",
          "Describe the partner you want to talk to.",
          "",
        ]);
  $("name").textContent = name;
  $("tag").textContent = group;
  $("desc").textContent = desc;
  original = $("prompt").value = prompt;
  $("depth").value = p ? depths.indexOf(p.brief.depth) : id === 0 ? 2 : 1;
  $("approach").value = p ? p.coach : 1;
  $("timing").value = p ? p.brief.eagerness : "medium";
  $("duration").value = p ? p.level : 1;
  $("customTools").hidden = id !== -1;
  library();
  hideLibrary();
  preview();
  if (id === -1) $("prompt").focus();
}
function spec() {
  return {
    project: "academy",
    level: +$("duration").value,
    coach: +$("approach").value,
    seconds: lengths[+$("duration").value],
    brief: {
      prompt: $("prompt").value.trim(),
      depth: depths[+$("depth").value],
      eagerness: $("timing").value,
    },
  };
}
function preview() {
  const s = spec();
  $("estimate").textContent =
    price(s.seconds) + " for " + s.seconds / 60 + " min";
  $("request").textContent = JSON.stringify(
    {
      session: academySession(s),
      transport: {
        type: "webrtc",
        sdp: "[created with microphone permission]",
      },
    },
    null,
    2,
  );
  $("indicator").textContent = "Request preview";
  $("hint").textContent =
    "A live session will show real event names, direction and elapsed time. No audio or credentials appear here.";
  $("events").innerHTML = "";
}
function back() {
  if (voice) return;
  turns = [];
  log = [];
  $("demo")?.pause();
  clearInterval(timer);
  view = "config";
  $("studio").hidden = true;
  $("studio").innerHTML = "";
  $("config").hidden = false;
  $("sample").hidden = false;
  $("browse").disabled = false;
  $("library").inert = false;
  $("inspector").open = false;
  preview();
}
function stage(type, content) {
  view = type;
  $("config").hidden = true;
  $("studio").hidden = false;
  $("sample").hidden = true;
  $("studio").innerHTML = content;
  $("browse").disabled = !!voice;
  $("library").inert = !!voice;
}
async function sample() {
  if (voice) return;
  const data = await samples;
  if (voice || view !== "config") return;
  if (!data) return toast("Sample unavailable. Check your connection.");

  stage(
    "sample",
    '<div class="row"><h2>Oral exam · recorded exchange</h2>' +
      button("back", "Back to studio", "") +
      '</div><p class="sub">Both voices are generated by GPT-Live 1.2. No microphone or API calls during playback.</p><audio id="demo" controls preload="auto" src="sample.mp3"></audio><div id="conversation"></div><p class="sub">Listen for the word “ways”. The examiner picks it up and asks for a definition.</p><div class="controls">' +
      button("back", "Try it yourself", "primary") +
      button("showTrace", "View recording notes") +
      "</div>",
  );
  $("indicator").textContent = "Recorded example";
  $("request").textContent =
    "Recorded over WebSocket with 24 kHz PCM audio.\nLive practice in this app uses WebRTC.";
  $("hint").textContent =
    "Recording notes · No live telemetry. A generated student answer was streamed back into the examiner session. Pauses were trimmed for this clip.";
  $("events").replaceChildren();
  const audio = $("demo");
  $("conversation").innerHTML = data.lines
    .map(
      (l) =>
        "<article><small>" +
        html(l.speaker) +
        " · " +
        clock(l.start) +
        "</small>" +
        html(l.text) +
        "</article>",
    )
    .join("");
  audio.ontimeupdate = () => {
    if ($("demo") !== audio) return;
    const idx = data.lines.findLastIndex((v) => v.start <= audio.currentTime);
    Array.from($("conversation").children).forEach((e, i) =>
      e.classList.toggle("ai", i === idx),
    );
    pulse();
  };
  audio.play().catch(() => {});
}
function settings(start) {
  if (runner === "offline")
    return modal(
      "Local setup",
      "<p>Add OPENAI_API_KEY to the local runner’s .env file and restart it. Keep credentials out of the browser.</p>" +
        button("dismiss", "Close"),
    );
  const s = spec();
  if (start && !checkBrief(s.brief)) {
    toast("Write a practice brief first.");
    $("prompt").focus();
    return;
  }
  if (start && /\bsk-[\w-]{18,}/i.test(s.brief.prompt))
    return toast("Remove the credential from your prompt.");
  const url = remembered();
  const info =
    runner === "local"
      ? "<p>Use the local approval window on this computer. Your project pays for the call.</p>"
      : '<p>Use a personal Worker that supports the Academy. If you already use Avadhāna, update your Worker first. <a href="' +
        setupURL +
        '" target="_blank" rel="noopener">Setup and upgrade guide ↗</a></p><label>Address of your own Worker<input type="text" id="address" placeholder="https://name.account.workers.dev" autocomplete="off" spellcheck="false" value="' +
        html(url) +
        '"></label><label><input type="checkbox" id="saveURL" ' +
        (url ? "checked" : "") +
        '>Remember this address on this device</label><p class="sub">Only trust a Worker you control. It directs your microphone connection. Never paste an API key.</p>';
  modal(
    start ? "Connect to GPT-Live 1.2" : "Connection settings",
    info +
      (start
        ? "<p><b>" +
          s.seconds / 60 +
          " min · " +
          price(s.seconds) +
          " estimated</b></p><p>Your microphone starts muted. Billing begins on approval, including 15 seconds of setup credited toward your call. OpenAI receives your brief and audio. The voice is AI-generated.</p>"
        : "") +
      '<p id="error" role="alert"></p>' +
      button(
        start ? "prepare" : "storeURL",
        start
          ? "Prepare microphone"
          : runner === "local"
            ? "Done"
            : "Save settings",
        "primary",
      ),
  );
}
function privacy() {
  modal(
    "Privacy & billing",
    '<p>The recorded sample costs nothing to replay. Live practice uses GPT-Live 1.2 audio at $0.05 per active minute. The first 15 seconds can be charged even if a connection fails. Pauses and mute time count. Costs here are estimates.</p><p>OpenAI receives the session brief, audio and follow-up instructions. The gateway also handles the brief and connection setup. At cutoff it may receive recent audio from the control connection. The app records no audio. Only explicitly saved presets, journal entries and your optional Worker address persist in browser storage.</p><p>Pages on this browser origin can access local storage. Avoid sensitive information. A daily allowance limits new calls but cannot guarantee a billing cap. <a href="https://platform.openai.com/usage" target="_blank" rel="noopener">Check usage</a></p>',
  );
}
function trace(type, direction, seconds) {
  const t = clock(Math.max(0, (performance.now() - started) / 1000));
  const previous = log.at(-1);
  const name = String(type).slice(0, 78);
  if (previous && previous.name === name && previous.dir === direction) {
    previous.count++;
    previous.t = t;
    previous.seconds = seconds;
  } else log.push({ t, dir: direction, name, count: 1, seconds });
  if (log.length > 100) log.shift();
  $("indicator").textContent = "Event stream";
  if ($("inspector").open) paintEvents();
}
function paintEvents() {
  const list = $("events");
  list.innerHTML = log
    .map(
      (e) =>
        "<li><time>" +
        e.t +
        "</time> " +
        (e.dir === "in" ? "←" : "→") +
        " " +
        html(e.name) +
        (e.count > 1 ? " × " + e.count : "") +
        (Number.isFinite(e.seconds) ? " · " + e.seconds + " s" : "") +
        "</li>",
    )
    .join("");
  list.scrollTop = list.scrollHeight;
}
function talk(who, words) {
  const last = turns.at(-1);
  if (last?.who === who) last.words += words;
  else turns.push({ who, words });
  const box = $("conversation");
  if (!box) return;
  const bottom = box.scrollHeight - box.scrollTop - box.clientHeight < 50;
  if (last?.who !== who)
    box.insertAdjacentHTML(
      "beforeend",
      '<article class="' +
        (who === "Coach" ? "ai" : "") +
        '"><small>' +
        who +
        "</small><span></span></article>",
    );
  box.lastElementChild.querySelector("span").textContent = turns.at(-1).words;
  if (bottom) box.scrollTop = box.scrollHeight;
  pulse();
}
function start(origin) {
  dismiss();
  turns = [];
  log = [];
  muted = false;
  feedback = "";
  liveSpec = spec();
  started = performance.now();
  $("hint").textContent =
    "Live data channel · ← received, → sent. Repeated events are grouped. Times start at microphone preparation.";
  $("events").replaceChildren();
  const v = (voice = new GatewayLive((e) => handle(v, e), {
    ...liveSpec,
    origin,
    local: runner === "local",
    trace,
  }));
  stage(
    "prepare",
    '<h2>Prepare your session</h2><p id="state">Allow microphone access. The track stays muted until the connection starts.</p><div class="controls"><button class="primary" data-action="approve" id="approve" hidden>Open approval window ↗</button>' +
      button("cancel", "Cancel") +
      "</div>",
  );
  v.start(liveSpec.level, liveSpec.coach);
}
function handle(v, e) {
  if (v !== voice) return;
  if (e.kind === "prepared") {
    $("state").textContent =
      "Mic muted. Approve only on your own gateway at " + v.origin + ".";
    $("approve").hidden = false;
  } else if (e.kind === "approving" || e.kind === "approved") {
    $("approve").hidden = true;
    $("state").textContent =
      e.kind === "approved"
        ? "Connecting to OpenAI…"
        : "Review the paid session in the new window.";
  } else if (e.kind === "ready") {
    stage(
      "live",
      '<div class="row"><h2>Live · GPT-Live 1.2</h2><span class="mono" id="meter"></span></div><p class="sub">Speak naturally. Try interrupting mid-sentence to redirect the conversation.</p><div id="conversation"></div><p id="state" role="status">Listening for the opening question…</p><form id="steer"><input maxlength="600" aria-label="New instruction" placeholder="Steer the conversation…"><button class="primary">Send</button></form><div class="controls">' +
        button("harder", "Go deeper") +
        button("hint", "Give a hint") +
        button("review", "Ask for review") +
        button("mute", "Mute") +
        button("stop", "End session", "stop") +
        '</div><p class="sub">Muting keeps the meter running. Leaving this tab ends voice.</p>',
    );
    $("steer").onsubmit = (event) => {
      event.preventDefault();
      const input = $("steer").querySelector("input");
      if (/\bsk-[\w-]{18,}/i.test(input.value)) {
        input.value = "";
        toast("Never enter API keys here.");
        return;
      }
      if (input.value.trim()) {
        instruct(input.value.trim());
        input.value = "";
      }
    };
    if (v.blocked) handle(v, { kind: "playback" });
    const tick = () => {
      const s = Math.max(0, (performance.now() - v.started) / 1000);
      $("meter").textContent =
        clock(Math.max(0, Math.ceil(liveSpec.seconds - s))) +
        " left · " +
        price(Math.max(15, s));
    };
    tick();
    timer = setInterval(tick, 500);
    v.instruct(opening);
  } else if (e.kind === "heard" || e.kind === "caption") {
    $("state").textContent = "";
    talk(e.kind === "heard" ? "You" : "Coach", e.text);
  } else if (e.kind === "playback") {
    v.blocked = true;
    if (view === "live" && !$("hear"))
      $("studio").insertAdjacentHTML(
        "afterbegin",
        '<button class="primary" id="hear" data-action="hear">Enable audio</button>',
      );
  } else if (e.kind === "problem") {
    feedback = e.message;
    if (v.started === undefined) {
      voice = null;
      back();
      modal(
        "Voice unavailable",
        "<p>" + html(feedback) + "</p>" + button("dismiss", "Return to studio"),
      );
      return;
    }
    stop();
  } else if (e.kind === "end") {
    clearInterval(timer);
    voice = null;
    const result =
      e.state === "confirmed"
        ? e.seconds + " s · " + price(e.seconds) + " estimated"
        : "Usage unconfirmed. Check your OpenAI dashboard.";
    stage(
      "done",
      '<h2>Session ended</h2><p id="state">' +
        html(feedback) +
        " " +
        html(result) +
        '</p><div class="controls">' +
        button("back", "Back to studio", "primary") +
        button("saveJournal", "Save to journal") +
        button("download", "Export transcript") +
        '</div><p class="sub">The transcript may contain errors. Returning to the studio clears unsaved text.</p><div id="conversation"></div>',
    );
    $("conversation").innerHTML = turns
      .map(
        (t) =>
          "<article><small>" +
          t.who +
          "</small>" +
          html(t.words) +
          "</article>",
      )
      .join("");
  }
}
function instruct(content) {
  if (voice?.instruct(content)) talk("Instruction", content + "\n");
}
function stop() {
  const v = voice;
  if (!v) return;
  clearInterval(timer);
  if (v.started === undefined) {
    voice = null;
    v.close();
    back();
    return;
  }
  $("state").textContent = "Mic off. Waiting for final usage…";
  $("studio")
    .querySelectorAll("button,input")
    .forEach((el) => (el.disabled = true));
  v.close();
}

function textRecord() {
  return (
    liveSpec.brief.prompt +
    "\n\n" +
    turns.map((t) => t.who + " — " + t.words).join("\n\n")
  );
}
function showJournal() {
  modal(
    "Session journal",
    "<p>Only sessions you choose to save appear here. Stored on this device, without audio.</p>" +
      (journal.length
        ? journal
            .map(
              (j, i) =>
                '<div class="record"><b>' +
                html(j.name) +
                "</b><details><summary>Read transcript</summary><p>" +
                html(j.text) +
                '</p></details><button data-action="erase" data-id="' +
                i +
                '">Delete entry</button></div>',
            )
            .join("")
        : "<p>No saved sessions yet.</p>"),
  );
}
function download(name, text) {
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action,
    id = Number(btn.dataset.id);
  if (
    voice &&
    ![
      "approve",
      "cancel",
      "harder",
      "hint",
      "review",
      "stop",
      "mute",
      "hear",
      "showTrace",
      "copy",
      "dismiss",
    ].includes(action)
  )
    return toast("End this session first.");
  switch (action) {
    case "pick":
      select(id);
      break;
    case "browse":
      $("library").classList.add("visible");
      $("search").focus();
      break;
    case "hideLibrary":
      hideLibrary();
      break;
    case "custom":
      select(-1);
      break;
    case "interview":
      $("prompt").value =
        "Design a practice session with me. Ask about my goal, background and preferred challenge, one question at a time. Propose a specific exercise and confirm it with me. Then become my practice partner and start. At review, describe a brief I can use next time.";
      preview();
      break;
    case "back":
      back();
      break;
    case "sample":
      sample();
      break;
    case "showTrace":
      $("inspector").open = true;
      $("inspector").scrollIntoView({ block: "center" });
      break;
    case "copy":
      try {
        await navigator.clipboard.writeText($("request").textContent);
        toast("Copied");
      } catch {
        toast("Select the text to copy it.");
      }
      break;
    case "reset":
      $("prompt").value = original;
      preview();
      break;
    case "save":
      if (
        !checkBrief(spec().brief) ||
        /\bsk-[\w-]{18,}/i.test($("prompt").value)
      )
        return toast("Enter a brief without credentials first.");
      modal(
        "Save a preset",
        '<label>Preset name<input maxlength="45" id="label" value="' +
          html(active < 0 ? "" : $("name").textContent) +
          '"></label><p>Save this brief and its settings in this browser. Export a text copy to share the prompt.</p><div class="controls">' +
          button("saveNow", "Save on device", "primary") +
          button("export", "Export prompt") +
          "</div>",
      );
      break;
    case "saveNow": {
      const name = $("label").value.trim();
      if (!name) return $("label").focus();
      const next = [{ name, ...spec() }, ...presets];
      if (save("presets", next)) {
        presets = next;
        dismiss();
        $("search").value = "";
        select(roles.length);
        $("roles").scrollTop = 0;
      }
      break;
    }
    case "remove":
      if (confirm("Remove this saved preset?")) {
        const next = presets.filter((_, i) => i !== id);
        if (save("presets", next)) {
          presets = next;
          select(0);
        }
      }
      break;
    case "export":
      download("academy-prompt.txt", spec().brief.prompt);
      break;
    case "saveJournal": {
      const next = [
        {
          name: $("name").textContent + " · " + new Date().toLocaleString(),
          text: textRecord(),
        },
        ...journal,
      ];
      if (save("journal", next)) {
        journal = next;
        btn.disabled = true;
        btn.textContent = "Saved";
      }
      break;
    }
    case "journal":
      showJournal();
      break;
    case "erase":
      if (confirm("Delete this local entry?")) {
        const next = journal.filter((_, i) => i !== id);
        if (save("journal", next)) {
          journal = next;
          showJournal();
        }
      }
      break;
    case "download":
      download("academy-session.txt", textRecord());
      break;
    case "dismiss":
      dismiss();
      break;
    case "privacy":
      privacy();
      break;
    case "setup":
      settings(false);
      break;
    case "start":
      settings(true);
      break;
    case "prepare":
    case "storeURL": {
      const field = $("address"),
        origin = field ? gatewayOrigin(field.value) : "";
      if (field && !origin && (field.value || action === "prepare")) {
        field.value = "";
        $("error").textContent =
          "Enter your own HTTPS workers.dev address without a path or credentials.";
        return;
      }
      if (field) remember($("saveURL").checked ? origin : "");
      if (action === "prepare") start(origin);
      else dismiss();
      break;
    }
    case "approve":
      voice?.open();
      break;
    case "cancel":
    case "stop":
      stop();
      break;
    case "mute":
      muted = !muted;
      voice?.mute(muted);
      btn.textContent = muted ? "Unmute" : "Mute";
      break;
    case "harder":
      instruct(
        "Raise the difficulty now. Challenge the weakest assumption in my last answer.",
      );
      break;
    case "hint":
      instruct("Offer one small hint now without giving the solution.");
      break;
    case "review":
      instruct(
        "Pause the exercise now. Give a brief review based on what I actually said, one gap and one next exercise.",
      );
      break;
    case "hear":
      $("hear").remove();
      voice?.play();
      break;
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") hideLibrary();
});
window.addEventListener("pagehide", () => {
  voice?.close();
  $("demo")?.pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    $("demo")?.pause();
    if (voice && !voice.preparing) stop();
  } else if (voice?.ready && !voice.closed) voice.mute(muted);
});
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)));
$("inspector").ontoggle = () => {
  if ($("inspector").open) paintEvents();
};
$("search").oninput = library;
values($("depth"), depths);
values(
  $("duration"),
  lengths.map((s) => s / 60 + " min"),
);
values(
  $("approach"),
  approaches.map((s) => s.split(".")[0]),
);
$("config").addEventListener("input", preview);
samples.then((d) => {
  if (d) $("length").textContent = clock(d.seconds);
});
select(0);
