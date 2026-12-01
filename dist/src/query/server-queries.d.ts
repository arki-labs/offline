import type { DehydratedState, QueryClient } from '@tanstack/react-query';
/**
 * The successful queries a server render loaded, as text for the router to ship with the HTML, or
 * `null` when there are none. Text, because the router serializes only values whose type it can prove
 * serializable (query data is `unknown` to it), and because the offline serializer keeps Temporal
 * values and dates exactly as the IndexedDB copy does.
 *
 * @example
 * dehydrate: () => ({ queries: serializeServerQueries(requestQueryClient) }),
 */
export declare function serializeServerQueries(client: QueryClient): string | null;
/**
 * Puts the queries a server render loaded into the browser's client before the first render reads
 * them. TanStack's `hydrate` keeps whichever copy is newer, so a stored copy restored from IndexedDB
 * never replaces the server's, in either order.
 *
 * Text that is not this format is a bug (a page from another version, a broken payload): it returns
 * the `parse` failure instead of filling the cache with it.
 *
 * @example
 * hydrate: ({ queries }) => queries && hydrateServerQueries(offline.queryClient, queries),
 */
export declare function hydrateServerQueries(client: QueryClient, text: string): DehydratedState | import("@arki/failure").Failure<"schema.async_required", undefined> | import("@arki/failure").Failure<"schema.invalid_input", {
    issues: readonly import("@standard-schema/spec").StandardSchemaV1.Issue[];
}> | import("@arki/failure").Failure<"schema.validator_defect", undefined>;
//# sourceMappingURL=server-queries.d.ts.map