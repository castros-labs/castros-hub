import { useRouter } from '@tanstack/react-router';

/** Back to where the form was opened from, or to `href`: its own address may be the first one of the tab. */
export function useLeave(href: string): () => void {
  const router = useRouter();
  return () => {
    if (router.history.canGoBack()) router.history.back();
    else void router.navigate({ href, replace: true });
  };
}
