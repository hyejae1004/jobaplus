import { onRequest } from "./[[path]].js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (
      pathname === "/manifest.webmanifest" ||
      pathname === "/sw.js" ||
      pathname.startsWith("/icons/")
    ) {
      return env.ASSETS.fetch(request);
    }

    const response = await onRequest({
      request,
      env,
      waitUntil: ctx.waitUntil.bind(ctx),
      passThroughOnException() {},
      next() {
        return env.ASSETS.fetch(request);
      },
      data: {}
    });

    if (response.status === 404 && !pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    return response;
  }
};
