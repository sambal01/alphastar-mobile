import AsyncStorage from "@react-native-async-storage/async-storage";
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { createPatientDraftStore } from "./patientDraftStore";

const KEY = "alphastar.patient-drafts.aes.v1";
let encryptionKey: Promise<AESEncryptionKey> | undefined;
function getKey(create = false) {
  if (!encryptionKey) {
    encryptionKey = (async () => {
      const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
      const saved = await SecureStore.getItemAsync(KEY, options);
      if (saved) return AESEncryptionKey.import(saved, "hex");
      // Never replace a missing key while encrypted patient data still exists.
      if (!create || (await AsyncStorage.getAllKeys()).some(key => key.startsWith("alphastar.patient-draft.v1.") || key.startsWith("alphastar.patient-chat.v1."))) {
        throw Error("Saved patient data needs its original device encryption key.");
      }
      const created = await AESEncryptionKey.generate();
      await SecureStore.setItemAsync(KEY, await created.encoded("hex"), options);
      return created;
    })().catch(error => { encryptionKey = undefined; throw error; });
  }
  return encryptionKey;
}

function encryptedBytes(value: string) {
  if (!value || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw Error("Saved patient data is not valid encrypted data.");
  }
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const length = value.length - (value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0);
  const bytes = new Uint8Array(Math.floor(length * 6 / 8));
  let buffer = 0, bits = 0, index = 0;
  for (let i = 0; i < length; i++) {
    buffer = (buffer << 6) | alphabet.indexOf(value[i]); bits += 6;
    if (bits >= 8) { bits -= 8; bytes[index++] = (buffer >>> bits) & 255; }
  }
  return bytes;
}

// Never fall back to plaintext PII in AsyncStorage/localStorage. On web or a
// device storage failure, the store retains drafts in memory for this session.
export const encryptedPatientStorage = {
  async read(key: string) {
    if (Platform.OS === "web") return null;
    const encrypted = await AsyncStorage.getItem(key);
    if (!encrypted) return null;
    // SDK 57's Android fromCombined binding accepts Uint8Array, not base64 text.
    const bytes = await aesDecryptAsync(AESSealedData.fromCombined(encryptedBytes(encrypted)), await getKey(), {
      additionalData: new TextEncoder().encode(key),
    });
    return new TextDecoder().decode(bytes);
  },
  async write(key: string, value: string) {
    if (Platform.OS === "web") return;
    const sealed = await aesEncryptAsync(new TextEncoder().encode(value), await getKey(true), {
      additionalData: new TextEncoder().encode(key),
    });
    await AsyncStorage.setItem(key, await sealed.combined("base64"));
  },
  async remove(key: string) { if (Platform.OS !== "web") await AsyncStorage.removeItem(key); },
  async keys() { return Platform.OS === "web" ? [] : AsyncStorage.getAllKeys(); },
};
export const patientDrafts = createPatientDraftStore(encryptedPatientStorage);
