import { deleteAsync } from 'expo-file-system/legacy';

/** Best effort: camera files are disposable once the estimate is parsed. */
export const discardPhoto = (uri: string | null | undefined): void => {
  if (!uri) return;
  void deleteAsync(uri, { idempotent: true }).catch(() => undefined);
};
