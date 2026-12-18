import { levels, coaches, makeGame, review } from "./cards.js";
import { Live } from "./voice.js";
import { canRead, canDictate, stopSpeech, readCue, dictate } from "./speech.js";
const hosted = document.documentElement.dataset.mode !== "live";
const gateway = hosted ? await import("../shared/gateway.js") : null;
const projectURL =
  "https://github.com/az9713/gpt-live-1.2-demo/tree/main/projects/avadhana";
const setupLink =
  '<a href="' +
  projectURL +
  '#run-the-gpt-live-coach" target="_blank" rel="noopener">Run the GPT-Live coach locally</a>';
let narrated = false;
const $ = (s) => document.getElementById(s),
  main = $("main"),
  panel = $("panel");
const escapeText = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const act = (label, action, style = "") =>
  '<button data-act="' +
  action +
  '" class="' +
  style +
  '">' +
  label +
  "</button>";
const link = (text, action) => act(text, action, "plain link");
const micIcon =
  '<svg width="17" height="22" viewBox="0 0 18 24" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><rect x="5.5" y="1" width="7" height="13" rx="3.5"/><path d="M2 10v1a7 7 0 0 0 14 0v-1M9 18v4M5 22h8"/></svg>';
const cost = (sec) => "$" + (sec / 1200).toFixed(3),
  pad = (v) => String(v).padStart(2, "0");
const randomSeed = () =>
  (crypto.getRandomValues(new Uint32Array(1))[0] % 10000000) + 1;
const seconds = [60, 120, 180, 240, 360];
let profile = { coach: 0, remember: false, stamps: [], plays: 0 },
  meter = null,
  view = "home",
  level = 0,
  seed = 0,
  deck = [],
  answers = [],
  i = 0;
let coach = 0,
  voice = null,
  muted = false,
  caption = "",
  connecting = false,
  problem = "",
  endText = "",
  lastToast;
let timed = true,
  expert = false,
  autoNext = true,
  secondsLeft = 60,
  paused = false,
  then = 0,
  waiting = false,
  bellTimers = [],
  audio,
  reviewTimeout,
  spokenTimer,
  spokeNext = false;
