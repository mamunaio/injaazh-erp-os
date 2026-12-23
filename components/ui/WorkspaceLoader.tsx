'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Command } from 'lucide-react';

export default function WorkspaceLoader() {
  return (
    <div className="relative flex flex-col items-center justify-center w-full h-full font-sans selection:bg-brand/30">

      <div className="relative z-10 flex flex-col items-center gap-6 text-center">
        {/* Animated Logo */}
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="relative flex items-center justify-center w-16 h-16 rounded-2xl bg-surface border border-line shadow-2xl"
        >
          <div className="absolute inset-0 rounded-2xl bg-brand/10 pointer-events-none" />
          <Command className="w-8 h-8 text-brand-ink" strokeWidth={1.75} />
        </motion.div>

        {/* Text Block */}
        <div className="flex flex-col items-center gap-1.5">
          <motion.h1
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
            className="text-2xl md:text-3xl font-heading font-extrabold tracking-tight text-primary"
          >
            INJAAZH ERP OS
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3, ease: "easeOut" }}
            className="text-xs md:text-sm font-medium text-secondary"
          >
            Intelligent Business Operating System
          </motion.p>
        </div>

        {/* Loading Indicator Group */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.6 }}
          className="mt-6 flex flex-col items-center gap-3 w-full max-w-[200px]"
        >
          {/* Progress Bar */}
          <div className="w-full h-1 bg-surface-raised border border-line rounded-full overflow-hidden relative">
            <motion.div
              className="absolute top-0 bottom-0 left-0 w-1/3 bg-brand rounded-full"
              animate={{ x: ["-100%", "300%"] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
            />
          </div>
          
          <p className="text-[13px] font-heading font-bold text-secondary">
            Initializing System...
          </p>
        </motion.div>
      </div>

      {/* Version Tag */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1, delay: 1 }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2"
      >
        <p className="text-[13px] text-secondary opacity-60">
          v2.4.0-stable
        </p>
      </motion.div>
    </div>
  );
}
