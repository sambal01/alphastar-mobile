// Device app lock, not a replacement for Firebase authentication.
export const PIN_IDLE_MS = 10 * 60 * 1000;
export const PIN_ITERATIONS = 600_000;
type PinRecord = { version: 1; salt: string; hash: string; failures: number; blockedUntil: number };
type Dependencies = {
  read: (key: string) => Promise<string | null>;
  write: (key: string, value: string) => Promise<void>;
  derive: (pin: string, salt: string) => Promise<string>;
  random: () => Promise<string>;
  now?: () => number;
};

export function pinNeedsLock(lastActivity: number, now: number) {
  return now < lastActivity || now - lastActivity >= PIN_IDLE_MS;
}

export function shouldRequirePinOnResume(lastActivity: number | null, now: number) {
  return typeof lastActivity !== "number" || !Number.isSafeInteger(lastActivity) || pinNeedsLock(lastActivity, now);
}

export function createPinVault(deps: Dependencies) {
  const now = deps.now || Date.now;
  // Serialize checks so rapid taps cannot race the persisted attempt counter.
  let queue: Promise<unknown> = Promise.resolve();
  function serialized<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.then(task);
    queue = result.catch(() => undefined);
    return result;
  }
  function key(uid: string) {
    if (!uid) throw new Error("Please sign in again before setting up your PIN.");
    return `alphastar.pin.v1.${Array.from(uid).map(c => c.codePointAt(0)!.toString(16)).join('-')}`;
  }
  async function read(uid: string): Promise<PinRecord | null> {
    const value = await deps.read(key(uid));
    if (value === null) return null;
    let record: PinRecord;
    try { record = JSON.parse(value); }
    catch { throw new Error("Your saved PIN could not be read. Use Forgot PIN to sign in again and reset it."); }
    if (!record || record.version !== 1 || !/^[a-f0-9]{64}$/.test(record.salt) ||
      !/^[a-f0-9]{64}$/.test(record.hash) || !Number.isInteger(record.failures) ||
      record.failures < 0 || !Number.isFinite(record.blockedUntil) || record.blockedUntil < 0) {
      throw new Error("Your saved PIN could not be read. Use Forgot PIN to sign in again and reset it.");
    }
    return record;
  }
  return {
    async has(uid: string) { return Boolean(await read(uid)); },
    // Call only after fresh password/Google authentication or verified signup.
    set(uid: string, pin: string) {
      return serialized(async () => {
        if (!/^\d{6}$/.test(pin)) throw new Error("Choose a 6-digit PIN.");
        const salt = await deps.random();
        const hash = await deps.derive(pin, salt);
        await deps.write(key(uid), JSON.stringify({ version: 1, salt, hash, failures: 0, blockedUntil: 0 }));
      });
    },
    verify(uid: string, pin: string) {
      return serialized(async () => {
        const record = await read(uid);
        if (!record) throw new Error("Your saved PIN is missing on this device. Use Forgot PIN to verify your email and restore PIN access.");
        if (record.failures >= 10) throw new Error("Too many incorrect attempts. Use Forgot PIN to sign in again.");
        if (record.blockedUntil > now()) {
          throw new Error(`Please wait ${Math.ceil((record.blockedUntil - now()) / 1000)} seconds before trying again.`);
        }
        if (!/^\d{6}$/.test(pin)) throw new Error("Enter all 6 digits of your PIN.");
        const actual = await deps.derive(pin, record.salt);
        let difference = actual.length ^ record.hash.length;
        for (let i = 0; i < record.hash.length; i++) difference |= actual.charCodeAt(i) ^ record.hash.charCodeAt(i);
        if (difference === 0) {
          // A normal successful unlock has nothing to persist. Avoid an
          // unnecessary Keychain/Keystore round-trip on every correct PIN;
          // only clear persisted lockout state after a prior failed attempt.
          if (record.failures !== 0 || record.blockedUntil !== 0) {
            await deps.write(key(uid), JSON.stringify({ ...record, failures: 0, blockedUntil: 0 }));
          }
          return;
        }
        const failures = record.failures + 1;
        const blockedUntil = failures >= 5 ? now() + Math.min(15 * 60_000, 30_000 * 2 ** (failures - 5)) : 0;
        await deps.write(key(uid), JSON.stringify({ ...record, failures, blockedUntil }));
        throw new Error(failures >= 10 ? "Too many incorrect attempts. Use Forgot PIN to sign in again."
          : failures >= 5 ? "Incorrect PIN. Please wait before trying again, or use Forgot PIN."
            : "Incorrect PIN. Please try again.");
      });
    },
  };
}
