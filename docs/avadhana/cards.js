export const levels = [
  [
    "The secret",
    "Keep three words in mind through a silly question and a little arithmetic.",
    "1 min",
    "Recall",
  ],
  [
    "The interruption",
    "Tell a tiny story, answer a stranger and find your way back.",
    "2 min",
    "Storytelling",
  ],
  [
    "The troublesome poet",
    "Make a four-line poem between riddles. No rhyming required.",
    "3 min",
    "Poetry",
  ],
  [
    "An orchestra of distractions",
    "Hold a list, count bells and keep a story alive.",
    "4 min",
    "Rhythm",
  ],
  [
    "The gathering",
    "Meet all eight questioners in a modern literary challenge.",
    "6 min",
    "Eight threads",
  ],
];
export const coaches = [
  [
    "Encouraging friend",
    "Warm guidance, one small win at a time.",
    "Take your time.",
  ],
  [
    "Mischievous rival",
    "Playful interruptions and a friendly rematch.",
    "Think you can fool me?",
  ],
  [
    "Demanding maestro",
    "Direct, precise feedback and another take.",
    "Give each word its place.",
  ],
  [
    "Eccentric professor",
    "Unexpected connections from a curious mind.",
    "Imagine an experiment.",
  ],
  [
    "Theatre director",
    "A scene, a dramatic twist and a change of pace.",
    "Set the scene.",
  ],
  ["Ancient sage", "Quiet, deliberate questions.", "Take a breath."],
  ["Witty companion", "Banter, puns and callbacks.", "Make it memorable."],
  [
    "Silent observer",
    "Reads cues, then gives you space to finish.",
    "The floor is yours.",
  ],
];
export const sets = [
  ["elephant", "moon", "bicycle"],
  ["peacock", "library", "umbrella"],
  ["tiger", "harbour", "teapot"],
  ["fox", "garden", "violin"],
  ["turtle", "castle", "balloon"],
  ["penguin", "market", "lantern"],
  ["rabbit", "palace", "suitcase"],
  ["owl", "mountain", "piano"],
];
const numberWords = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
function asWord(n) {
  if (n < 20) return numberWords[n];
  return (
    [
      "",
      "",
      "twenty",
      "thirty",
      "forty",
      "fifty",
      "sixty",
      "seventy",
      "eighty",
      "ninety",
    ][Math.floor(n / 10)] + (n % 10 ? " " + numberWords[n % 10] : "")
  );
}
const clean = (t) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/ +/g, " ")
    .trim();
