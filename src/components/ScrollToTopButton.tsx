'use client';

import React, { useState, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';

export function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight =
        document.documentElement.scrollHeight -
        document.documentElement.clientHeight;

      setVisible(scrollTop > 360);
      if (docHeight > 0) {
        const pct = Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100)));
        setProgress(pct);
      } else {
        setProgress(0);
      }
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label="Sayfanın en üstüne çık"
      title="Yukarı Çık"
      className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-30 inline-flex items-center gap-1.5 px-2.5 py-2 rounded-md bg-[#15181E]/95 backdrop-blur-xs border border-[#232730] hover:border-[#10B981] text-[#E6EDF3] hover:text-[#10B981] shadow-lg transition-colors cursor-pointer font-mono text-xs"
    >
      <ArrowUp className="w-3.5 h-3.5 text-[#10B981]" />
      <span className="hidden sm:inline text-[11px] font-semibold tabular-nums">
        %{progress}
      </span>
    </button>
  );
}
