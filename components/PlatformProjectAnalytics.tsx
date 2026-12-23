'use client';

import React from 'react';

interface PlatformProjectAnalyticsProps {
  analytics: {
    Freelancer: number;
    Direct: number;
    Upwork: number;
    Fiverr: number;
  };
}

export default function PlatformProjectAnalytics({ analytics }: PlatformProjectAnalyticsProps) {
  const platforms = [
    { 
      name: 'Freelancer', 
      count: analytics?.Freelancer || 0, 
      color: '#3B7DD8',
      bgColor: 'bg-brand-ink/10',
      borderColor: 'border-brand-ink/30'
    },
    { 
      name: 'Direct Client', 
      count: analytics?.Direct || 0, 
      color: '#0E8A8F',
      bgColor: 'bg-brand/10',
      borderColor: 'border-brand/30'
    },
    { 
      name: 'Upwork', 
      count: analytics?.Upwork || 0, 
      color: '#1A9A6C',
      bgColor: 'bg-emerald-500/10',
      borderColor: 'border-emerald-500/30'
    },
    { 
      name: 'Fiverr', 
      count: analytics?.Fiverr || 0, 
      color: '#D2478A',
      bgColor: 'bg-pink-500/10',
      borderColor: 'border-pink-500/30'
    },
  ];

  return (
    <div className="bg-surface border border-line rounded-3xl p-6 mb-8 shadow-sm">
      <h2 className="text-lg font-heading font-extrabold text-primary mb-5">
        Project Count by Platform
      </h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {platforms.map((platform) => (
          <div key={platform.name} className="text-center p-4 rounded-2xl bg-surface-raised border border-line">
            <div 
              className={`w-14 h-14 mx-auto rounded-2xl ${platform.bgColor} border ${platform.borderColor} flex items-center justify-center text-xl font-heading font-extrabold mb-2 shadow-sm`}
              style={{ color: `color-mix(in srgb, ${platform.color} 65%, var(--text-primary))` }}
            >
              {platform.count}
            </div>
            <p className="text-xs font-heading font-bold text-primary">
              {platform.name}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
