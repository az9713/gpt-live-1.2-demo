import test from "node:test";
import assert from "node:assert/strict";
import { validateOffer, sessionBody } from "../projects.js";
import { academySession, lengths } from "../../docs/academy/session.mjs";
import { roles } from "../../docs/academy/roles.mjs";

const input = {
  project: "academy",
  level: 1,
  seconds: 180,
  coach: 1,
  sdp: "v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
  brief: { prompt: "Discuss entropy.", depth: "Graduate", eagerness: "medium" },
};

test("Each persona is editable and previews the session sent to OpenAI", () => {
  assert.equal(roles.length, 20);
  for (const [, , , prompt] of roles)
    for (const [level, seconds] of lengths.entries()) {
      const data = {
        ...input,
        level,
        seconds,
        brief: { ...input.brief, prompt },
      };
      const validated = validateOffer(data);
      assert.ok(validated);
      const { session } = sessionBody(validated);
      assert.deepEqual(session, academySession(data));
      assert.ok(session.instructions.includes(prompt));
      assert.equal(session.model, "gpt-live-1.2");
      assert.equal(session.store, false);
    }
});
test("Free text cannot change billing, storage, model or delegation configuration", () => {
  const override = { model: "other", tools: ["search"], store: true };
  const validated = validateOffer({
    ...input,
    ...override,
    brief: { ...input.brief, ...override },
  });
  assert.deepEqual(validated, input);
  for (const brief of [
    undefined,
    {},
    { prompt: " " },
    { prompt: "a".repeat(1801) },
    { depth: "Other" },
    { eagerness: 17 },
  ]) {
    assert.equal(
      validateOffer({
        ...input,
        brief:
          brief && Object.keys(brief).length
            ? { ...input.brief, ...brief }
            : brief,
      }),
      null,
    );
  }
  assert.equal(validateOffer({ ...input, seconds: 60 }), null);
  assert.equal(validateOffer({ ...input, coach: 3 }), null);
});
