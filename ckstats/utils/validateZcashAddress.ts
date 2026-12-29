import ecc from '@bitcoinerlab/secp256k1';
import * as bitcoin from 'bitcoinjs-lib';

bitcoin.initEccLib(ecc);

const ZCASH_TADDR_REGEX = /^t[13][1-9A-HJ-NP-Za-km-z]{33}$/;

export function validateBitcoinAddress(address: string): boolean {
  if (typeof address !== 'string' || address.length === 0) return false;
  if (ZCASH_TADDR_REGEX.test(address)) return true;

  try {
    bitcoin.address.toOutputScript(address, bitcoin.networks.bitcoin);
    return true;
  } catch {}
  try {
    bitcoin.address.toOutputScript(address, bitcoin.networks.testnet);
    return true;
  } catch {}
  return false;
}
export const validateZcashAddress = validateBitcoinAddress;
