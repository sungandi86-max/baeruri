// Public compatibility marker, never an authentication or authorization secret.
export const CLIENT_CONTRACT = "baeruri-web/meeting-v2-20261107";
export const CLIENT_UPGRADE_EVENT = "baeruri:client-upgrade-required";

export function compatibilityFetch(fetchImpl, notifyUpgrade) {
  return async (input, init) => {
    const response = await fetchImpl(input, init);
    if (response.status === 426) notifyUpgrade();
    return response;
  };
}

export function clientCompatibilityOptions(
  fetchImpl = (...args) => globalThis.fetch(...args),
  notifyUpgrade = () => globalThis.dispatchEvent(new Event(CLIENT_UPGRADE_EVENT)),
) {
  return {
    headers: { "X-Client-Info": CLIENT_CONTRACT },
    fetch: compatibilityFetch(fetchImpl, notifyUpgrade),
  };
}
