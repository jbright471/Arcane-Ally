import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from './ui/button';

export function useManualCopy(scope: unknown) {
  const [text, setText] = useState('');
  const attempt = useRef(0);
  useEffect(() => {
    setText('');
    return () => { attempt.current++; };
  }, [scope]);
  async function copy(value: string) {
    const id = ++attempt.current;
    setText('');
    try {
      await navigator.clipboard.writeText(value);
      if (id === attempt.current) toast.success('Copied to clipboard');
    } catch {
      if (id === attempt.current) setText(value);
    }
  }
  const fallback = text && <div className="p-3 space-y-2 border rounded-md">
    <label className="block text-sm">Copy manually
      <textarea autoFocus readOnly rows={4} value={text} onFocus={event => event.target.select()}
        className="block w-full mt-1 bg-background p-2 font-mono text-sm" />
    </label>
    <p className="text-xs">Select the text and choose Copy or press Ctrl+C.</p>
    <Button variant="outline" onClick={() => setText('')}>Done</Button>
  </div>;
  return {copy, fallback};
}
