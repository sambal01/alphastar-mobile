"use strict";

function registrationPhoneError(value) {
  if (value == null || (typeof value === "string" && !value.trim())) {
    return "Phone number is required.";
  }
  if (typeof value !== "string" || !/^09\d{9}$/.test(value.trim())) {
    return "Enter an 11-digit mobile number starting with 09 (e.g. 09123456789).";
  }
  return "";
}

module.exports = { registrationPhoneError };
