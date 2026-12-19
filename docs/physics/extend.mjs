import { extensionRequest, increment } from "./timing.mjs";

function rejected(status) {
  return new Error(
    {
      409: "This call can no longer be extended.",
      429: "Daily allowance reached. The current cutoff still applies.",
      404: "Update your gateway to enable extensions.",
    }[status] ||
      "Could not confirm extra time. The original timer is still running.",
  );
}

// Keep extension approvals independent of the live WebRTC transport.
export async function extendCall(call, seconds, signal) {
  const request = extensionRequest({
    ticket: call.ticket,
    seconds: seconds + increment,
  });
  if (!request) throw rejected(404);
  const result = call.local
    ? await local(request, signal)
    : await worker(call.origin, request, signal);
  if (!result) return false;
  if (
    signal.aborted ||
    call.closed ||
    performance.now() >= call.deadline ||
    result.seconds !== request.seconds ||
    !Number.isFinite(result.remaining) ||
    result.remaining <= 0
  )
    throw rejected(409);
  // Anchor the new cutoff to the original start. Network delays never add time.
  const remaining = Math.min(
    result.remaining,
    call.deadline - performance.now() + increment * 1000,
  );
  call.setCutoff(remaining);
  return true;
}

async function local(request, signal) {
  const response = await fetch("/extend", {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json", "X-Live-Approval": "1" },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok) throw rejected(response.status);
  return response.json();
}

function worker(origin, request, signal) {
  return new Promise((resolve, reject) => {
    const popup = window.open(
      origin + "/",
      "_blank",
      "popup,width=500,height=720",
    );
    if (!popup)
      return reject(new Error("Allow pop-ups, then try extending again."));
    const channel = "personal-live-v1";
    function finish(reply, error) {
      clearInterval(watch);
      clearTimeout(cancel);
      window.removeEventListener("message", receive);
      signal.removeEventListener("abort", abort);
      popup.close();
      if (error) reject(error);
      else resolve(reply);
    }
    function abort() {
      finish(null, rejected(408));
    }
    function receive(e) {
      if (
        e.source !== popup ||
        e.origin !== origin ||
        e.data?.channel !== channel
      )
        return;
      switch (e.data.type) {
        case "ready":
          popup.postMessage({ channel, type: "extend", request }, origin);
          break;
        case "cancel":
          finish(null);
          break;
        case "rejected":
          finish(null, rejected(e.data.status));
          break;
        case "extended":
          finish(e.data);
          break;
      }
    }
    let cancel;
    const watch = setInterval(() => {
      if (popup.closed && !cancel) cancel = setTimeout(() => finish(null), 750);
    }, 300);
    window.addEventListener("message", receive);
    signal.addEventListener("abort", abort, { once: true });
  });
}
