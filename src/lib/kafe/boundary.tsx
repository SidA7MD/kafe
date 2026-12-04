"use client";
import { Component, type ReactNode } from "react";
import { kafe } from "./client";

type Props = {
  component: string;
  children: ReactNode;
  fallback?: (ref: string, reset: () => void) => ReactNode;
};
type State = { crashed: boolean; ref: string };

/** Wrap each feature: a crash stays local, is reported with its component name, and shows a code to the user. */
export class KafeErrorBoundary extends Component<Props, State> {
  state: State = { crashed: false, ref: "" };

  static getDerivedStateFromError(): Partial<State> {
    return { crashed: true };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    const ref = kafe.capture(error, {
      component: this.props.component,
      context: { componentStack: info.componentStack?.split("\n").slice(0, 8).join("\n") },
    });
    this.setState({ ref });
  }

  reset = () => this.setState({ crashed: false, ref: "" });

  render() {
    if (!this.state.crashed) return this.props.children;
    if (this.props.fallback) return this.props.fallback(this.state.ref, this.reset);
    return <SpillCard component={this.props.component} code={this.state.ref} onRetry={this.reset} />;
  }
}

export function SpillCard({ component, code, onRetry }: { component: string; code?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-lvl-error/40 bg-lvl-error/10 p-5">
      <p className="font-display text-lg text-cream">Oups, le café a débordé.</p>
      <p className="mt-1 text-sm text-muted">
        « {component} » a rencontré un problème. L&apos;équipe technique est prévenue.
        {code ? (
          <>
            {" "}
            Code incident : <code className="font-mono whitespace-nowrap text-caramel">{code}</code>
          </>
        ) : null}
      </p>
      {onRetry ? (
        <button className="btn btn-ghost mt-3" onClick={onRetry}>
          Réessayer
        </button>
      ) : null}
    </div>
  );
}
