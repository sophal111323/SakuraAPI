'use client';

import React from 'react';
import AuthBentoLayout, { AuthFeatureItem } from '@/components/AuthBentoLayout';

const REGISTER_FEATURES: AuthFeatureItem[] = [
  {
    icon: 'zap',
    title: 'បើកដំណើរការភ្លាមៗ',
    description: 'មិនបាច់រង់ចាំការ Approve ចូលប្រើ Dashboard ភ្លាម',
  },
  {
    icon: 'key',
    title: 'ទទួលបាន API Key',
    description: 'ទទួល Production Key សម្រាប់ភ្ជាប់ប្រព័ន្ធ Top-up',
  },
  {
    icon: 'shield',
    title: 'សុវត្ថិភាព 100%',
    description: 'ការពារកម្រិតខ្ពស់តាមរយៈ Google OAuth 2.0',
  },
  {
    icon: 'headphones',
    title: 'ជំនួយការផ្ទាល់',
    description: 'ភ្ជាប់ជាមួយគណនី Google ដំណើរការស្វ័យប្រវត្តិ 24/7',
  },
];

export default function RegisterPage() {
  return (
    <AuthBentoLayout
      mode="register"
      badgeText="ប្រព័ន្ធចែកចាយស្វ័យប្រវត្តិ • SakuraAPI"
      title="ចុះឈ្មោះគណនី Reseller"
      subtitle="ភ្ជាប់ជាមួយ Google Account ផ្ទាល់ខ្លួន ដើម្បីចាប់ផ្តើមលក់សេវាកម្ម Top-up ហ្គេមស្វ័យប្រវត្តិតាម API"
      googleButtonText="ចុះឈ្មោះតាមរយៈ Google"
      turnstileAction="reseller-register"
      switchPromptText="មានគណនីរួចហើយមែនទេ?"
      switchLinkText="ចូលគណនី"
      switchLinkHref="/login"
      features={REGISTER_FEATURES}
    />
  );
}
