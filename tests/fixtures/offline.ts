// Preloaded only by upgrade-smoke. Keep the health probe local, exercise
// currency fallbacks and never send a legacy fixture to Discogs or the ECB.
const localFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== '127.0.0.1') throw new Error('Offline upgrade fixture');
  return localFetch(input, init);
};
export {};
