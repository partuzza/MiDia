import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import type { Contact } from '../app/day';
import { speakConfirmation } from './speech';

export type CallResult = { started: true } | { started: false; phone: string };

/**
 * Único punto de salida para llamadas. Se podrá sustituir por una integración
 * nativa específica sin modificar las pantallas.
 */
export async function makeCall(contact: Pick<Contact, 'name' | 'phone'>, sos = false): Promise<CallResult> {
  const spokenName = sos ? 'tu hija' : contact.name;
  speakConfirmation(`Llamando a ${spokenName}`);
  await Haptics.impactAsync(sos ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light);
  try {
    const url = `tel:${contact.phone.replace(/\s/g, '')}`;
    if (!contact.phone || !await Linking.canOpenURL(url)) {
      return { started: false, phone: contact.phone };
    }
    await Linking.openURL(url);
    return { started: true };
  } catch {
    return { started: false, phone: contact.phone };
  }
}
