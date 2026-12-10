import { useEffect } from 'react';

interface ShortcutHandlers {
  onOpenPalette: () => void;
  onCloseAll: () => void;
}

export function useKeyboardShortcuts({ onOpenPalette, onCloseAll }: ShortcutHandlers) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenPalette();
        return;
      }

      if (event.key === 'Escape') {
        onCloseAll();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onOpenPalette, onCloseAll]);
}
