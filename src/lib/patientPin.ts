import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { bytesToHex } from "@noble/hashes/utils.js";
import { createPinVault } from "./pinVault";
import { derivePatientPin } from "./derivePatientPin";

export const privateStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export const patientPin = createPinVault({
  read: key => SecureStore.getItemAsync(key, privateStoreOptions),
  write: (key, value) => SecureStore.setItemAsync(key, value, privateStoreOptions),
  random: async () => bytesToHex(await Crypto.getRandomBytesAsync(32)),
  derive: derivePatientPin,
});
