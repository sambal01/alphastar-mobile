import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { PIN_ITERATIONS } from "./pinVault";

const native = requireOptionalNativeModule<{ derivePin: (pin: string, salt: string) => Promise<string> }>("AlphastarPinCrypto");

export async function derivePatientPin(pin: string, salt: string): Promise<string> {
  // Installed APKs use the platform crypto provider on a background thread.
  // The exact same KDF preserves all existing PIN verifiers without migration.
  // Android's SHA-256 PBKDF2 provider is available from API 26 onward.
  const supported = Platform.OS !== "android" || Number(Platform.Version) >= 26;
  if (native && supported) {
    const result = await native.derivePin(pin, salt);
    if (!/^[a-f0-9]{64}$/.test(result)) throw new Error("Unable to check your PIN. Please try again.");
    return result;
  }
  // Expo Go/older development clients: compatibility only, not a silent retry
  // after a native error (which would cause another long hashing operation).
  return bytesToHex(await pbkdf2Async(sha256, utf8ToBytes(pin), hexToBytes(salt), {
    c: PIN_ITERATIONS, dkLen: 32, asyncTick: 8,
  }));
}
