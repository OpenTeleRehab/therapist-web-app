const CustomPhoneNumber = (dialCode, phoneNumber) => {
  const phoneNumberOnly = phoneNumber?.replace(dialCode, '');

  return dialCode ? `(+${dialCode})-` + phoneNumberOnly : phoneNumber;
};

// Drops the 0 of a national number typed after the dial code: 855 012 345 678 is 855 12 345 678.
export const normalizePhone = (phone, dialCode) => {
  if (!phone || !dialCode || !phone.startsWith(dialCode)) {
    return phone;
  }

  const nationalNumber = phone.slice(dialCode.length);
  return nationalNumber.startsWith('0') ? dialCode + nationalNumber.slice(1) : phone;
};

export default CustomPhoneNumber;
