// Shared by the lab UI, the approval window and the server-side meter.
export const labLimits = [60, 180, 300, 600, 900, 1800];
export const increment = 300;
export const maxDuration = 7200;
export const cost = (s) => "$" + ((s * 0.07) / 60).toFixed(3).replace(/0$/, "");

export const validTicket = (ticket) =>
  typeof ticket === "string" && /^[0-9a-f-]{36}$/.test(ticket);

export function extensionRequest(data) {
  const { ticket, seconds } = data ?? {};
  if (
    !validTicket(ticket) ||
    !Number.isInteger(seconds) ||
    seconds < labLimits[0] + increment ||
    seconds > maxDuration
  )
    return null;
  return { ticket, seconds };
}
