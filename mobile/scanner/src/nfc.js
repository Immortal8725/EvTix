import NfcManager, { NfcTech, Ndef } from "react-native-nfc-manager";

export async function initNfc() {
  const ok = await NfcManager.isSupported();
  if (ok) await NfcManager.start();
  return ok;
}

export async function readWristband() {
  await NfcManager.requestTechnology(NfcTech.Ndef);
  try {
    const tag = await NfcManager.getTag();
    const bytes = tag?.ndefMessage?.[0]?.payload;
    if (!bytes) return "";
    const text = Ndef.text.decodePayload(Uint8Array.from(bytes));
    return text.trim();
  } finally {
    NfcManager.cancelTechnologyRequest();
  }
}

/** Pre-registration desk: write NFC-VLATHABO1 onto an NTAG216. */
export async function writeWristband(uid) {
  await NfcManager.requestTechnology(NfcTech.Ndef);
  try {
    const bytes = Ndef.encodeMessage([Ndef.textRecord(uid)]);
    await NfcManager.ndefHandler.writeNdefMessage(bytes);
    return true;
  } finally {
    NfcManager.cancelTechnologyRequest();
  }
}
