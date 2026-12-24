'use client';

import React from 'react';
import toast from 'react-hot-toast';

/** Says what was saved and offers to take it back. */
export function undoToast(message: string, onUndo: () => void) {
  toast(
    (t) => (
      <span className="flex items-center justify-between gap-3">
        {message}
        <button
          type="button"
          className="btn btn-soft btn-sm shrink-0"
          onClick={() => {
            toast.dismiss(t.id);
            onUndo();
          }}
        >
          Undo
        </button>
      </span>
    ),
    { duration: 6000, icon: 'done' }
  );
}
