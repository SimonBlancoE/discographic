import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

// Keep only the last position on each of the three lists, in this tab.
// Browser Back happens before the async rows restore the document's height.
const positions = new Map<string, { key: string; top: number }>();

export function useListPosition(ready: boolean) {
  const { pathname, key } = useLocation();
  const navigation = useNavigationType();

  useLayoutEffect(() => {
    if (!ready) return;
    const saved = positions.get(pathname);
    if (navigation === 'POP' && saved?.key === key && saved.top > 0) {
      window.scrollTo({ top: saved.top, behavior: 'instant' });
    }
    return () => {
      positions.set(pathname, { key, top: window.scrollY });
    };
  }, [ready, pathname, key, navigation]);
}
