'use client';

import React from 'react';
import AuthBentoLayout, { AuthFeatureItem } from '@/components/AuthBentoLayout';

const LOGIN_FEATURES: AuthFeatureItem[] = [
  {
    icon: 'zap',
    title: 'ចូលប្រើ 1-Click',
    description: 'មិនចាំបាច់វាយលេខសម្ងាត់ ចូលភ្លាមៗ',
  },
  {
    icon: 'shield',
    title: 'សុវត្ថិភាព 100%',
    description: 'ផ្ទៀងផ្ទាត់ផ្ទាល់តាម Google OAuth 2.0',
  },
  {
    icon: 'key',
    title: 'គ្រប់គ្រង API Key',
    description: 'ពិនិត្យមើល និង Reset API Key គ្រប់ពេល',
  },
  {
    icon: 'headphones',
    title: 'ការគាំទ្រ 24/7',
    description: 'ជំនួយការរហ័សតាមប្រព័ន្ធស្វ័យប្រវត្តិ',
  },
];

export default function LoginPage() {
  return (
    <AuthBentoLayout
      mode="login"
      badgeText="ផ្ទាំងគ្រប់គ្រង • SakuraAPI"
      title="ចូលគណនីរបស់អ្នក"
      subtitle="ភ្ជាប់ជាមួយ Google Account ផ្ទាល់ខ្លួន ដើម្បីចូលប្រើប្រាស់ផ្ទាំងគ្រប់គ្រង Reseller Dashboard ភ្លាមៗ"
      googleButtonText="ចូលគណនីតាមរយៈ Google"
      turnstileAction="reseller-login"
      switchPromptText="មិនទាន់មានគណនីមែនទេ?"
      switchLinkText="ចុះឈ្មោះជាមួយ Google ភ្លាមៗ"
      switchLinkHref="/register"
      features={LOGIN_FEATURES}
    />
  );
}
