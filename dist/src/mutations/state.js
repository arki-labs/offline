import { get, set, update } from 'idb-keyval';
import { QueueStorageCorrupt, QueueStorageUnavailable, QueuePersistenceUnconfirmed, QueueEncodingFailure } from './failures.js';
import { observeQueue } from './telemetry.js';
import { offlineSerializer } from '../serializer.js';
// Internal: the storage and the dead-letter store read and write through these. They live apart from
// `storage.ts` so `./mutations` names no Zod type (`TYPES_E001`).
/** Turns the stored text back into a value: the empty value when nothing is stored, a failure when the bytes are not this format. */
function decodeOfflineState(raw, schema, empty) {
    if (raw === undefined)
        return { value: empty };
    try {
        if (typeof raw !== 'string')
            return { failure: QueueStorageCorrupt() };
        const parsed = offlineSerializer.parse(raw);
        const result = schema.safeParse(parsed);
        return result.success ? { value: result.data } : { failure: QueueStorageCorrupt({ cause: result.error }) };
    }
    catch (error) {
        return { failure: QueueStorageCorrupt({ cause: error }) };
    }
}
/** Persistence decode boundary shared by the queue and dead-letter store. */
export async function readOfflineState(storageKey, schema, empty) {
    return observeQueue('offline.storage.read', async () => {
        let raw;
        try {
            raw = await get(storageKey);
        }
        catch (error) {
            return QueueStorageUnavailable({ cause: error });
        }
        const decoded = decodeOfflineState(raw, schema, empty);
        return 'failure' in decoded ? decoded.failure : decoded.value;
    });
}
/**
 * Reads, changes and writes the stored value in ONE IndexedDB transaction. Two tabs that change the
 * queue at the same moment then both keep their change; a separate read and write would let the later
 * write drop the other tab's entry. Stored bytes that do not decode are left exactly as they are.
 */
export async function updateOfflineState(storageKey, schema, empty, change) {
    return observeQueue('offline.storage.update', async () => {
        // The updater runs inside the transaction and must stay synchronous; it reports here.
        const outcome = {};
        // No IndexedDB at all (React Native, a server render): nothing was written, as a read reports.
        if (typeof indexedDB === 'undefined')
            return QueueStorageUnavailable();
        try {
            await update(storageKey, raw => {
                const current = decodeOfflineState(raw, schema, empty);
                if ('failure' in current) {
                    outcome.failure = current.failure;
                    return raw;
                }
                const next = schema.safeParse(change(current.value));
                if (!next.success) {
                    outcome.failure = QueueEncodingFailure({ cause: next.error });
                    return raw;
                }
                try {
                    return offlineSerializer.stringify(next.data);
                }
                catch (error) {
                    outcome.failure = QueueEncodingFailure({ cause: error });
                    return raw;
                }
            });
        }
        catch (error) {
            return QueuePersistenceUnconfirmed({ cause: error });
        }
        return outcome.failure;
    });
}
export async function writeOfflineState(storageKey, value, schema) {
    return observeQueue('offline.storage.write', async () => {
        const parsed = schema.safeParse(value);
        if (!parsed.success)
            return QueueEncodingFailure({ cause: parsed.error });
        let encoded;
        try {
            encoded = offlineSerializer.stringify(parsed.data);
        }
        catch (error) {
            return QueueEncodingFailure({ cause: error });
        }
        try {
            await set(storageKey, encoded);
        }
        catch (error) {
            return QueuePersistenceUnconfirmed({ cause: error });
        }
        return;
    });
}
//# sourceMappingURL=state.js.map