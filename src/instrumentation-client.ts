import { kafe } from "./lib/kafe/client";

kafe.init();

export function onRouterTransitionStart(url: string, navigationType: "push" | "replace" | "traverse") {
  kafe.breadcrumb({ type: "nav", message: `Navigation vers ${url}`, data: { navigationType } });
}
