// Registration uses the local Philippine mobile format. This checks the
// format only; it does not verify ownership or whether a number is active.
export function registrationPhoneError(value: string): string {
  const phone = value.trim();
  if (!phone) return "Phone number is required.";
  if (!/^09\d{9}$/.test(phone)) {
    return "Enter an 11-digit mobile number starting with 09 (e.g. 09123456789).";
  }
  return "";
}
