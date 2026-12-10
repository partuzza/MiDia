import * as Speech from 'expo-speech';

let reading = false;

export async function stopSpeech() {
  await Speech.stop();
  reading = false;
}

export async function toggleSpeech(text: string): Promise<'started' | 'stopped'> {
  if (reading || await Speech.isSpeakingAsync()) {
    await stopSpeech();
    return 'stopped';
  }
  reading = true;
  Speech.speak(text, {
    language: 'es-ES',
    rate: 0.82,
    pitch: 1,
    onDone: () => { reading = false; },
    onStopped: () => { reading = false; },
    onError: () => { reading = false; },
  });
  return 'started';
}

export function speakConfirmation(text: string) {
  Speech.stop();
  reading = false;
  Speech.speak(text, { language: 'es-ES', rate: 0.84, pitch: 1 });
}
