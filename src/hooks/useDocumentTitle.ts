import { useEffect } from 'react';

export const APP_TITLE = 'Discographic';

export function formatDocumentTitle(title?: string | null): string {
  return title ? `${title} · ${APP_TITLE}` : APP_TITLE;
}

/** Keeps the browser tab title in sync with the page the user is on. */
export function useDocumentTitle(title?: string | null): void {
  useEffect(() => {
    document.title = formatDocumentTitle(title);
  }, [title]);
}
