import { onlineManager } from '@tanstack/react-query';
/**
 * Loads one query for a route loader so the page renders from the cache, and never waits on a network
 * that is not there.
 *
 * TanStack's own `ensureQueryData` waits forever offline: with the default `networkMode: 'online'`
 * the fetch pauses until the browser is back online, so a loader awaiting it never resolves and the
 * page never opens. Here, offline returns at once: the page renders what the cache holds (restored
 * from IndexedDB) and its own `useQuery` shows "not downloaded" when it holds nothing.
 *
 * A failed fetch is not thrown either: the query keeps its cached copy (TanStack keeps `data` on an
 * error), and the page's `useQuery` reports the error and retries. A loader that threw would replace
 * the whole page with the error page instead.
 *
 * @example
 * loader: async ({ context }) => {
 *   await loadQuery(context.queryClient, orpc.digest.getLatest.queryOptions(), 'network-first');
 * }
 */
export async function loadQuery(client, options, freshness = 'cache-first') {
    if (!onlineManager.isOnline())
        return;
    const hasCopy = client.getQueryState(options.queryKey)?.data !== undefined;
    if (hasCopy && freshness === 'cache-first') {
        // Resolves with the cached copy at once; a stale one is refetched in the background.
        await client.ensureQueryData({ ...options, revalidateIfStale: true });
        return;
    }
    try {
        // Within `staleTime` this returns the cached copy without a request.
        await client.fetchQuery(options);
    }
    catch {
        // Deliberately not rethrown: see the doc comment. The error stays on the query for the page to show.
    }
}
//# sourceMappingURL=loadQuery.js.map