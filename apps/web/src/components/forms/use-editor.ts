"use client";

import { useState } from "react";

/** Open/close state for an add-or-edit dialog. `editing` is undefined when adding. */
export function useEditor<T>() {
  const [state, setState] = useState<{ open: boolean; editing?: T }>({ open: false });
  return {
    open: state.open,
    editing: state.editing,
    startNew: () => setState({ open: true }),
    startEdit: (item: T) => setState({ open: true, editing: item }),
    setOpen: (open: boolean) => setState((s) => ({ ...s, open })),
    close: () => setState({ open: false }),
  };
}
