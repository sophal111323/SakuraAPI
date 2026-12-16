import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'SakuraAPI Admin Access • Internal Administration Control',
  description: 'SakuraAPI Internal Secure Gateway • Restricted Administrator Portal',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default function AdminSecretLoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
