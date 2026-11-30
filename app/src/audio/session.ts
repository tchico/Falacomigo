// The audio session (iOS): play through the speaker, even in silent mode, and allow the microphone.
// expo-audio's microphone stream switches the iPad to record-only "measurement" mode and leaves it there,
// which mutes Gui, the clips and the music, so the microphone hands the session back after every turn.
import { setAudioModeAsync, type AudioMode } from 'expo-audio';

const PLAY_AND_RECORD: Partial<AudioMode> = { playsInSilentMode: true, allowsRecording: true, interruptionMode: 'duckOthers' };

export async function setPlayAndRecord(): Promise<void> {
  await setAudioModeAsync(PLAY_AND_RECORD).catch(() => {});
}

/** Puts the session back after the microphone stream has had it. */
export async function restoreAfterMic(): Promise<void> {
  // A mode with no options is the only one expo-audio applies with the default mode, which clears
  // "measurement". The real mode then keeps it, as it only changes the category and its options.
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, interruptionMode: 'doNotMix' }).catch(() => {});
  await setPlayAndRecord();
}
