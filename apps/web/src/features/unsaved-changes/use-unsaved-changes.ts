// Which forms on the page hold edits nobody saved yet. Each form reports itself; UnsavedChangesGuard asks before
// the page is left, the browser's Back included.
import { useEffect, useId } from 'react';
import { create } from 'zustand';

interface UnsavedState {
  forms: ReadonlySet<string>;
  mark: (form: string, unsaved: boolean) => void;
}

export const useUnsavedStore = create<UnsavedState>((set) => ({
  forms: new Set(),
  mark: (form, unsaved) => {
    set(({ forms }) => {
      if (forms.has(form) === unsaved) return {};
      const next = new Set(forms);
      if (unsaved) next.add(form);
      else next.delete(form);
      return { forms: next };
    });
  },
}));

/** `useUnsavedChanges(form.formState.isDirty)`: the warning ends when the form is saved, put back or gone. */
export function useUnsavedChanges(unsaved: boolean): void {
  const form = useId();
  const mark = useUnsavedStore((state) => state.mark);
  useEffect(() => {
    mark(form, unsaved);
    return () => {
      mark(form, false);
    };
  }, [form, mark, unsaved]);
}
