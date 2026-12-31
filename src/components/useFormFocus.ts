import { useEffect, useRef } from 'react';

/** The form, with the first field that is wrong in focus after each attempt. */
export function useFormFocus(attempts: number) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (attempts > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempts]);
  return form;
}
