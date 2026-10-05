import com.alphastar.pincrypto.PinDerivation;

public class PinDerivationCheck {
  public static void main(String[] args) throws Exception {
    String salt = "00".repeat(32);
    long start = System.nanoTime();
    System.out.println(PinDerivation.derive("012345", salt));
    System.out.println((System.nanoTime() - start) / 1_000_000);
    for (String invalid : new String[] {"", "12345", "1234567", "abcdef", "１２３４５６"}) {
      try { PinDerivation.derive(invalid, salt); throw new AssertionError("Invalid PIN accepted"); }
      catch (IllegalArgumentException expected) {}
    }
    for (String invalid : new String[] {"", "00", "z".repeat(64)}) {
      try { PinDerivation.derive("012345", invalid); throw new AssertionError("Invalid salt accepted"); }
      catch (IllegalArgumentException expected) {}
    }
  }
}
