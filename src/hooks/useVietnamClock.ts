import { useEffect, useState } from 'react';

function formatVietnamTime(): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return '--:--';
  }
}

export function useVietnamClock(): string {
  const [time, setTime] = useState<string>(formatVietnamTime);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTime(formatVietnamTime());
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  return time;
}
