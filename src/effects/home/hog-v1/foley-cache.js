// One original recording, independent output mixers. Keep the decoded sample
// rate in the cache key: the browser resamples AudioBuffer at playback time.
export function createFoleyCache(url) {
  let bytes;
  const buffers = new Map();
  function load(decoder) {
    const rate = decoder.sampleRate;
    if (buffers.has(rate)) return buffers.get(rate);
    bytes ??= fetch(url).then(response => {
      if (!response.ok) throw Error('foley unavailable');
      return response.arrayBuffer();
    }).catch(error => {
      bytes = null;
      throw error;
    });
    // decodeAudioData takes ownership of its input. Keep one retryable copy.
    const pending = bytes.then(data => decoder.decodeAudioData(data.slice(0))).catch(error => {
      buffers.delete(rate);
      throw error;
    });
    buffers.set(rate, pending);
    return pending;
  }
  return { load };
}
