let openRef: (() => void) | null = null;

/** Called by the global voice overlay once it mounts. */
export const registerVoiceAssistant = (open: () => void) => {
  openRef = open;
  return () => {
    if (openRef === open) openRef = null;
  };
};

/** Open the voice pill from anywhere in the app. */
export const openVoiceAssistant = () => {
  openRef?.();
};
