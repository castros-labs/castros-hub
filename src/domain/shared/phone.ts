const PORTUGUESE = /^[239]\d{8}$/;
const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * A phone number as people write it → E.164, or undefined when it is not clear which number it is (RF-TECH-01). Nine
 * digits are a Portuguese number; any other needs its country code. Vector: `phone-numbers.json`.
 */
export function normalizePhone(text: string): string | undefined {
  const digits = text.replace(/[\s().-]/g, '').replace(/^00/, '+');
  const phone = PORTUGUESE.test(digits) ? `+351${digits}` : digits;
  return E164.test(phone) ? phone : undefined;
}
