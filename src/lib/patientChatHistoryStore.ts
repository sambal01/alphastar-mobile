type ChatStorage = {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

export function createPatientChatHistoryStore<T>(storage: ChatStorage, normalize: (value: unknown) => T | undefined) {
  const memory = new Map<string, T>();
  const pending = new Map<string, Promise<unknown>>();
  const epochs = new Map<string, number>();
  const failures = new Set<string>();
  const key = (uid: string) => `alphastar.patient-chat.v1.${uid.length}:${encodeURIComponent(uid)}`;
  const epoch = (uid: string) => epochs.get(uid) || 0;
  function ordered<R>(uid: string, task: () => Promise<R>) {
    const result = (pending.get(uid) || Promise.resolve()).catch(() => undefined).then(task);
    pending.set(uid, result);
    void result.finally(() => { if (pending.get(uid) === result) pending.delete(uid); }).catch(() => undefined);
    return result;
  }
  return {
    epoch,
    failed: (uid: string) => failures.has(uid),
    async read(uid: string) {
      if (!uid) return undefined;
      if (memory.has(uid)) return memory.get(uid);
      const generation = epoch(uid);
      return ordered(uid, async () => {
        if (generation !== epoch(uid)) return undefined;
        if (memory.has(uid)) return memory.get(uid);
        const raw = await storage.read(key(uid));
        if (generation !== epoch(uid)) return undefined;
        if (memory.has(uid)) return memory.get(uid);
        if (!raw) return undefined;
        const saved = JSON.parse(raw);
        const value = saved?.version === 1 && saved.uid === uid ? normalize(saved.value) : undefined;
        if (!value) throw Error("Saved chat could not be opened.");
        memory.set(uid, value); return value;
      });
    },
    save(uid: string, value: T, generation = epoch(uid)) {
      if (!uid || generation !== epoch(uid)) return Promise.resolve();
      const safe = normalize(value);
      if (!safe) return Promise.reject(Error("Chat could not be saved."));
      memory.set(uid, safe);
      return ordered(uid, async () => {
        if (generation !== epoch(uid) || memory.get(uid) !== safe) return;
        try {
          await storage.write(key(uid), JSON.stringify({ version: 1, uid, value: safe }));
          if (generation === epoch(uid)) failures.delete(uid);
        } catch (error) { if (generation === epoch(uid)) failures.add(uid); throw error; }
      });
    },
    clear(uid: string) {
      epochs.set(uid, epoch(uid) + 1); memory.delete(uid); failures.delete(uid);
      return ordered(uid, () => storage.remove(key(uid)));
    },
    async flush(uid: string) { await pending.get(uid); },
  };
}
