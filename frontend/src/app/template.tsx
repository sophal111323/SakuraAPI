'use client';

import React, { useState } from 'react';

export default function Template({ children }: { children: React.ReactNode }) {
  const [animating, setAnimating] = useState(true);

  return (
    <div
      className={animating ? 'animate-page-enter' : undefined}
      onAnimationEnd={() => setAnimating(false)}
    >
      {children}
    </div>
  );
}
