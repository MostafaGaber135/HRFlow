// Filter state for the team table: selects and the date apply at once, the name search after a short pause.
// An empty date means "today" as the server sees it. Reset returns to today with no filters.
import { useEffect, useState } from 'react';
import { ALL, type TeamFilters } from '../api/attendance-api';

const SEARCH_DEBOUNCE_MS = 250;

export const EMPTY_TEAM_FILTERS: TeamFilters = { q: '', date: '', departmentId: ALL, status: ALL };

export function useTeamFilters() {
  const [filters, setFilters] = useState<TeamFilters>(EMPTY_TEAM_FILTERS);
  const [applied, setApplied] = useState<TeamFilters>(EMPTY_TEAM_FILTERS);
  useEffect(() => {
    const timer = setTimeout(
      () => {
        setApplied(filters);
      },
      filters.q === applied.q ? 0 : SEARCH_DEBOUNCE_MS,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [filters, applied.q]);
  const update = (change: Partial<TeamFilters>) => {
    setFilters((previous) => ({ ...previous, ...change }));
  };
  const reset = () => {
    setFilters(EMPTY_TEAM_FILTERS);
  };
  return { filters, applied, update, reset };
}
