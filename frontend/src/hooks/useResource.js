import { useState, useEffect, useCallback } from 'react';
export function useResource(load, id) {
  const [state, setState] = useState({ loading: true }),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ loading: true });
    load(id)
      .then((data) => {
        if (active) setState({ data });
      })
      .catch((err) => {
        if (active) setState({ error: err.response?.data?.message || 'Could not load this section.' });
      });
    return () => {
      active = false;
    };
  }, [load, id, revision]);
  const retry = useCallback(() => setRevision((v) => v + 1), []);
  return { ...state, retry };
}
