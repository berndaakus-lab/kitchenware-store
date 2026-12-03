import { ViewTransition, type ReactNode } from "react";

/**
 * Wraps a page's content so navigating between pages fades the old page out (120ms) and the new
 * one in with an 8px rise. No horizontal slides. Browser back and forward swap instantly.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
