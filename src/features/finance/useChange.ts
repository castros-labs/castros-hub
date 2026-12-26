import { useState } from 'react';
import { errorText } from './transactions/ledger.ts';

/** Changes made in a list, one at a time. `said` tells a screen reader what was done. */
export function useChange() {
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [said, setSaid] = useState('');
  const change = async (work: () => Promise<void>, done: string) => {
    if (isBusy) return;
    setBusy(true);
    setError('');
    setSaid('');
    try {
      await work();
      setSaid(done);
    } catch (failure) {
      setError(errorText(failure));
    }
    setBusy(false);
  };
  return { change, isBusy, error, said };
}
