package com.alphastar.pincrypto;

import java.security.GeneralSecurityException;
import java.util.Arrays;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/** Same bytes as the original JS verifier; never lowers its work factor. */
public final class PinDerivation {
  private PinDerivation() {}

  public static String derive(String pin, String saltHex) throws GeneralSecurityException {
    if (!pin.matches("[0-9]{6}") || !saltHex.matches("[a-f0-9]{64}")) {
      throw new IllegalArgumentException("Invalid PIN verification input.");
    }
    byte[] salt = new byte[32];
    for (int i = 0; i < salt.length; i++) {
      salt[i] = (byte) Integer.parseInt(saltHex.substring(i * 2, i * 2 + 2), 16);
    }
    char[] password = pin.toCharArray();
    PBEKeySpec spec = new PBEKeySpec(password, salt, 600_000, 256);
    byte[] derived = null;
    try {
      derived = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
      char[] hex = new char[64];
      char[] alphabet = "0123456789abcdef".toCharArray();
      for (int i = 0; i < derived.length; i++) {
        hex[i * 2] = alphabet[(derived[i] & 255) >>> 4];
        hex[i * 2 + 1] = alphabet[derived[i] & 15];
      }
      return new String(hex);
    } finally {
      spec.clearPassword();
      Arrays.fill(password, '\0');
      Arrays.fill(salt, (byte) 0);
      if (derived != null) Arrays.fill(derived, (byte) 0);
    }
  }
}
