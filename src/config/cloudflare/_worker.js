// _routes.json limits this handler to the two retired document URLs.
// Never look up the old static responses, even for requests with a query string.
export default {
  fetch() {
    return new Response(null, {
      status: 410,
      headers: {
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex',
      },
    });
  },
};
