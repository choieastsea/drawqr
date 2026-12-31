import type { DataPlan } from "../../src/qr/encode.js";

/** Fills the free region with the pad bytes the standard prescribes. */
export function standardPadding(plan: DataPlan): Uint8Array {
  const data = plan.codewords.slice();
  for (let i = plan.freeFromBit / 8, pad = 0xec; i < data.length; i++, pad ^= 0xec ^ 0x11) {
    data[i] = pad;
  }
  return data;
}
