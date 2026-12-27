'use client';

import React from 'react';
import toast from 'react-hot-toast';

/** "New mail from …" with a button that opens the conversation. */
export function mailToast(id: string, message: string, onOpen: () => void) {
  toast(
    (t) => (
      <span className="flex items-center justify-between gap-3">
        <span className="[overflow-wrap:anywhere]">{message}</span>
        <button
          type="button"
          className="btn btn-soft btn-sm shrink-0"
          onClick={() => {
            toast.dismiss(t.id);
            onOpen();
          }}
        >
          Open
        </button>
      </span>
    ),
    { id, duration: 8000, icon: 'mail' }
  );
}
