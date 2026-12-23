// _routes.json limits this handler to retired document and unpublished blog URLs.
// Never look up the old static responses, even for requests with a query string.
// Unpublished posts are listed in _routes.json by the blog editor's 下架 action.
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
