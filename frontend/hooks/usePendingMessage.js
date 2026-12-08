import { useEffect, useState } from 'react';

export default function usePendingMessage(pending, message) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setSlow(true), 5000);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [pending]);

  if (!pending) return null;
  return slow ? 'Waking up the server, this can take a moment…' : message;
}
