package com.alphastar.pincrypto

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AlphastarPinCryptoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AlphastarPinCrypto")
    // Expo dispatches AsyncFunction off the JS/UI thread by default.
    AsyncFunction("derivePin") { pin: String, saltHex: String ->
      PinDerivation.derive(pin, saltHex)
    }
  }
}
