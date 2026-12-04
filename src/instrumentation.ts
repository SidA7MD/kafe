import type { Instrumentation } from "next";

export async function register() {}

// Every uncaught server error (Server Components, route handlers, server actions) lands here.
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { captureServerError } = await import("./lib/kafe/server");
  const header = (name: string) => {
    const v = request.headers[name];
    return Array.isArray(v) ? v[0] : v;
  };
  await captureServerError(err, {
    requestId: header("x-kafe-request-id"),
    component: `${context.routeType} ${context.routePath}`,
    route: context.routePath,
    method: request.method,
    url: request.path,
    userAgent: header("user-agent"),
    context: { routeType: context.routeType, renderSource: context.renderSource },
  });
};
