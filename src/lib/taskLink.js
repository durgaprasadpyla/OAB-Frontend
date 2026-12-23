import { useEffect, useState } from 'react';
import { tasksApi } from '../api.js';

/**
 * HRMS: is this login linked to an employee record (so it has a task page)? Asked once
 * per signed-in user and cached for the session — the answer only changes when HR links
 * or unlinks the login, which a fresh sign-in picks up.
 */
const cache = new Map();

export function taskLinkFor(user) {
  if (!user) return Promise.resolve(null);
  if (!cache.has(user)) {
    cache.set(user, tasksApi.me().then((m) => (m && m.linked ? m : null)).catch(() => null));
  }
  return cache.get(user);
}

/** Forget the cached answer (tests, or after HR links the current user's own login). */
export function resetTaskLink() { cache.clear(); }

export function useTaskLink(user) {
  const [me, setMe] = useState(null);
  useEffect(() => {
    let live = true;
    taskLinkFor(user).then((m) => { if (live) setMe(m); });
    return () => { live = false; };
  }, [user]);
  return me;
}
