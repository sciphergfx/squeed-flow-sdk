import { startTransition, useLayoutEffect, useRef, useState } from "react";

/** Paint the latest choice before running potentially expensive controlled updates. */
export function useSelectionFeedback<T>(value: T, onChange: (next: T) => void, matches?: (current: T, next: T) => boolean) {
  const [preview, setPreview] = useState<{ value: T }>();
  const latest = useRef(0);
  useLayoutEffect(
    () => () => {
      latest.current++;
    },
    [],
  );
  // A controlled form can echo an earlier edit before accepting the latest one.
  useLayoutEffect(() => {
    if (preview && matches?.(value, preview.value)) setPreview(undefined);
  }, [matches, preview, value]);
  const selected = preview ? preview.value : value;
  const choose = (next: T) => {
    if (Object.is(next, selected)) return;
    const revision = ++latest.current;
    setPreview({ value: next });
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (revision !== latest.current) return;
        startTransition(() => {
          if (!matches) setPreview(undefined);
          onChange(next);
        });
      }),
    );
  };
  return [selected, choose] as const;
}
