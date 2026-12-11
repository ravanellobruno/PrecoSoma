import { File } from 'expo-file-system';

/**
 * Deletes a temporary file the app wrote (a price tag photo or a copy of it), so photos are not
 * kept on the device once read. Nothing happens if it is already gone or cannot be deleted.
 */
export function deleteTempFile(uri: string | null | undefined) {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Left in the app's cache, which only the app can read and the system clears when needed.
  }
}
