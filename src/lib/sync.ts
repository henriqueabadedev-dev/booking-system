const CHANNEL_NAME = "monteiro_bookings_sync";

export function notifyBookingsChanged(): void {
  if (typeof window === "undefined") return;
  try {
    if ("BroadcastChannel" in window) {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bc.postMessage({ type: "BOOKINGS_UPDATED", at: Date.now() });
      bc.close();
    }
    window.dispatchEvent(new Event(CHANNEL_NAME));
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
}

export function subscribeToBookingsSync(onSync: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  let bc: BroadcastChannel | null = null;
  if ("BroadcastChannel" in window) {
    try {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = () => onSync();
    } catch {
      bc = null;
    }
  }

  const handleLocal = () => onSync();
  const handleFocus = () => onSync();

  window.addEventListener(CHANNEL_NAME, handleLocal);
  window.addEventListener("focus", handleFocus);

  return () => {
    window.removeEventListener(CHANNEL_NAME, handleLocal);
    window.removeEventListener("focus", handleFocus);
    bc?.close();
  };
}