try {
  const saved = JSON.parse(
    localStorage.getItem("gpt-live-1.2-demo/avadhana/v1"),
  );
  if (
    saved?.remember &&
    Array.isArray(saved.stamps) &&
    Number.isInteger(saved.coach) &&
    coaches[saved.coach]
  ) {
    profile = {
      coach: saved.coach,
      remember: true,
      stamps: saved.stamps.filter((j) => Number.isInteger(j) && levels[j]),
      plays: Number.isSafeInteger(saved.plays) ? saved.plays : 0,
    };
    coach = saved.coach;
  }
} catch {}
function save() {
  profile.coach = coach;
  try {
    if (profile.remember)
      localStorage.setItem(
        "gpt-live-1.2-demo/avadhana/v1",
        JSON.stringify(profile),
      );
    else localStorage.removeItem("gpt-live-1.2-demo/avadhana/v1");
  } catch {
    profile.remember = false;
  }
}
async function status() {
  if (hosted) return;
  try {
    const r = await fetch("/status");
    meter = await r.json();
  } catch {
    meter = null;
  }
}
function toast(t) {
  clearTimeout(lastToast);
  $("toast").textContent = t;
  lastToast = setTimeout(() => ($("toast").textContent = ""), 4300);
}
function modal(title, html) {
  $("content").innerHTML = '<h2 id="modalTitle">' + title + "</h2>" + html;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
function page(html) {
  panel.close();
  main.innerHTML = html;
  main.focus({ preventScroll: true });
  scrollTo(0, 0);
}
function home() {
  stopSpeech();
  narrated = false;
  endLive();
  clearBells();
  view = "home";
  problem = "";
  if (location.hash) history.replaceState(null, "", location.pathname);
  page(`<div class="hero"><div><div class="eyebrow">Avadhāna &nbsp; / &nbsp; India</div>
 <h1>Can I<br><em>distract you?</em></h1>
 <p>Remember three words. I'll try to make you forget them in 60 seconds.</p>
 ${profile.plays ? '<div class="micro return">Welcome back. You’ve played ' + profile.plays + " " + (profile.plays === 1 ? "round" : "rounds") + ". " + link("Try a new set", "newSet") + "</div>" : ""}
 <div class="actions">${act("Play for free &nbsp; →", "start", "primary")}${act(micIcon + (hosted ? "Play with voice" : "Play with GPT-Live"), "live", "voice")}</div>
 <div class="micro">${hosted ? "Free text and browser voice" : 'No mic for free play<span class="split">·</span>Voice $0.05/min'}<span class="split">·</span>${link("See an example", "demo")}</div>
 ${hosted ? act("<span>GPT-Live 1.2 coach</span><small>Your gateway · $0.05/min ↗</small>", "gatewayHome", "gatewayLink") : ""}
 </div><img src="./elephant.svg" alt="An elephant in a crimson cap riding a bicycle past a golden moon"></div>
 <section class="shelf"><div class="row"><h2>Choose your challenge</h2><div class="actions">${act("Enter code", "join", "plain")}${act("Help me choose →", "goals", "plain")}</div></div>
 <div class="levels">${levels.map(([name, desc, duration], j) => `<button class="tile" data-act="choose:${j}"><span class="row"><span class="index">0${j + 1}</span><small>${duration}</small></span><span class="serif">${name}</span><small>${desc}</small><span class="row"><span>${profile.stamps.includes(j) ? "Revisit" : "Try it"}</span> →</span></button>`).join("")}</div>
 </section><div class="band"><div><div class="tag">Behind the game</div><h3>How many thoughts can you hold?</h3>
 <p>In a literary tradition from India, a poet answers several questioners while keeping unfinished verses in mind. Start with two threads or go straight to eight.</p></div>${act("Discover its origins", "origins")}</div>`);
}
function choose(j, s = randomSeed(), shared = false) {
  level = j;
  seed = s;
  const [name, desc, time] = levels[j];
  modal(
    name,
    `<p>${desc}</p><p class="micro">${shared ? "Shared challenge · Same prompts and bell pattern. " : ""}About ${time} · No prerequisites</p>
 ${j === 4 ? "<p>Poet, mathematician, historian, musician, philosopher, distractor, linguist and observer. They take turns. No need to remember their names.</p>" : ""}
 <label><input type="checkbox" id="timed" ${timed ? "checked" : ""}> Show a gentle countdown in free play</label>
 <label><input type="checkbox" id="expert" ${expert ? "checked" : ""}> Show a detailed tally after the round</label>
 <div class="actions">${act("Play for free →", "free", "primary")}${act(micIcon + (hosted ? "Browser voice" : "Voice · $0.05/min"), "voice", "voice")}</div>
 ${hosted ? act("GPT-Live 1.2 coach · $0.05/min", "gateway", "gatewayLink") : ""}
 <p class="micro under">No score by default. Skip any question or repeat for free. ${link("Meet the coaches", "coachThenChoose")}</p>`,
  );
}
const gatewayGuide =
  "https://github.com/az9713/gpt-live-1.2-demo/tree/main/gateway";
function gatewayPanel() {
  if (!hosted) return;
  keepOptions();
  const origin = gateway.remembered(),
    limit = [90, 140, 220, 240, 420][level];
  modal(
    "GPT-Live 1.2 coach",
    `
  <p><strong>${levels[level][0]}</strong> · ${coaches[coach][0]} ${link("Change coach", "gatewayCoach")}</p>
  <p>Approve each round on your Cloudflare Worker. <a href="${gatewayGuide}" target="_blank" rel="noopener noreferrer">First time? Set up your gateway ↗</a></p>
  <label>Your Worker address<input id="worker" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://name.account.workers.dev" value="${escapeText(origin)}"></label>
  <p class="micro">Use only your own Worker. It directs your mic audio. Never paste an API key.</p>
  <label><input type="checkbox" id="saveWorker" ${origin ? "checked" : ""}> Remember this address on this device</label>
  <label>Voice allowance <select id="allowance"><option value="60">60 s · $0.050</option><option value="${limit}" selected>${limit} s · ${cost(limit)}</option></select></label>
  <label><input type="checkbox" id="advanceSpeech" ${autoNext ? "checked" : ""}> Allow “next card” by voice</label>
  <p class="micro">$0.05/min. Setup can cost 15 seconds. Your mic stays muted until you approve. ${link("Voice & privacy", "budget")}</p>
  <p id="validation" role="alert"></p>
  <div class="actions">${act("Prepare microphone →", "prepare", "primary")}${act("Play free", "free")}</div>`,
  );
}
function speechPanel() {
  modal(
    "Play with browser voice",
    `<p><strong>${levels[level][0]}</strong> · Free, no account or OpenAI key. The browser reads the cards. You can type, answer privately or skip.</p>
 <p>${canDictate ? "Tap <strong>Dictate answer</strong> on an answer card to use the microphone for one response. Your browser may send audio to its speech provider. Check the transcript before continuing." : "This browser lacks built-in speech recognition. Type or use the microphone on your keyboard."}</p>
 ${canRead ? "" : "<p>This browser has no read-aloud support. You can still play with the visible prompts.</p>"}
 <div class="actions">${canRead || canDictate ? act(canRead ? "Start read-aloud" : "Start with dictation", "narrate", "primary") + act("Text only", "free") : act("Play with text", "free", "primary")}</div>
 <p class="micro under">For a conversational coach, ${link("use your gateway", "gateway")} or ${setupLink} with your own account.</p>`,
  );
}
function keepOptions() {
  if ($("timed")) timed = $("timed").checked;
  if ($("expert")) expert = $("expert").checked;
}
async function liveOptions() {
  keepOptions();
  if (hosted) {
    speechPanel();
    return;
  }
  await status();
  const d = meter?.durations[level] || 0;
  const can = meter?.ready && meter.available >= d + 30;
  modal(
    "Play with a voice coach",
    `<p><strong>${levels[level][0]} · ${coaches[coach][0]}</strong> ${link("Change coach", "coachThenLive")}</p>
 <p>GPT-Live 1.2 reads each card and listens to your answer. Say “next card” or use the button. You can edit what it heard. Headphones help.</p>
 <p>Microphone audio and game cues go to OpenAI during play. No camera. No recordings or transcripts saved by this app.</p>
 <p class="under">${can ? "<strong>$0.05 per minute.</strong> Automatic cutoff after " + d + " seconds (about " + cost(d) + "). End early at any time. The meter includes pauses." : !meter ? "The local server is unavailable." : !meter.ready ? "Voice needs a server key. The free game is ready." : "The $5 local limit has too little room for this round."}</p>
 <label><input type="checkbox" id="advanceSpeech" ${autoNext ? "checked" : ""}> Allow “next card” by voice</label>
 <div class="actions">${can ? act(micIcon + "Enable mic & start", "connect", "primary") : ""}${act("Play free instead", "free")}</div>
 <p class="micro under">Only the button to enable your microphone starts a live session. ${meter ? "Local budget remaining " + cost(meter.available) + "." : ""}</p>`,
  );
}
function coachPanel(back) {
  modal(
    "Who’s playing with you?",
    `<p>${hosted ? "Choose an opening cue and a read-aloud pace. The GPT-Live coach uses this personality during a conversation." : "A voice style for your next GPT-Live round. In free play each coach offers a different opening cue."}</p>
 <div class="choices">${coaches.map(([name, desc], k) => `<button data-act="pick:${k}:${back}" aria-pressed="${k === coach}">${name}<small>${desc}</small></button>`).join("")}</div>
 <p class="micro">${hosted ? "Available voices depend on your device." : "A quiet room? Pick Silent observer for cues without banter."}</p>`,
  );
}
function budgetPanel() {
  if (hosted) {
    modal(
      "Voice & privacy",
      `<p>All five challenges work for free without an OpenAI connection. Browser speech can use your device or its speech service. Dictation only starts when you request an answer by microphone.</p>
  <p>The game keeps answers in memory during the round. It can save your optional passport, coach and gateway address on this device. Shared challenges include the level and seed. ${link("Review my passport", "passport")}</p>
  <p class="under">Live play costs $0.05/min on your project. OpenAI receives microphone audio, cues and review checks. Your Worker handles setup and may receive recent audio during cutoff. No recordings are saved by the app. <a href="${gatewayGuide}" target="_blank" rel="noopener">Gateway and data guide</a> · ${setupLink}. Never paste a key here.</p><p>${gateway.remembered() ? link("Forget gateway address", "forgetWorker") : ""}</p>`,
    );
    return;
  }
  modal(
    "Voice costs & privacy",
    `<p>Free rounds, examples and chimes run in this browser. Only a live round uses GPT-Live 1.2. The server limits voice use to <strong>$5 total</strong> across sessions.</p>
 <p>${meter ? "Confirmed voice time <strong>" + meter.seconds + " s</strong> · estimated " + cost(meter.seconds) + ".<br>Local allowance left <strong>" + cost(meter.available) + "</strong>." : "Meter unavailable. Start the local server."}</p>
 <p class="micro">Active or unconfirmed sessions hold a full round plus 30 seconds for setup and closing. The meter rounds each confirmed call up to a second for the limit. This is a local estimate, separate from account billing.</p>
 <p>The app saves only usage numbers and status. With your permission it also saves your coach choice and activity stamps in this browser. No audio or transcripts are saved here. OpenAI processes live audio under your API account’s data controls. Session storage is off.</p>
 <p>${link("Personal data & stamps", "passport")} · <a target="_blank" rel="noopener" href="https://developers.openai.com/api/docs/models/gpt-live-1.2">Model and pricing</a></p>`,
  );
}
function origins() {
  modal(
    "An audience of questioners",
    `<div class="stamp">India · Avadhāna</div><p>A poet begins a verse, pauses for an interruption and returns to complete it. In the Indian literary art of Avadhāna, a performer manages several demands from an audience. In Aṣṭāvadhāna there are eight questioners. Śatāvadhāna involves a hundred.</p>
 <p>Our English exercises borrow the idea of keeping a thread alive. The silly questions, bell patterns and eight roles here are modern adaptations. A traditional performance has its own language, literary conventions and teachers.</p>
 <h3>Try the literary side</h3><p>Compose a poem one line at a time, with a riddle between lines. Or try all eight questioners. No level is locked.</p>
 <div class="actions">${act("Try the poet", "choose:2", "primary")}${act("Meet all eight", "choose:4")}${act("Keep it casual", "choose:0")}</div>
 <p class="micro under"><a target="_blank" rel="noopener" href="https://journals.akademicka.pl/cis/article/view/72">Read the field study</a> · <a target="_blank" rel="noopener" href="https://webfiles.amrita.edu/2024/03/qsLDoQg3-samvit-issue-13-september-2018.pdf#page=24">Read a practitioner interview</a></p>`,
  );
}
function passport() {
  modal(
    "Your passport",
    `<p>${profile.plays ? "You’ve explored " + profile.stamps.length + " of five challenges in " + profile.plays + " rounds." : "Try any challenge to collect your first stamp. No grades or streaks."}</p>
 <div>${profile.stamps.map((j) => '<span class="stamp">' + levels[j][3] + "</span>").join("")}</div>
 <label><input id="remember" type="checkbox" ${profile.remember ? "checked" : ""}> Remember my stamps and coach on this browser</label>
 <p class="micro">Otherwise they disappear on refresh. No answer history. You can clear the stamps here.</p>
 <div class="actions">${act("Plan a practice", "depth", "primary")}${act("Forget my progress", "forget")}${act("Visit India", "origins", "plain")}</div>`,
  );
  $("remember").onchange = (e) => {
    profile.remember = e.target.checked;
    save();
  };
}
function demo(step = 0) {
  const steps = [
    [
      "Picture three words",
      "A boat, a hat and a mango. Imagine them together.",
      "Hide them",
    ],
    [
      "Now a distraction",
      "What would you say to a talking suitcase?",
      "I’d ask where it’s been.",
    ],
    ["One more detour", "Start at 17 and take away four.", "Thirteen."],
    [
      "Can you bring them back?",
      "Say the three objects to yourself. Take your time.",
      "Reveal the words",
    ],
    [
      "Boat, hat, mango",
      "One tiny scene ties the words together. Imagine a mango in a hat rowing a boat. Missed one? You can always try again.",
      "Let me play",
    ],
  ];
  const [title, text, next] = steps[step];
  modal(
    title,
    `<p>${text}</p><div class="actions">${act(next, step === 4 ? "start" : "demo:" + (step + 1), "primary")}</div><p class="micro under">Example ${step + 1} of 5 · Free · No typing or microphone needed</p>`,
  );
}
function routesPanel(depth) {
  const goals = [
    ["I just want to have fun", "Try the original three-word game.", 0],
    ["Tell a better story", "Resume a tale after an interruption.", 1],
    ["Be more creative", "Alternate poems and riddles.", 2],
    ["Keep my place under pressure", "Follow the bell and the story.", 3],
    ["Give me the full challenge", "Jump to all eight questioners.", 4],
  ];
  const path = [
    ["Taste · 1 minute", "One secret and a quick distraction.", 0],
    ["Play · 3 minutes", "A story, then another with a fresh number.", 1],
    ["Practise · 10 minutes", "Try three poems and compare your openings.", 2],
    [
      "Study · 20 minutes",
      "Read the origins, then rehearse story, rhythm and recall.",
      3,
    ],
    [
      "Master · 30–60 minutes",
      "Repeat the gathering with new prompts and pauses between takes.",
      4,
    ],
  ];
  modal(
    depth ? "How deep today?" : "What sounds fun?",
    `<p>${depth ? "Suggested practice plans. Start with one round and choose each repeat yourself." : "Everything here is open from the start."}</p><div class="choices">${(depth ? path : goals).map(([name, desc, j]) => '<button data-act="choose:' + j + '">' + name + "<small>" + desc + "</small></button>").join("")}</div>${act(depth ? "Discover its origins" : "Choose by time", depth ? "origins" : "depth", "plain link")}`,
  );
}

function clearBells() {
  bellTimers.forEach(clearTimeout);
  bellTimers = [];
  waiting = false;
  clearTimeout(spokenTimer);
}
function chime() {
  if (!audio || audio.state !== "running") return;
  for (const hz of [740, 1110]) {
    const o = audio.createOscillator(),
      g = audio.createGain(),
      t = audio.currentTime;
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.095, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.9);
  }
}
function bells(c) {
  if (!c.bells) return;
  waiting = true;
  $("next").disabled = true;
  let at = 0;
  c.bells.forEach((delay, j) => {
    at += delay;
    bellTimers.push(
      setTimeout(() => {
        chime();
        $("bell").className = "flash";
        $("bell").textContent = "Bell";
        bellTimers.push(
          setTimeout(() => {
            $("bell").className = "";
            $("bell").textContent = "Listen for the bell";
            if (j === c.bells.length - 1) {
              waiting = false;
              $("next").disabled = false;
              $("bell").textContent = "Sequence complete";
              if (spokeNext) advance();
            }
          }, 530),
        );
      }, at),
    );
  });
}
function begin(live, read = false, personal = null) {
  stopSpeech();
  narrated = read;
  if (hosted) live = !!personal;
  keepOptions();
  if ($("advanceSpeech")) autoNext = $("advanceSpeech").checked;
  endLive();
  clearBells();
  if (level >= 3) {
    try {
      audio ??= new AudioContext();
      audio.resume().catch(() => {});
    } catch {}
  }
  deck = makeGame(level, seed);
  answers = deck.map(() => "");
  i = 0;
  muted = false;
  caption = "";
  problem = "";
  endText = "";
  paused = false;
  secondsLeft = seconds[level];
  then = performance.now();
  if (!live) {
    view = "play";
    renderCard();
    return;
  }
  view = "connecting";
  connecting = true;
  page(
    `<div class="stage center"><img src="./elephant.svg" alt=""><h2>Getting your coach ready</h2><p id="connecting">Allow the microphone when your browser asks. Your first cue will appear here.</p><div class="actions">${act("Play free instead", "free")}${act("Cancel", "home", "plain")}</div></div>`,
  );
  const Driver = personal ? gateway.GatewayLive : Live;
  const v = (voice = new Driver((e) => eventFromVoice(v, e), personal));
  v.start(level, coach);
}
function endLive() {
  clearTimeout(reviewTimeout);
  clearTimeout(spokenTimer);
  const prev = voice;
  voice = null;
  connecting = false;
  if (prev && !prev.closed) {
    prev.close();
    endText = "Voice ended. Checking usage…";
  }
}
function eventFromVoice(v, e) {
  if (e.kind === "end") {
    if (meter) Object.assign(meter, e.budget);
  }
  if (v !== voice) {
    if (e.kind === "end" && !voice && $("ended"))
      $("ended").textContent = usageText(e);
    return;
  }
  if (e.kind === "prepared") {
    $("connecting").textContent =
      "Mic muted. Check the address and approve your round in the new window.";
    $("connecting").insertAdjacentHTML(
      "afterend",
      '<p class="micro">' +
        escapeText(v.origin) +
        "</p>" +
        act("Open my gateway ↗", "openGateway", "primary"),
    );
  } else if (e.kind === "approving" || e.kind === "approved") {
    document.querySelector('[data-act="openGateway"]')?.remove();
    $("connecting").textContent =
      e.kind === "approved"
        ? "Connecting to OpenAI…"
        : "Approve the round in your gateway window, then return here.";
  } else if (e.kind === "playback") {
    v.needsPlay = true;
    if ($("playAudio")) $("playAudio").hidden = false;
  } else if (e.kind === "ready") {
    if (document.hidden && hosted) v.mute(true);
    v.duration = e.duration;
    connecting = false;
    view = "play";
    then = performance.now();
    renderCard();
  } else if (e.kind === "heard" && view === "play" && !muted) {
    const a = $("answer");
    const combined = (a ? a.value : answers[i]) + e.text;
    const next = autoNext && /\bnext card[\s.,!?]*$/i.test(combined);
    const text = (
      next ? combined.replace(/\bnext card[\s.,!?]*$/i, "") : combined
    ).slice(0, 1800);
    if (a) {
      a.value = text;
      a.scrollTop = a.scrollHeight;
    }
    answers[i] = text;
    if (next) {
      spokeNext = true;
      clearTimeout(spokenTimer);
      spokenTimer = setTimeout(() => {
        if (!waiting && voice === v && view === "play") advance();
      }, 380);
    }
  } else if (e.kind === "caption") {
    caption += e.text;
    if ($("caption")) {
      $("caption").textContent = caption.slice(-340);
      $("caption").scrollTop = $("caption").scrollHeight;
    }
  } else if (e.kind === "problem" || e.kind === "lost") {
    problem = e.message;
    endLive();
    if (view === "connecting") {
      $("connecting").textContent = problem;
      main.querySelector("h2").textContent = "Voice unavailable";
    } else changedToFree(problem);
  } else if (e.kind === "end") {
    if (view === "connecting") {
      $("connecting").textContent =
        "Voice ended before the first cue. Try free play.";
    }
    voice = null;
    connecting = false;
    changedToFree(usageText(e));
  }
}
function usageText(e) {
  return e.state === "confirmed"
    ? e.reason + " · " + e.seconds + " s · " + cost(e.seconds) + " estimated."
    : e.state === "not_started"
      ? "No voice session started."
      : hosted
        ? "Final usage unconfirmed. Check your OpenAI dashboard."
        : "Final usage unconfirmed. The local meter kept a full-round hold.";
}
function changedToFree(msg) {
  endText = msg;
  if ($("liveTools")) $("liveTools").hidden = true;
  if ($("ended"))
    $("ended").textContent =
      msg + (view === "play" ? " Continue for free." : "");
  if ($("mode")) $("mode").textContent = "Free play";
  if ($("pause")) $("pause").hidden = !timed;
  if ($("promptHelp"))
    $("promptHelp").textContent = "Type an answer or say it to yourself.";
}
function voiceBar() {
  return `<div id="liveTools" ${voice ? "" : "hidden"}><div class="row"><span class="micro"><span class="dot"></span><span id="mic">Mic on</span></span><span class="digits" id="meter"></span>
 <div class="flex">${view === "play" ? act(muted ? "Unmute" : "Mute", "mute", "pill") + act("Repeat cue", "repeat", "pill") : ""}${act("End voice", "stop", "pill")}</div></div>
 <button id="playAudio" data-act="playAudio" ${voice?.needsPlay ? "" : "hidden"}>Tap to hear coach</button>
 <div class="captions" id="caption" aria-live="off"></div></div><p role="status" class="micro" id="ended">${escapeText(endText)}</p>`;
}
function speechTools(answer) {
  if (!narrated) return "";
  return `<div class="actions">${canRead ? act("Read again", "read", "pill") : ""}${canDictate && answer ? act("Dictate answer", "dictate", "pill") : ""}${act("Text only", "quiet", "plain")}</div><p class="micro" id="speechStatus" role="status"></p>`;
}
function renderCard() {
  stopSpeech();
  clearBells();
  spokeNext = false;
  caption = "";
  const c = deck[i],
    end = i === deck.length - 1;
  const cue = c.read || c.q;
  page(`<section class="stage"><div class="row">${act("← Leave round", "leave", "plain")}<span class="micro" id="mode">${voice ? "Live · " + coaches[coach][0] : narrated ? "Browser voice" : "Free play"}</span></div>
 ${voiceBar()}<div class="card"><div class="status"><span class="tag">${levels[level][0]} · ${i + 1} / ${deck.length}</span><span class="digits" id="clock"></span></div>
 <div class="progress">${deck.map((_, j) => '<i class="' + (j < i ? "past" : i === j ? "current" : "") + '"></i>').join("")}</div>
 <div class="eyebrow">${c.role}</div><h2 id="question">${escapeText(c.q)}</h2>
 ${c.show ? '<div class="secrets">' + c.show.map((s) => "<span>" + escapeText(s) + "</span>").join("") + "</div>" : ""}
 ${c.bells ? '<div id="bell" role="status">Listen for the bell</div>' : ""}
 ${i === 0 ? "<p>" + coaches[coach][2] + " " + (c.info || "") + "</p>" : ""}
 ${c.show || (c.role.startsWith("Observer") && !c.label) ? "" : `<label><span id="promptHelp">${voice ? "Speak or type. You can edit what I heard." : c.required || c.label ? "Type to check your answer, or skip to compare." : "Say it to yourself or type below."}</span><textarea rows="2" maxlength="1800" id="answer" aria-labelledby="question" autocomplete="off" spellcheck="false" placeholder="${voice ? "Listening…" : "Your answer (optional)"}">${escapeText(answers[i])}</textarea></label>`}
 ${speechTools(!c.show && (!c.role.startsWith("Observer") || c.label))}
 ${c.hint || c.sample ? "<details><summary>Give me a hint</summary><p>" + escapeText(c.hint || c.sample) + "</p></details>" : ""}
 <div class="actions"><button class="primary" id="next" data-act="next">${end ? "See how it went" : c.show ? "Hide & continue →" : "Continue →"}</button>
 <button class="plain" id="pause" data-act="pause" ${voice || !timed ? "hidden" : ""}>${paused ? "Resume timer" : "Pause timer"}</button>
 </div></div>
 <div class="micro under">${voice ? "GPT-Live 1.2 · " + (autoNext ? "Say “next card” to advance. " : "") + "Muting keeps the meter running. Ending voice switches to free play." : narrated ? "Browser speech · No GPT-Live charges. You can edit your answer or continue without dictating." : "No recording. " + (timed ? "The clock is a guide. Take as long as you like." : "Take your time.") + " Use Ctrl + Enter to continue."}</div></section>`);
  if ($("answer")) $("answer").oninput = (e) => (answers[i] = e.target.value);
  if (muted && $("mic")) $("mic").textContent = "Muted";
  tick();
  bells(c);
  voice?.send(cue);
  if (narrated && canRead) readCue(cue, coach);
}
function advance() {
  if (view !== "play" || waiting) return;
  if ($("answer")) answers[i] = $("answer").value;
  if (++i < deck.length) renderCard();
  else finish(true);
}
function tick() {
  const now = performance.now();
  if (view === "play" && !paused)
    secondsLeft = Math.max(0, secondsLeft - (now - then) / 1000);
  then = now;
  if ($("clock")) {
    const n = Math.ceil(secondsLeft);
    $("clock").textContent =
      timed || voice
        ? n
          ? Math.floor(n / 60) + ":" + pad(n % 60)
          : "Take your time"
        : "Untimed";
  }
  if (voice?.started && $("meter")) {
    const s = Math.ceil((now - voice.started) / 1000);
    $("meter").textContent =
      cost(hosted ? Math.max(15, s) : s) +
      " · " +
      Math.max(0, voice.duration - s) +
      "s left";
  }
}
setInterval(tick, 250);
function finish(first = false) {
  stopSpeech();
  clearBells();
  view = "review";
  const { checks, art, lines } = review(deck, answers),
    hit = checks.filter((x) => x.ok).length;
  if (first) {
    profile.plays++;
    if (!profile.stamps.includes(level)) profile.stamps.push(level);
    save();
  }
  const tips = [
    "Picture all three in one strange moving scene. Try a fresh set without the picture cue.",
    "Try linking the secret number to the door in your story.",
    "Read your lines as one poem. Which image survived the riddles?",
    "Group the bells by scene. Keep a running total at each switch.",
    "Which thread was hardest to pick up again? Give it a vivid image next time.",
  ];
  const mainCheck = level === 0 ? checks.at(-1) : checks[0];
  const intro =
    level === 0
      ? mainCheck.ok
        ? "All three words came back."
        : mainCheck.t
          ? "One more trip through the story?"
          : "Take a moment to compare."
      : [
          "",
          "Back to the story",
          "Your poem, revisited",
          "That was quite an orchestra.",
          "The gathering is complete.",
        ][level];
  const detail = checks
    .map(
      (
        x,
      ) => `<div class="answer ${x.ok ? "" : "retry"}"><div class="row"><strong>${x.label}</strong><b>${x.ok ? "Match" : x.t ? "Compare" : "Self-check"}</b></div>
 <p>${escapeText(x.truth)}</p><small>You · ${escapeText(x.t || "Answered privately or skipped")}</small>
 ${x.t && x.detail ? '<p class="micro">' + escapeText(x.detail) + "</p>" : ""}</div>`,
    )
    .join("");
  const artText = art.length
    ? "<details><summary>Your creative answers · no grades</summary>" +
      art
        .map(
          (x) =>
            "<p><strong>" + x.role + "</strong><br>" + escapeText(x.t) + "</p>",
        )
        .join("") +
      "</details>"
    : "";
  page(`<section class="stage"><div class="row">${act("← All challenges", "home", "plain")}<span class="stamp">India · ${levels[level][3]}</span></div>
 <div class="card"><div class="tag">Round complete · ${levels[level][0]}</div><h2>${intro}</h2><p>${tips[level]}</p>
 ${voiceBar()}<div class="under">${expert ? "<h3>" + hit + " of " + checks.length + " automatic checks matched</h3>" : ""}${detail}</div>
 ${artText}<p class="micro">Checks compare words and numbers. Transcription can miss a word. ${act("Correct answers", "edit", "plain link")}</p>
 <div class="actions">${act("Fresh round · free", "fresh", "primary")}${act(hosted ? "Play with voice" : "Try live", "againLive", "voice")}${hosted ? act("GPT-Live coach", "gateway", "pill") : ""}${act("Same round", "same", "pill")}${act("Share challenge", "share", "plain")}</div></div>
 <h3 class="under">Where to next?</h3>
 <p>In Avadhāna, a poet returns to an unfinished line after other questions. You’ve just tried a small part of that art. ${link("Discover its origins", "origins")}</p>
 <div class="routes"><button class="route" data-act="choose:${Math.min(4, level + 1)}"><span class="tag">Go deeper</span>${levels[Math.min(4, level + 1)][0]}</button><button class="route" data-act="side"><span class="tag">Go sideways</span>A Roman memory palace</button><button class="route" data-act="rhythm"><span class="tag">Unexpected</span>Speak a rhythm</button></div>
 <div class="actions">${act("Plan a longer practice", "depth", "plain link")}${act("View passport", "passport", "plain link")}</div></section>`);
  if (first && narrated && canRead) readCue(intro + " " + tips[level], coach);
  if (voice && first) {
    voice.mute(true);
    $("mic").textContent = "Mic off · closing after review";
    caption = "";
    voice.send(
      checks
        .map(
          (x) =>
            x.label + ": " + (x.ok ? "matched" : x.t ? "compare" : "ungraded"),
        )
        .join(". ") +
        ". " +
        tips[level],
      "review",
    );
    reviewTimeout = setTimeout(() => {
      endLive();
      changedToFree(endText);
    }, 10500);
  }
}
function edit() {
  endLive();
  changedToFree(endText);
  modal(
    "Review your answers",
    "<p>Correct a transcription or add a private answer. These edits stay in the browser.</p>" +
      deck
        .map((c, j) =>
          c.show || (!c.label && !answers[j])
            ? ""
            : "<label>" +
              c.role +
              " · " +
              escapeText(c.q) +
              '<textarea id="edit' +
              j +
              '" rows="2" maxlength="1800">' +
              escapeText(answers[j]) +
              "</textarea></label>",
        )
        .join("") +
      act("Recheck", "recheck", "primary"),
  );
}
function share() {
  const url =
    location.origin + location.pathname + "#play/" + level + "/" + seed;
  modal(
    "Pass the challenge on",
    `<p>${levels[level][0]} · Same prompts and bell pattern. No answers, recordings, credentials or results.</p>
 <label>Challenge code<input type="text" readonly id="code" value="${level + 1}-${seed}"></label>
 <p>Use the code in another running copy of this prototype. ${hosted ? "Anyone with the link can try this same round." : location.protocol === "https:" ? "This private link requires your Tailscale account and the running PC." : "The local link works only on this computer while the server runs."}</p>
 <label>Challenge link<input type="text" id="localLink" readonly value="${url}"></label><div class="actions">${act("Copy code", "copy:code", "primary")}${act("Copy link", "copy:localLink")}</div><p role="status" id="copied"></p>`,
  );
}

