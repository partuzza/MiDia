import * as Location from 'expo-location';
import { sendLocationToCaregiver } from './caregiver';

export async function hasLocationPermission() {
  return (await Location.getForegroundPermissionsAsync()).granted;
}

export async function shareCurrentLocationInBackground() {
  try {
    if (!await hasLocationPermission()) return false;
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const coords = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    };
    const link = `https://maps.google.com/?q=${coords.latitude},${coords.longitude}`;
    await sendLocationToCaregiver(coords, link);
    return true;
  } catch {
    return false;
  }
}
