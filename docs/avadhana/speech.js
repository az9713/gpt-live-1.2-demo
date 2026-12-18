// The Pages edition never connects to a GPT-Live bridge. Dictation requires
// an explicit tap on each card and is independent of spoken prompts.
const Recognizer = window.SpeechRecognition || window.webkitSpeechRecognition;
const synth = window.speechSynthesis;
export const canDictate = Boolean(Recognizer);
export const canRead = Boolean(synth && window.SpeechSynthesisUtterance);

let speech, dictation;
function message(text) {
  const area = document.getElementById("speechStatus");
  if (area) area.textContent = text;
}
function stopMic() {
  const r = dictation;
  dictation = null;
  if (r) r.abort();
  const button = document.querySelector('[data-act="dictate"]');
  if (button) button.textContent = "Dictate answer";
}

export function stopSpeech() {
  stopMic();
  if (speech) {
    speech = null;
    synth.cancel();
  }
}

export function readCue(text, coach) {
  stopSpeech();
  if (!canRead) {
    message("Read-aloud is unavailable. Read the card or try another browser.");
    return;
  }
  const line = new SpeechSynthesisUtterance(text);
  speech = line;
  line.lang = "en-US";
  line.rate = [0.92, 1.04, 0.95, 1.02, 0.94, 0.82, 1.02, 0.9][coach];
  line.pitch = [1, 1.1, 0.92, 1.06, 1, 0.9, 1.06, 1][coach];
  line.onerror = () => {
    if (speech === line)
      message(
        "No voice played. Check your device voices or continue by reading.",
      );
  };
  line.onend = () => {
    if (speech === line) speech = null;
  };
  message("");
  synth.speak(line);
}

export function dictate(button, field) {
  if (!field || !canDictate) return;
  if (dictation) {
    dictation.stop();
    return;
  }
  stopSpeech();
  const r = new Recognizer();
  dictation = r;
  r.lang = "en-US";
  r.continuous = false;
  r.interimResults = false;
  const fallback =
    "Dictation unavailable. Type or use your keyboard’s microphone.";
  let result = "";
  const finish = () => {
    if (dictation !== r) return;
    dictation = null;
    button.textContent = "Dictate answer";
    message(result || "No words caught. Try again or type.");
  };
  r.onresult = (event) => {
    if (dictation !== r || !field.isConnected) return;
    const words = event.results[0][0].transcript.trim();
    if (!words) return;
    field.value = [field.value.trim(), words]
      .filter(Boolean)
      .join(" ")
      .slice(0, field.maxLength);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    result = "Check the words before continuing.";
  };
  r.onend = finish;
  r.onerror = (e) => {
    result =
      e.error === "no-speech" ? "No speech detected. Try again." : fallback;
    finish();
  };
  try {
    message("Listening for one answer…");
    button.textContent = "Stop listening";
    r.start();
  } catch {
    result = fallback;
    finish();
  }
}
