import { useEffect, useRef, useState } from "react";
import { readCache, writeCache } from "./cache";

// A feature notice, not an authenticator status or security proof. Preserve the
// device key and also accept the patient's saved profile acknowledgment.
// Store only a boolean, scoped to the patient; never persist setup keys/codes.
const noticeKey = (uid: string) => `alphastar-mobile:authenticator-notice:v1:${encodeURIComponent(uid)}`;

export function useAuthenticatorNotice(uid?: string, savedSeen = false, ready = true) {
  const [notice, setNotice] = useState({ uid, loaded: false, seen: false });
  const currentUid = useRef(uid);
  const seenPatients = useRef(new Set<string>());
  currentUid.current = uid;

  useEffect(() => {
    let active = true;
    if (uid) {
      void readCache<boolean>(noticeKey(uid)).then(saved => {
        if (!active || currentUid.current !== uid) return;
        setNotice({ uid, loaded: true, seen: saved === true || seenPatients.current.has(uid) });
      }).catch(() => {
        if (active && currentUid.current === uid) setNotice({ uid, loaded: true, seen: seenPatients.current.has(uid) });
      });
    }
    return () => { active = false; };
  }, [uid]);

  useEffect(() => {
    if (!uid || savedSeen !== true) return;
    seenPatients.current.add(uid);
    setNotice({ uid, loaded: true, seen: true });
    void writeCache(noticeKey(uid), true).catch(() => undefined);
  }, [uid, savedSeen]);

  function markSeen() {
    if (!uid || currentUid.current !== uid) return;
    seenPatients.current.add(uid);
    setNotice({ uid, loaded: true, seen: true });
    void writeCache(noticeKey(uid), true).catch(() => undefined);
  }

  return {
    hasUnread: Boolean(ready && savedSeen !== true && uid && notice.uid === uid && notice.loaded && !notice.seen && !seenPatients.current.has(uid)),
    markSeen,
  };
}
