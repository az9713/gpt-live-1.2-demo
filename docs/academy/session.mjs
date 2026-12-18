// Shared by the request inspector, the Worker and the optional loopback server.
export const lengths = [60, 180, 300, 600, 1800];
export const approaches = [
  "Supportive. Offer one small clue after a genuine effort.",
  "Probing. Ask for a concrete example or a counterexample.",
  "Demanding. Challenge unsupported claims while staying respectful.",
];
export const depths = ["Beginner", "Intermediate", "Graduate", "Research"];
export function checkBrief(input) {
  const { prompt, depth, eagerness } = input ?? {};
  if (
    typeof prompt !== "string" ||
    !prompt.trim() ||
    prompt.length > 1800 ||
    !depths.includes(depth) ||
    !["low", "medium", "high"].includes(eagerness)
  )
    return null;
  return { prompt: prompt.trim(), depth, eagerness };
}
export function academySession({ brief, coach }) {
  return {
    model: "gpt-live-1.2",
    instructions: [
      "You are an AI practice partner in The Human Academy. Wait silently for the opening cue. Converse by voice in the learner's language. Keep each turn short. Ask at most one question, listen and respond to their actual words. When interrupted, yield and address the change. Do not claim you can see, browse, measure or save anything. Be honest about uncertainty. When asked to review, give one specific observation grounded in the exchange and one next exercise. Do not invent a performance.",
      "Level: " + brief.depth + ". Approach: " + approaches[coach],
      "Learner's practice brief:",
      brief.prompt,
    ].join("\n"),
    speech_eagerness: brief.eagerness,
    store: false,
    audio: { output: { voice: "marin" } },
    delegation: { type: "client" },
    client: {
      data_channel: {
        allowed_client_events: ["session.instructions.append", "session.close"],
      },
    },
  };
}
export const opening =
  "Begin the practice now. Follow the brief. Ask the first question or deliver your opening line, then listen.";
