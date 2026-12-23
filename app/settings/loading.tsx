import React from 'react';

export default function SettingsLoading() {
  return (
    <div className="bg-surface-raised min-h-screen text-primary p-4 md:p-8 pt-6">
      <div className="max-w-[1600px] mx-auto space-y-6">
        {/* Header Skeleton */}
        <div className="space-y-2">
          <div className="h-4 w-36 bg-surface-raised rounded-lg animate-pulse" />
          <div className="h-8 w-44 bg-surface-raised rounded-xl animate-pulse" />
          <div className="h-4 w-72 bg-surface-raised rounded-lg animate-pulse" />
        </div>

        {/* Content Layout Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mt-8">
          <div className="lg:col-span-1 space-y-2">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="h-12 bg-surface-raised rounded-2xl animate-pulse border border-line" />
            ))}
          </div>
          <div className="lg:col-span-3 h-[520px] bg-surface rounded-3xl animate-pulse border border-line shadow-xs" />
        </div>
      </div>
    </div>
  );
}