async function action(id) {
  const [op, k, b] = id.split(":");
  if (
    (view === "play" || view === "connecting") &&
    ["home", "coach", "origins", "passport", "budget", "leave"].includes(op)
  ) {
    if (view === "connecting") {
      home();
      return;
    }
    stopSpeech();
    modal(
      "Leave this round?",
      `<p>Your answers will clear. ${voice ? "Live time continues until you end the session." : ""}</p><div class="actions">${act("Keep playing", "stay", "primary")}${act(voice ? "End voice & leave" : "Leave round", "exit")}</div>`,
    );
    return;
  }
  if (view === "review" && voice && op !== "stop" && op !== "playAudio") {
    endLive();
    changedToFree(endText);
  }
  switch (op) {
    case "exit":
    case "home":
      home();
      break;
    case "start":
      level = 0;
      seed = 0;
      begin(false);
      break;
    case "newSet":
      choose(0);
      break;
    case "live":
      level = 0;
      seed = 0;
      liveOptions();
      break;
    case "demo":
      demo(Number(k || 0));
      break;
    case "goals":
      routesPanel(false);
      break;
    case "depth":
      routesPanel(true);
      break;
    case "origins":
      origins();
      break;
    case "choose":
      choose(Number(k));
      break;
    case "coach":
      coachPanel("home");
      break;
    case "coachThenLive":
      coachPanel("live");
      break;
    case "coachThenChoose":
      keepOptions();
      coachPanel("choose");
      break;
    case "pick":
      coach = Number(k);
      save();
      if (b === "live") liveOptions();
      else if (b === "gateway") gatewayPanel();
      else if (b === "choose") choose(level, seed);
      else {
        panel.close();
        toast("Coach selected · " + coaches[coach][0]);
      }
      break;
    case "budget":
      await status();
      budgetPanel();
      break;
    case "passport":
      passport();
      break;
    case "forget":
      profile = { coach: 0, remember: false, stamps: [], plays: 0 };
      coach = 0;
      save();
      passport();
      break;
    case "voice":
      liveOptions();
      break;
    case "gatewayHome":
      level = seed = 0;
      gatewayPanel();
      break;
    case "gateway":
      gatewayPanel();
      break;
    case "gatewayCoach":
      coachPanel("gateway");
      break;
    case "forgetWorker":
      gateway.remember("");
      budgetPanel();
      break;
    case "prepare": {
      const origin = gateway.gatewayOrigin($("worker").value);
      if (!origin) {
        $("worker").value = "";
        $("validation").textContent =
          "Enter only your https://name.account.workers.dev address, without a path or key.";
        break;
      }
      gateway.remember($("saveWorker").checked ? origin : "");
      begin(true, false, {
        origin,
        project: "avadhana",
        seconds: Number($("allowance").value),
      });
      break;
    }
    case "openGateway":
      voice?.open();
      break;
    case "playAudio":
      if (voice) {
        voice.needsPlay = false;
        $("playAudio").hidden = true;
        voice.play();
      }
      break;
    case "connect":
      if (!hosted) begin(true);
      break;
    case "narrate":
      begin(false, true);
      break;
    case "read":
      if (narrated) readCue(deck[i].read || deck[i].q, coach);
      break;
    case "dictate":
      if (narrated)
        dictate(document.querySelector('[data-act="dictate"]'), $("answer"));
      break;
    case "quiet":
      narrated = false;
      stopSpeech();
      $("speechStatus").previousElementSibling.remove();
      $("speechStatus").remove();
      $("mode").textContent = "Free play";
      document.querySelector(".stage > .micro.under").textContent =
        "Text only. Take your time.";
      break;
    case "same":
    case "free":
      begin(false);
      break;
    case "againLive":
      liveOptions();
      break;
    case "fresh":
      seed = randomSeed();
      begin(false);
      break;
    case "next":
      advance();
      break;
    case "pause":
      paused = !paused;
      $("pause").textContent = paused ? "Resume timer" : "Pause timer";
      break;
    case "stay":
      panel.close();
      break;
    case "stop":
      endLive();
      changedToFree(endText);
      break;
    case "mute":
      muted = !muted;
      voice?.mute(muted);
      $("mic").textContent = muted ? "Muted" : "Mic on";
      document.querySelector("[data-act=mute]").textContent = muted
        ? "Unmute"
        : "Mute";
      break;
    case "repeat":
      caption = "";
      voice?.send(deck[i].read || deck[i].q);
      break;
    case "edit":
      edit();
      break;
    case "recheck":
      deck.forEach((_, j) => {
        if ($("edit" + j)) answers[j] = $("edit" + j).value;
      });
      finish();
      break;
    case "share":
      share();
      break;
    case "copy":
      try {
        await navigator.clipboard.writeText($(k).value);
        $("copied").textContent = "Copied.";
      } catch {
        $(k).select();
        $("copied").textContent = "Selected. Press Ctrl+C.";
      }
      break;
    case "join":
      modal(
        "Play a shared challenge",
        '<label>Challenge code<input id="join" type="text" placeholder="1-0" maxlength="12"></label>' +
          act("Open challenge", "openCode", "primary") +
          '<p id="codeErr" role="alert"></p>',
      );
      break;
    case "openCode": {
      const a = $("join")
        .value.trim()
        .match(/^([1-5])-(\d{1,8})$/);
      if (a) choose(+a[1] - 1, +a[2], true);
      else $("codeErr").textContent = "Enter a code such as 1-0.";
      break;
    }
    case "side":
      modal(
        "A Roman memory palace",
        '<p>Choose a door, a chair and a window. Picture an elephant at the door, a moon on the chair and a bicycle in the window.</p><p>Close your eyes. Walk the route backwards. Which image greets you first?</p><p>Try the same technique with three arguments for saving a library. This time add an interruption.</p><div class="actions">' +
          act("Try the interruption", "choose:1", "primary") +
          "</div>",
      );
      break;
    case "rhythm":
      modal(
        "A rhythm in eight",
        '<p>Tap eight even pulses. Speak each syllable on a tap. Keep the pulse steady while the accents move.</p><h3>TA ki ta &nbsp; TA ki ta &nbsp; TA ka</h3><h3>TA ka &nbsp; TA ki ta &nbsp; TA ki ta</h3><p>Alternate the two groups. This short drill draws inspiration from South Indian rhythmic recitation.</p><div class="actions">' +
          act("Try the orchestra", "choose:3", "primary") +
          "</div>",
      );
      break;
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (b && !b.disabled) action(b.dataset.act);
});
$("close").onclick = () => panel.close();
window.addEventListener("keydown", (e) => {
  if (!panel.open && view === "play" && e.ctrlKey && e.key === "Enter") {
    e.preventDefault();
    advance();
  }
});
window.addEventListener("pagehide", () => {
  stopSpeech();
  endLive();
  clearBells();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopSpeech();
  else if (hosted && voice?.ready && view === "play") voice.mute(muted);
  if (document.hidden && voice && !voice.preparing) {
    endLive();
    changedToFree("Voice stopped when you left this tab.");
    if (view === "connecting") home();
  }
});
function deepLink() {
  const a = location.hash.match(/^#play\/([0-4])\/(\d{1,8})$/);
  if (!a) return;
  home();
  choose(+a[1], +a[2], true);
}
window.addEventListener("hashchange", deepLink);
status();
const incoming = location.hash;
home();
if (incoming) {
  history.replaceState(null, "", incoming);
  deepLink();
}
