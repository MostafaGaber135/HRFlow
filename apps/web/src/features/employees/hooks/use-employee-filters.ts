// Filter state for the employees list: selects apply at once, the search box after a short pause so the list
// does not refetch on every keystroke. Returns what the inputs show and what the query uses.
import { useEffect, useState } from 'react';
import { EMPTY_FILTERS, type EmployeeFilters } from '../api/employees-api';

const SEARCH_DEBOUNCE_MS = 250;

export function useEmployeeFilters() {
  const [filters, setFilters] = useState<EmployeeFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<EmployeeFilters>(EMPTY_FILTERS);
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
  const update = (change: Partial<EmployeeFilters>) => {
    setFilters((previous) => ({ ...previous, ...change }));
  };
  return { filters, applied, update };
}
