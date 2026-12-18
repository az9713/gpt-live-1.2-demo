# Three ways to explore GPT-Live 1.2

[Open The Human Academy](https://az9713.github.io/gpt-live-1.2-demo/academy/) · [API guide](README.md)

The sample and request inspector work for free. Each live trial uses your own API project.

## 1. Can an examiner hear a hidden assumption?

Choose **Oral examiner**. In the sample, “more ways” conceals a question about counting. In your own session, try this answer.

> A reversible law can preserve information about the exact state even while the macroscopic description loses information.

Ask the examiner which entropy you meant. Try to separate three ideas in your next answer.

- Which microscopic states count as the same macroscopic state?
- What does reversing every velocity do to the correlations built up during the experiment?
- What do you assume about the preparation of the initial state?

Tap **Ask for review**. Did the review identify an assumption you actually made? Compare the transcript to your own reconstruction. Treat it as a prompt to investigate further.

## 2. Does reply timing change your reasoning?

Run two one-minute sessions with the same brief and approach, once with **Patient**, once with **Eager**. Try to pause for the same length halfway through a sentence. Before each session open **Inspect API** and check the value of `speech_eagerness`.

Count how often the coach begins before you finish. Separately note whether an early reply helped. A single pair of trials illustrates a behavior. Repeat in alternating order before drawing conclusions about the setting. The event list shows transcript activity and command acknowledgements, so use your ears to judge audible overlap.

## 3. Can a conversation change direction without starting over?

Choose **Debate opponent**. Defend the claim that cheaper expert advice will reduce inequality. After a challenge, type this instruction into the live steering field.

> Switch roles now. Defend my position more convincingly than I did. First state my strongest reason in my own terms, then improve it.

Look for a second outgoing `session.instructions.append` and its acknowledgement. Did the new advocate preserve your reason, or quietly substitute another one? If the answer was superficial, interrupt and ask for a concrete counterexample. Save the transcript only if you want to compare future attempts.
