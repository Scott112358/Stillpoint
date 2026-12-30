// Keep large local saves out of the small, synchronous localStorage quota.
// Store the slot description alongside its JSON in the same transaction so
// listing four old villages never has to read four full sets of memories.
const STORE = 'saves';
function transact(mode, work) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('stillpoint.village.slots', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      let tx;
      try {
        tx = db.transaction(STORE, mode);
        const result = work(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(result?.result);
        tx.onabort = () => reject(tx.error || new Error('Slot transaction aborted'));
      } catch (e) {
        // A synchronous error on the second put must roll back the first,
        // otherwise the preview can describe a different game to the data.
        try { tx?.abort(); } catch {}
        reject(e);
      }
      finally { db.close(); }
    };
  });
}

export const browserSlots = {
  list: () => transact('readonly', store => store.getAll(IDBKeyRange.bound('meta:', 'meta:~'))),
  read: slot => transact('readonly', store => store.get('data:' + slot)),
  write: (slot, meta, json) => transact('readwrite', store => {
    store.put(meta, 'meta:' + slot);
    store.put(json, 'data:' + slot);
  }),
  remove: slot => transact('readwrite', store => {
    store.delete('meta:' + slot);
    store.delete('data:' + slot);
  })
};
