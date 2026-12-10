import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { alertSettings } from '../app/day';

type SoundKind = 'routine' | 'appointment' | 'confirmation';

const sources = {
  routine: require('../../assets/sounds/routine.wav'),
  appointment: require('../../assets/sounds/appointment.wav'),
  confirmation: require('../../assets/sounds/done.wav'),
};

export async function playEventFeedback(kind: SoundKind) {
  await setAudioModeAsync({ playsInSilentMode: true });
  const player = createAudioPlayer(sources[kind]);
  const configured = alertSettings.volume[kind];
  player.volume = kind === 'appointment'
    ? Math.max(configured, alertSettings.minimumImportantVolume)
    : configured;
  player.play();
  if (kind === 'appointment') {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } else if (kind === 'confirmation') {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } else {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }
  const subscription = player.addListener('playbackStatusUpdate', (status) => {
    if (status.didJustFinish) {
      subscription.remove();
      player.remove();
    }
  });
}
