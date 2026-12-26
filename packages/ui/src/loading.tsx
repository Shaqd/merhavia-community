import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { Failure, Result } from './api';
import { ErrorText, Loading } from './messages';
import { SMALL_BUTTON } from './styles';
import { commonTexts } from './texts';

/** What a page shows, once it has arrived. */
export type Loaded<T> = {
  data: T | null;
  setData: Dispatch<SetStateAction<T | null>>;
  failure: Failure | null;
  retry: () => void;
};

/**
 * Loads what a page shows, when the page opens. It keeps the first `load` it is given, so a page about one
 * thing is keyed by that thing's id: going from one space to another starts afresh.
 */
export function useLoaded<T>(load: () => Promise<Result<T>>): Loaded<T> {
  const [firstLoad] = useState(() => load);
  const [attempt, setAttempt] = useState(1);
  const [data, setData] = useState<T | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);

  useEffect(() => {
    let isCurrent = true;
    firstLoad().then((result) => {
      if (!isCurrent) return;
      if (result.ok) setData(result.data);
      else setFailure(result);
    });
    return () => {
      isCurrent = false;
    };
  }, [firstLoad, attempt]);

  function retry() {
    setFailure(null);
    setAttempt((n) => n + 1);
  }
  return { data, setData, failure, retry };
}

// The failures that may pass. For the others, such as something that doesn't exist, trying again is no help.
const PASSING = ['network', 'internal'];

type LoadStatusProps = {
  loaded: Pick<Loaded<unknown>, 'data' | 'failure' | 'retry'>;
  /** Writes the app's own text for a failure. */
  message: (failure: Failure) => string;
};

/** Until the data is here: that it is loading, or why it couldn't be, with "Try again". Nothing after that. */
export function LoadStatus({ loaded: { data, failure, retry }, message }: LoadStatusProps) {
  if (data !== null) return null;
  if (failure === null) return <Loading />;
  return (
    <div className="flex flex-col items-start gap-3">
      <ErrorText text={message(failure)} />
      {PASSING.includes(failure.error) && (
        <button type="button" onClick={retry} className={SMALL_BUTTON}>
          {commonTexts.tryAgain}
        </button>
      )}
    </div>
  );
}
