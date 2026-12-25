// Check digit of a Portuguese NIF (RF-FIN-85; finance-receipt.json, `nif`). The same rules as the app
// (lib/domain/receipts/nif_validator.dart).

/** "Consumidor final": never an issuer. */
const FINAL_CONSUMER = '999999990';

const SHAPE = /^(?:[123568]|45|7[0124579]|9[0189])\d+$/;

export function isValidNif(nif: string): boolean {
  if (nif.length !== 9 || !SHAPE.test(nif)) return false;
  let sum = 0;
  for (let i = 0; i < 8; i += 1) sum += Number(nif[i]) * (9 - i);
  const rest = sum % 11;
  return Number(nif[8]) === (rest < 2 ? 0 : 11 - rest);
}

export function isIssuerNif(nif: string): boolean {
  return nif !== FINAL_CONSUMER && isValidNif(nif);
}
