import type { z } from '@arki/contracts';
import type { QueueStorageFailure } from './failures.js';
/** Persistence decode boundary shared by the queue and dead-letter store. */
export declare function readOfflineState<Schema extends z.ZodType>(storageKey: string, schema: Schema, empty: z.output<Schema>): Promise<z.output<Schema> | QueueStorageFailure>;
/**
 * Reads, changes and writes the stored value in ONE IndexedDB transaction. Two tabs that change the
 * queue at the same moment then both keep their change; a separate read and write would let the later
 * write drop the other tab's entry. Stored bytes that do not decode are left exactly as they are.
 */
export declare function updateOfflineState<Schema extends z.ZodType>(storageKey: string, schema: Schema, empty: z.output<Schema>, change: (current: z.output<Schema>) => z.output<Schema>): Promise<void | QueueStorageFailure>;
export declare function writeOfflineState(storageKey: string, value: unknown, schema: z.ZodType): Promise<void | QueueStorageFailure>;
//# sourceMappingURL=state.d.ts.map