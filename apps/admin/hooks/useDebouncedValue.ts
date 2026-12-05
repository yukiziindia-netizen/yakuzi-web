import { useEffect, useState } from "react";

/** Returns `value` after it has stopped changing for `delayMs`. Used so a search box queries the server once typing pauses, not on every keystroke. */
export function useDebouncedValue<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}
