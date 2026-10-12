import { useEffect, useRef, useState } from "react";
import type { SetStateAction } from "react";
import { patientDrafts } from "./patientDrafts";
import type { PatientDraftName } from "./patientDraftStore";

export function usePatientDraft<T extends object>(uid: string, form: PatientDraftName, initial: T | (() => T)) {
  const epoch = patientDrafts.generation(uid);
  const scope = JSON.stringify([uid, form, epoch]);
  const seed = () => typeof initial === "function" ? (initial as () => T)() : initial;
  const [state, setState] = useState(() => ({ scope, value: patientDrafts.peek<T>(uid, form) || seed(), ready: !uid }));
  const current = useRef({ scope, value: state.value, revision: 0, ready: !uid });
  if (current.current.scope !== scope) current.current = { scope, value: patientDrafts.peek<T>(uid, form) || seed(), revision: 0, ready: !uid };
  if (state.scope === scope) { current.current.value = state.value; current.current.ready = state.ready; }
  const value = current.current.value;
  useEffect(() => {
    let live = true;
    const revision = current.current.revision;
    void patientDrafts.read<T>(uid, form).then(saved => {
      if (!live || current.current.scope !== scope || patientDrafts.generation(uid) !== epoch) return;
      const restored = current.current.revision === revision ? saved || current.current.value : current.current.value;
      current.current.value = restored;
      current.current.ready = true;
      setState({ scope, value: restored, ready: true });
    });
    return () => { live = false; };
  }, [scope]);
  function setValue(update: SetStateAction<T>) {
    if (current.current.scope !== scope || patientDrafts.generation(uid) !== epoch) return;
    const next = typeof update === "function" ? (update as (old: T) => T)(current.current.value) : update;
    if (next === current.current.value) return;
    current.current.value = next;
    current.current.revision += 1;
    setState({ scope, value: next, ready: current.current.ready });
    patientDrafts.save(uid, form, next, epoch);
  }
  function clearDraft(next: T, expected?: T) {
    if (current.current.scope !== scope || patientDrafts.generation(uid) !== epoch) return;
    // A successful save of an older snapshot must not erase text entered while
    // the network request was in flight.
    if (expected && current.current.value !== expected) return;
    current.current.value = next;
    current.current.revision += 1;
    current.current.ready = true;
    setState({ scope, value: next, ready: true });
    void patientDrafts.remove(uid, form);
  }
  return [value, setValue, clearDraft, state.scope === scope && state.ready] as const;
}
