import { IsRestoringProvider, isServer, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { persistQueryClient } from '@tanstack/query-persist-client-core';
import { createElement, Fragment, useEffect, useState } from 'react';
import { OfflineDevPanel } from '../devtools/DevPanel.js';
import { OfflineQueueProvider } from '../mutations/OfflineQueueProvider.js';
import { createOfflineMutationQueue } from '../mutations/queue.js';
import { createPersistedQueryClient } from '../query/createPersistedQueryClient.js';
function browserOnly(member) {
    return new Error(`@arki/offline: offline.${member} exists only in the browser. On the server every request gets its own ` +
        'QueryClient inside <offline.Provider>; read it with useQueryClient().');
}
/**
 * One QueryClient per server render, so no request reads another request's cache. `gcTime: Infinity`
 * is TanStack Query's server default: no garbage-collection timers, so the cache is freed with the
 * request. The persisted cache's 24-hour `gcTime` is for the browser and would keep each request's
 * data in memory for a day.
 */
function RequestQueryClientProvider(props) {
    const [queryClient] = useState(() => new QueryClient({
        defaultOptions: {
            ...props.defaultOptions,
            queries: { ...props.defaultOptions?.queries, gcTime: Number.POSITIVE_INFINITY },
        },
    }));
    return createElement(QueryClientProvider, { client: queryClient, children: props.children });
}
// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------
/**
 * Creates a fully-wired offline runtime in a single call.
 *
 * Tier 'cache-only' (Tier 1): persisted QueryClient only.
 * Reads survive page reloads and short network outages.
 * Use this as the default for most apps.
 *
 * Tier 'queue' (Tier 2): persisted QueryClient + OfflineMutationQueue.
 * Writes made while offline are queued and replayed on reconnect.
 * Only use this in apps where write durability during offline sessions matters.
 *
 * @example — template usage (Tier 1):
 * ```ts
 * // src/lib/offline.ts
 * import { createOfflineRuntime } from '@arki/offline/preset';
 * import { rpcClient } from './orpc/client';
 *
 * export const offline = createOfflineRuntime({
 *   tier: 'cache-only',
 *   appId: 'myapp',
 *   devtools: true,
 * });
 * ```
 *
 * @example — Tier 2 with mutation queue:
 * ```ts
 * export const offline = createOfflineRuntime({
 *   tier: 'queue',
 *   appId: 'shop',
 *   rpc: rpcClient,
 *   actorId: () => signedInUserId, // your session state; `null` signed out, `undefined` not known yet
 *   devtools: true,
 * });
 * ```
 *
 * Then wire the Provider in your root provider. Components read the client with `useQueryClient()`:
 * ```tsx
 * <offline.Provider>{children}</offline.Provider>
 * ```
 *
 * In the browser, `Provider` uses one persisted QueryClient (`offline.queryClient`). On the server
 * (SSR) this module serves every request, so `Provider` makes a fresh, unpersisted client for each
 * request instead, and `offline.queryClient` throws there.
 */
export function createOfflineRuntime(config) {
    const { appId, devtools = false, queryDefaults } = config;
    // Browser only: on the server one module-level client would be a cache shared by every request.
    const persisted = isServer
        ? undefined
        : createPersistedQueryClient({
            storageKey: `arki-offline-query:${appId}`,
            buster: config.buster,
            maxAge: config.maxAge,
            shouldPersistQuery: config.shouldPersistQuery,
            defaultOptions: queryDefaults,
        });
    // TanStack Query starts out online and learns otherwise only from an `offline` event, which a page
    // loaded while offline never fires: queries and loaders would then call a server they cannot reach.
    // Start from the browser's own flag. (React Native has none: `navigator.onLine` is undefined there.)
    if (!isServer && typeof navigator !== 'undefined' && navigator.onLine === false)
        onlineManager.setOnline(false);
    // Restore now, then save on every change (throttled by the persister). `persistQueryClient` catches a
    // failed or expired restore itself (it drops the stored entry), so `restored` never rejects.
    let restoreDone = persisted === undefined;
    const restored = persisted
        ? persistQueryClient({
            queryClient: persisted.queryClient,
            persister: persisted.persister,
            maxAge: persisted.maxAge,
            buster: persisted.buster,
            dehydrateOptions: persisted.dehydrateOptions,
        })[1].then(() => {
            restoreDone = true;
        })
        : Promise.resolve();
    /**
     * The browser provider. While the restore runs, `IsRestoringProvider` holds back the first fetches of
     * mounted queries, as TanStack's `PersistQueryClientProvider` does, so a query does not fetch what
     * the restore is about to put back.
     */
    function BrowserQueryClientProvider(props) {
        const [isRestoring, setIsRestoring] = useState(!restoreDone);
        useEffect(() => {
            let active = true;
            if (isRestoring)
                void restored.then(() => active && setIsRestoring(false));
            return () => {
                active = false;
            };
        }, [isRestoring]);
        return createElement(QueryClientProvider, {
            client: props.client,
            children: createElement(IsRestoringProvider, { value: isRestoring, children: props.children }),
        });
    }
    let queue;
    if (config.tier === 'queue') {
        queue = createOfflineMutationQueue({
            storageKey: `arki-offline-mutations:${appId}`,
            deadLetterStorageKey: `arki-offline-mutations-dead:${appId}`,
            rpc: config.rpc,
            actorId: config.actorId,
        });
    }
    function Provider({ client, children }) {
        let content = children;
        // Dev panel floats visually, but must stay inside the queue provider when
        // tier 'queue' is enabled so it can inspect queued/dead-lettered writes.
        if (devtools) {
            content = createElement(Fragment, null, content, createElement(OfflineDevPanel));
        }
        // Innermost: queue provider (only in tier 'queue')
        if (queue) {
            content = createElement(OfflineQueueProvider, { queue, children: content });
        }
        // Outer: the query client provider. On the server, the request's client, or a fresh one.
        if (!persisted) {
            if (client)
                return createElement(QueryClientProvider, { client, children: content });
            return createElement(RequestQueryClientProvider, { defaultOptions: queryDefaults, children: content });
        }
        return createElement(BrowserQueryClientProvider, { client: persisted.queryClient, children: content });
    }
    return {
        get queryClient() {
            if (!persisted)
                throw browserOnly('queryClient');
            return persisted.queryClient;
        },
        persistNow: () => (persisted ? persisted.persistNow() : Promise.reject(browserOnly('persistNow()'))),
        restored,
        queue,
        dispose: () => queue?.dispose(),
        Provider,
    };
}
//# sourceMappingURL=createOfflineRuntime.js.map