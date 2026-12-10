// Drafts are local, not submitted records. Only the form explicitly saved by
// the patient may be sent to the clinic. Storage adapters must encrypt at rest.
type Storage = {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<readonly string[]>;
};
const PREFIX = "alphastar.patient-draft.v1.";
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
export type PatientDraftName = "booking" | "profile" | "smpe" | "mape" | "navigation" | `reschedule.${string}`;

export function createPatientDraftStore(storage: Storage, now = Date.now) {
  const memory = new Map<string, unknown>();
  const generations = new Map<string, number>();
  let queue: Promise<unknown> = Promise.resolve();
  // Length-prefix the UID so clearing "patient" cannot match "patient.one".
  const prefix = (uid: string) => `${PREFIX}${uid.length}:${encodeURIComponent(uid)}.`;
  const key = (uid: string, form: PatientDraftName) => prefix(uid) + encodeURIComponent(form);
  function ordered<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.catch(() => undefined).then(task);
    queue = result.catch(() => undefined);
    return result;
  }
  const generation = (uid: string) => generations.get(uid) || 0;
  return {
    generation,
    peek<T>(uid: string, form: PatientDraftName): T | undefined {
      return uid ? memory.get(key(uid, form)) as T | undefined : undefined;
    },
    async read<T>(uid: string, form: PatientDraftName): Promise<T | undefined> {
      if (!uid) return undefined;
      const entryKey = key(uid, form);
      const epoch = generation(uid);
      if (memory.has(entryKey)) return memory.get(entryKey) as T;
      return ordered(async () => {
        if (epoch !== generation(uid)) return undefined;
        if (memory.has(entryKey)) return memory.get(entryKey) as T;
        try {
          const raw = await storage.read(entryKey);
          if (epoch !== generation(uid)) return undefined;
          // A keystroke can arrive while disk is being decrypted. It wins.
          if (memory.has(entryKey)) return memory.get(entryKey) as T;
          if (!raw) return undefined;
          const saved = JSON.parse(raw);
          if (saved?.version !== 1 || saved.uid !== uid || saved.form !== form ||
              !Number.isSafeInteger(saved.savedAt) || now() < saved.savedAt ||
              now() - saved.savedAt >= MAX_AGE || !saved.value || typeof saved.value !== "object") {
            await storage.remove(entryKey);
            return undefined;
          }
          memory.set(entryKey, saved.value);
          return saved.value as T;
        } catch {
          // Unreadable encrypted storage must never blank the live form.
          return memory.get(entryKey) as T | undefined;
        }
      });
    },
    save<T>(uid: string, form: PatientDraftName, value: T, epoch = generation(uid)) {
      if (!uid || epoch !== generation(uid)) return;
      const entryKey = key(uid, form);
      memory.set(entryKey, value);
      void ordered(async () => {
        if (epoch !== generation(uid) || memory.get(entryKey) !== value) return;
        await storage.write(entryKey, JSON.stringify({ version: 1, uid, form, savedAt: now(), value }));
      }).catch(() => undefined);
    },
    persist<T>(uid: string, form: PatientDraftName, value: T, epoch = generation(uid)) {
      if (!uid || epoch !== generation(uid)) return Promise.reject(Error("Your account changed. Please reopen the form."));
      const entryKey = key(uid, form);
      memory.set(entryKey, value);
      // Unlike background autosave, an explicit Save draft reports disk/encryption errors.
      return ordered(async () => {
        if (epoch !== generation(uid) || memory.get(entryKey) !== value) throw Error("The draft changed. Please try saving again.");
        await storage.write(entryKey, JSON.stringify({ version: 1, uid, form, savedAt: now(), value }));
        if (epoch !== generation(uid)) throw Error("Your account changed. Please reopen the form.");
      });
    },
    remove(uid: string, form: PatientDraftName) {
      const entryKey = key(uid, form);
      // Block a disk read already in flight from resurrecting a submitted draft.
      memory.set(entryKey, undefined);
      return ordered(() => storage.remove(entryKey)).catch(() => undefined);
    },
    clearAccount(uid: string) {
      if (!uid) return Promise.resolve();
      generations.set(uid, generation(uid) + 1);
      const accountPrefix = prefix(uid);
      for (const entryKey of memory.keys()) if (entryKey.startsWith(accountPrefix)) memory.delete(entryKey);
      return ordered(async () => {
        const keys = await storage.keys();
        await Promise.all(keys.filter(entryKey => entryKey.startsWith(accountPrefix)).map(entryKey => storage.remove(entryKey)));
      }).catch(() => undefined);
    },
    async flush() { await queue; },
  };
}
