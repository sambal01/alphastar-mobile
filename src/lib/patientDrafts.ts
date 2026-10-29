import AsyncStorage from "@react-native-async-storage/async-storage";
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { createPatientDraftStore } from "./patientDraftStore";

const KEY = "alphastar.patient-drafts.aes.v1";
let encryptionKey: Promise<AESEncryptionKey> | undefined;
function getKey() {
  if (!encryptionKey) {
    encryptionKey = (async () => {
      const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
      const saved = await SecureStore.getItemAsync(KEY, options);
      if (saved) return AESEncryptionKey.import(saved, "hex");
      const created = await AESEncryptionKey.generate();
      await SecureStore.setItemAsync(KEY, await created.encoded("hex"), options);
      return created;
    })().catch(error => { encryptionKey = undefined; throw error; });
  }
  return encryptionKey;
}

// Never fall back to plaintext PII in AsyncStorage/localStorage. On web or a
// device storage failure, the store retains drafts in memory for this session.
export const encryptedPatientStorage = {
  async read(key: string) {
    if (Platform.OS === "web") return null;
    const encrypted = await AsyncStorage.getItem(key);
    if (!encrypted) return null;
    const bytes = await aesDecryptAsync(AESSealedData.fromCombined(encrypted), await getKey(), {
      additionalData: new TextEncoder().encode(key),
    });
    return new TextDecoder().decode(bytes);
  },
  async write(key: string, value: string) {
    if (Platform.OS === "web") return;
    const sealed = await aesEncryptAsync(new TextEncoder().encode(value), await getKey(), {
      additionalData: new TextEncoder().encode(key),
    });
    await AsyncStorage.setItem(key, await sealed.combined("base64"));
  },
  async remove(key: string) { if (Platform.OS !== "web") await AsyncStorage.removeItem(key); },
  async keys() { return Platform.OS === "web" ? [] : AsyncStorage.getAllKeys(); },
};
export const patientDrafts = createPatientDraftStore(encryptedPatientStorage);
