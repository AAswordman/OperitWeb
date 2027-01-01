const publicPage = /^\/market\/v2\/(?:manifest|lists\/[\w/-]+\/page-\d+|entries\/(?:[0-9a-f]{2}|[\w.-]+\/versions)|comments\/[\w.-]+\/page-\d+)\.json$/;

export default {
  /** Cache successful public catalog reads at the edge without changing client TTLs. */
  fetch(request) {
    const { pathname } = new URL(request.url);
    if (request.method !== 'GET' || !publicPage.test(pathname) ||
        request.headers.has('Authorization') || request.headers.has('Range')) {
      return fetch(request);
    }
    return fetch(request, { cf: { cacheEverything: true, cacheTtlByStatus: { '200': 120, '201-599': -1 } } });
  },
};
