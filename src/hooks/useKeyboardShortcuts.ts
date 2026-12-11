import { useEffect } from 'react';

interface ShortcutHandlers {
  onOpenPalette: () => void;
  onToggleTerminal: () => void;
  onCloseAll: () => void;
}

export function useKeyboardShortcuts({
  onOpenPalette,
  onToggleTerminal,
  onCloseAll,
}: ShortcutHandlers) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenPalette();
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key === '`') {
        event.preventDefault();
        onToggleTerminal();
        return;
      }

      if (event.key === 'Escape') {
        onCloseAll();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onOpenPalette, onToggleTerminal, onCloseAll]);
}
