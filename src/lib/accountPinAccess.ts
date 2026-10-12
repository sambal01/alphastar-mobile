import type { Session } from "./api";

type Dependencies = {
  status: (session: Session) => Promise<{ configured: boolean }>;
  create: (session: Session, pin: string) => Promise<void>;
  verify: (session: Session, pin: string) => Promise<void>;
  reset: (session: Session, pin: string, token: string) => Promise<void>;
  local: { verify: (uid: string, pin: string) => Promise<void>; set: (uid: string, pin: string) => Promise<void> };
};

// The backend is authoritative. Device storage is only a migration aid/cache,
// never an offline fallback that could accept an old PIN after a remote reset.
export function createAccountPinAccess(deps: Dependencies) {
  return {
    async unlock(session: Session, pin: string) {
      const state = await deps.status(session);
      if (state.configured) {
        await deps.verify(session, pin);
      } else {
        // A returning patient cannot silently choose a replacement PIN.
        // Migrate the existing PIN only after the old device verifies it.
        await deps.local.verify(session.uid, pin);
        await deps.create(session, pin);
      }
      await deps.local.set(session.uid, pin);
    },
    async enroll(session: Session, pin: string) {
      const state = await deps.status(session);
      // Retrying after a storage/transport failure must not replace a PIN.
      if (state.configured) await deps.verify(session, pin);
      else await deps.create(session, pin);
      await deps.local.set(session.uid, pin);
    },
    async recover(session: Session, pin: string, token: string) {
      if (!token) throw new Error("Account PIN recovery needs a backend update. Please contact the clinic.");
      try { await deps.reset(session, pin, token); }
      catch (cause) {
        // A successful reset may have consumed the grant before the response
        // or local storage failed. Prove the current PIN; never reset again.
        if ((cause as { code?: string })?.code !== "PATIENT_PIN_RESET_REQUIRED") throw cause;
        await deps.verify(session, pin);
      }
      await deps.local.set(session.uid, pin);
    },
  };
}