function contains(t, w) {
  const s = " " + clean(t) + " ";
  return (Array.isArray(w) ? w : [w]).some(
    (v) =>
      s.includes(" " + clean(String(v)) + " ") ||
      (typeof v === "number" && s.includes(" " + asWord(v) + " ")),
  );
}
export function makeGame(level, seed) {
  let state = seed >>> 0;
  const random = (n) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state % n;
  };
  const list = sets[seed % sets.length],
    [who, where, what] = list;
  const words = list.join(", "),
    num = 24 + random(61),
    start = seed === 0 ? 23 : 21 + random(18);
  const cards = [];
  const add = (role, q, o = {}) => cards.push({ role, q, ...o });
  const check = (role, q, expected, label, options = {}) =>
    add(role, q, { expected, label, ...options });
  const secrets = () =>
    add("Memory", "Keep these three words in mind. Picture them together.", {
      show: list,
      read: "Remember these three words. " + words + ". Picture them together.",
      info: "You can hide the words as soon as you’re ready.",
    });
  const recover = () =>
    add("Recall", "What were the three words? Any order is fine.", {
      list,
      label: "Three words",
      required: true,
    });
  const maths = () =>
    check(
      "Mathematician",
      "Start at " +
        start +
        ". Count backwards by threes, four times. Where did you land?",
      start - 12,
      "Last number",
      { hint: "Subtract 3 four times." },
    );
  const story = () =>
    add(
      "Storyteller",
      "Start a story about a " +
        who +
        " that finds a locked door. Stop just before it opens.",
    );
  const resume = () =>
    add(
      "Storyteller",
      "Go back to the door. Who opens it? Bring one detail back from your first line.",
    );
  const bells = () => ({
    bells: Array.from({ length: 1 + random(3) }, () => 950 + random(1050)),
  });
  const askBells = () =>
    check(
      "Observer",
      "How many bells did you notice in total?",
      cards.reduce((n, c) => n + (c.bells?.length || 0), 0),
      "Bell count",
      { required: true },
    );
  if (level === 0) {
    secrets();
    const interruptions = [
      "What excuse would you give a dragon for being late to breakfast?",
      "Why would a clock refuse to work on a Tuesday?",
      "What does a cloud carry in its pockets?",
      "Tell a joke to a grumpy cactus.",
      "Give me a ridiculous name for an invisible café.",
      "What would a pirate do with an extra Sunday?",
    ];
    add(
      "Distraction",
      seed === 0
        ? "If an elephant rode a bicycle to the moon, what would it pack for lunch?"
        : interruptions[random(interruptions.length)],
      {
        sample:
          seed === 0
            ? "Anything goes. Try “peanuts and oxygen.”"
            : "Surprise me. There’s no wrong answer.",
      },
    );
    maths();
    recover();
  } else if (level === 1) {
    add("Memory", "Keep this number secret until I ask for it.", {
      show: [String(num)],
      read: "Keep " + num + " in mind until I ask for it.",
    });
    story();
    add(
      "An interruption",
      "A stranger interrupts. What does the colour blue sound like?",
    );
    resume();
    check("Memory", "What number were you holding?", num, "Secret number", {
      required: true,
    });
  } else if (level === 2) {
    const clues = [
      ["What has hands but cannot clap?", ["clock", "watch"]],
      ["What gets wetter as it dries?", ["towel"]],
      ["What has a neck but no head?", ["bottle", "guitar", "violin"]],
    ];
    for (let i = 0; i < 4; i++) {
      add(
        "Poet · line " + (i + 1),
        "Compose line " +
          (i + 1) +
          " of a poem about a " +
          what +
          " left behind at a station." +
          (i === 3 ? " Give it an ending." : ""),
        { line: true },
      );
      if (i < 3) {
        const [q, e] = clues[(i + seed) % 3];
        check("Riddle", q, e, "Riddle " + (i + 1), { riddle: true });
      }
    }
    add("Recital", "Can you say your whole poem from the beginning?", {
      recital: true,
    });
  } else if (level === 3) {
    add(
      "Observer",
      "Count every bell from the next card onward. Watch for a flash as well.",
      {
        info: "Each flash and chime is one event. Let the sequence finish before moving on.",
      },
    );
    secrets();
    story();
    Object.assign(cards.at(-1), bells());
    maths();
    Object.assign(cards.at(-1), bells());
    resume();
    Object.assign(cards.at(-1), bells());
    recover();
    askBells();
  } else {
    add(
      "Observer · 1",
      "From the next card on, count the bell sounds or flashes. Remember the count until the end.",
    );
    add(
      "Poet · 2",
      "Give me the opening line of a poem about a " +
        what +
        ". Leave it unfinished.",
      { line: true, ...bells() },
    );
    maths();
    cards.at(-1).role = "Mathematician · 3";
    add(
      "Historian · 4",
      "Keep these inventions in the order I give you. I’ll ask for them later.",
      {
        show: ["paper", "steam engine", "radio"],
        read: "Remember paper, steam engine, radio, in that order.",
      },
    );
    add("Musician · 5", "Keep this pattern of beats in mind. Tap it once.", {
      show: seed % 2 ? ["3", "2", "2"] : ["2", "3", "2"],
      read:
        "Remember the beat groups " +
        (seed % 2 ? "three, two, two" : "two, three, two") +
        ". Tap them once.",
    });
    add(
      "Philosopher · 6",
      "Is a beautiful lie ever kinder than the truth? Take a position. Save the reason for later.",
      bells(),
    );
    add(
      "Distractor · 7",
      "If your shadow quit its job, where would it go?",
      bells(),
    );
    add("Linguist · 8", "Describe the sky without saying “blue”.", {
      avoid: "blue",
      label: "Forbidden word",
    });
    add(
      "Poet · return",
      "Repeat the first line of your poem and add a second line.",
      { recital: true },
    );
    add(
      "Philosopher · return",
      "Give the strongest reason for the position you took earlier.",
    );
    add(
      "Historian · return",
      "Recall the three inventions in the same order.",
      {
        ordered: ["paper", "steam engine", "radio"],
        label: "Time line",
        required: true,
      },
    );
    add("Musician · return", "Say the three beat groups as three numbers.", {
      rhythm: seed % 2 ? "322" : "232",
      label: "Rhythm",
      required: true,
    });
    askBells();
    add(
      "Gathering",
      "Which interruption do you remember most? What helped you return?",
    );
  }
  return cards;
}
export function review(cards, answers) {
  let checks = [],
    art = [],
    lines = [];
  cards.forEach((c, i) => {
    const t = answers[i]?.trim() || "";
    let ok = false,
      truth = "",
      detail = "";
    if (c.list) {
      const lost = c.list.filter((w) => !contains(t, w));
      ok = !lost.length;
      truth = c.list.join(", ");
      detail = ok
        ? "All three came back."
        : "Try linking " + lost.join(" and ") + " to something moving.";
    } else if (c.expected !== undefined) {
      if (typeof c.expected === "number") {
        const nums = clean(t).match(/\b\d+\b/g);
        ok = nums
          ? Number(nums.at(-1)) === c.expected
          : contains(t, c.expected);
      } else ok = contains(t, c.expected);
      truth = Array.isArray(c.expected)
        ? c.expected.join(" or ")
        : String(c.expected);
      if (c.riddle) detail = "Other answers may work too.";
    } else if (c.avoid) {
      ok = !!t && !contains(t, c.avoid);
      truth = "Avoid “" + c.avoid + "”";
    } else if (c.ordered) {
      truth = c.ordered.join(" → ");
      ok =
        clean(t).includes(c.ordered.join(" ")) ||
        /\bpaper\b.*\bsteam engine\b.*\bradio\b/.test(clean(t));
    } else if (c.rhythm) {
      ok =
        clean(t)
          .replaceAll("two", "2")
          .replaceAll("three", "3")
          .replace(/[^0-9]/g, "") === c.rhythm;
      truth = c.rhythm.split("").join(" + ");
    } else {
      if (c.line && t) lines.push(t);
      if (!c.show && t) art.push({ role: c.role, t });
      return;
    }
    checks.push({ i, label: c.label, ok, t, truth, detail });
  });
  return { checks, art, lines };
}
