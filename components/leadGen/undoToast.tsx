'use client';

import React from 'react';
import toast from 'react-hot-toast';

/** Says what was saved and offers to take it back. */
export function undoToast(message: string, onUndo: () => void) {
  toast(
    (t) => (
      <span className="flex items-center gap-3 text-xs">
        {message}
        <button
          type="button"
          className="shrink-0 whitespace-nowrap font-bold underline"
          onClick={() => {
            toast.dismiss(t.id);
            onUndo();
          }}
        >
          Undo
        </button>
      </span>
    ),
    { duration: 6000 }
  );
}
