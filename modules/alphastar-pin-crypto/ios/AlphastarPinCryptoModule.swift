import ExpoModulesCore
import CommonCrypto

public class AlphastarPinCryptoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AlphastarPinCrypto")
    AsyncFunction("derivePin") { (pin: String, saltHex: String) -> String in
      guard pin.utf8.count == 6, pin.utf8.allSatisfy({ $0 >= 48 && $0 <= 57 }),
            saltHex.utf8.count == 64,
            saltHex.utf8.allSatisfy({ ($0 >= 48 && $0 <= 57) || ($0 >= 97 && $0 <= 102) }) else {
        throw NSError(domain: "AlphastarPinCrypto", code: 1,
          userInfo: [NSLocalizedDescriptionKey: "Invalid PIN verification input."])
      }
      let chars = Array(saltHex)
      var salt = stride(from: 0, to: 64, by: 2).map { UInt8(String(chars[$0...($0 + 1)]), radix: 16)! }
      var result = [UInt8](repeating: 0, count: 32)
      defer {
        for i in salt.indices { salt[i] = 0 }
        for i in result.indices { result[i] = 0 }
      }
      let status = pin.withCString { password in
        salt.withUnsafeBufferPointer { saltBytes in
          result.withUnsafeMutableBufferPointer { output in
            CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), password, 6,
              saltBytes.baseAddress, 32, CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
              600_000, output.baseAddress, 32)
          }
        }
      }
      guard status == kCCSuccess else {
        throw NSError(domain: "AlphastarPinCrypto", code: 2,
          userInfo: [NSLocalizedDescriptionKey: "Unable to check your PIN. Please try again."])
      }
      return result.map { String(format: "%02x", $0) }.joined()
    }
  }
}
