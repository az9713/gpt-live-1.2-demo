# Projects

| ID | Experiment | Play | Read |
| --- | --- | --- | --- |
| 03 | Phase Lab · inverted pendulum with live visual reasoning | [Lab](https://az9713.github.io/gpt-live-1.2-demo/physics/) | [Experiments, physics and API](physics/) · [Worker upgrade](../gateway/README.md#use-the-physics-lab) |
| 02 | The Human Academy · one voice session with a programmable role | [Studio](https://az9713.github.io/gpt-live-1.2-demo/academy/) | [Setup and API guide](academy/) · [Exercises](academy/EXERCISES.md) |
| 01 | Avadhāna · memory, invention and interrupted verse | [Browser edition](https://az9713.github.io/gpt-live-1.2-demo/avadhana/) | [Setup](avadhana/) · [The art](avadhana/AVADHANA.md) · [API](avadhana/GPT-LIVE.md) |

## Adding the next project

1. Use a short, stable directory name. Put the project server, requirements, tests and two guides in `projects/<name>/`. Document what the experiment teaches and how it uses the model.
2. Put only intentionally public assets in `docs/<name>/`. GitHub Pages publishes the entire `docs/` directory. Use relative paths so the game works under the repository URL. Share the same browser code with the local server where practical.
3. Keep credentials, meters, private device settings, audio and user data out of the repository. Give each project separate ports, local storage keys, a budget and its own ignored .env. A secret in JavaScript, a static build or the Git history is public.
4. Add a clickable preview and direct play link to the [root README](../README.md), this index and the [Pages catalog](../docs/index.html). Clearly label free features, third-party services and API charges.
5. Test from the deployed subpath, including mobile layout, denied permissions and operation without credentials. Check that a public visitor cannot trigger a paid request on a maintainer's account.

## Reuse the personal gateway

Add a project entry to [the Worker registry](../gateway/projects.js) with its own label, limits, coach styles and instructions. The [shared WebRTC adapter](../docs/shared/gateway.js) accepts a project ID, the validated Worker origin and an allowed duration. Follow [Avadhāna’s integration](avadhana/GPT-LIVE.md#the-shared-webrtc-gateway) for the ready, caption, answer and close events. All registered projects share the owner's daily allowance and single session slot. Test any new project with mock credentials before offering a reader update.
