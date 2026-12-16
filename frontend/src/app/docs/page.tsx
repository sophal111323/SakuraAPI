'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import {
  Copy,
  Check,
  Terminal,
  Code2,
  ShieldCheck,
  Zap,
  AlertCircle,
  Sparkles,
  Server,
  KeyRound,
  Gamepad2,
  Receipt,
  UserCheck,
  CheckCircle2,
  Clock,
  Webhook,
} from 'lucide-react';

type SupportedLang = 'curl' | 'js' | 'php' | 'python' | 'termux';

interface CodeBlockBoxProps {
  endpoint: string;
  activeLang: SupportedLang;
  setActiveLang: (lang: SupportedLang) => void;
  code: string;
  copyCode: (id: string, code: string) => void;
  isCopied: boolean;
}

function CodeBlockBox({
  endpoint,
  activeLang,
  setActiveLang,
  code,
  copyCode,
  isCopied,
}: CodeBlockBoxProps) {
  const tabs: { id: SupportedLang; label: string }[] = [
    { id: 'curl', label: 'cURL' },
    { id: 'js', label: 'Node.js' },
    { id: 'php', label: 'PHP' },
    { id: 'python', label: 'Python' },
    { id: 'termux', label: 'Termux' },
  ];

  return (
    <div className="space-y-2 pt-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-extrabold tracking-widest uppercase text-[#7C3AED] flex items-center gap-1.5">
          <Code2 className="w-3.5 h-3.5 text-[#8B5CF6]" />
          <span>CODE EXAMPLES</span>
        </span>
      </div>

      {/* Code Box Container */}
      <div className="rounded-xl overflow-hidden border border-purple-200/70 shadow-[0_8px_24px_rgba(30,27,75,0.08)] bg-[#1E1B4B]">
        {/* Top Bar inside Code Box */}
        <div className="flex items-center justify-between px-3 py-2 bg-[#27235E] border-b border-purple-400/20">
          {/* Language Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none py-0.5">
            {tabs.map((tab) => {
              const active = activeLang === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveLang(tab.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all duration-150 whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white shadow-sm'
                      : 'text-purple-200/75 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Copy Code Button */}
          <button
            type="button"
            onClick={() => copyCode(endpoint, code)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold text-purple-100 hover:text-white bg-white/10 hover:bg-white/15 border border-purple-300/25 transition-all active:scale-95 ml-2 shrink-0"
          >
            {isCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#10B981]" />
                <span className="text-[#10B981] text-[11px]">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-purple-200" />
                <span className="text-[11px]">Copy Code</span>
              </>
            )}
          </button>
        </div>

        {/* Code Content */}
        <pre className="p-4 font-mono text-xs text-purple-100 overflow-x-auto leading-relaxed bg-[#1E1B4B]">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}

interface ResponseBlockBoxProps {
  endpoint: string;
  successJson: string;
  failedJson: string;
  successBadge?: string;
  failedBadge?: string;
  copyCode: (id: string, code: string) => void;
  isCopied: boolean;
}

function ResponseBlockBox({
  endpoint,
  successJson,
  failedJson,
  successBadge = '200 OK',
  failedBadge = '400 ERROR',
  copyCode,
  isCopied,
}: ResponseBlockBoxProps) {
  const [tab, setTab] = useState<'success' | 'failed'>('success');
  const activeContent = tab === 'success' ? successJson : failedJson;

  return (
    <div className="space-y-2 pt-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-extrabold tracking-widest uppercase text-[#7C3AED] flex items-center gap-1.5">
          <Server className="w-3.5 h-3.5 text-[#8B5CF6]" />
          <span>EXAMPLE JSON RESPONSE</span>
        </span>
      </div>

      <div className="rounded-xl overflow-hidden border border-purple-200/70 shadow-[0_8px_24px_rgba(30,27,75,0.08)] bg-[#1E1B4B]">
        {/* Top Bar inside Response Box */}
        <div className="flex items-center justify-between px-3 py-2 bg-[#27235E] border-b border-purple-400/20">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('success')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all duration-150 ${
                tab === 'success'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                  : 'text-purple-200/75 hover:text-white hover:bg-white/10 border border-transparent'
              }`}
            >
              <span className="relative flex h-2 w-2">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 ${
                    tab === 'success' ? 'block' : 'hidden'
                  }`}
                />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
              </span>
              <span>Success</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 bg-emerald-500/20 rounded border border-emerald-400/30">
                {successBadge}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('failed')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all duration-150 ${
                tab === 'failed'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                  : 'text-purple-200/75 hover:text-white hover:bg-white/10 border border-transparent'
              }`}
            >
              <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-400" />
              <span>Failed</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 bg-rose-500/20 rounded border border-rose-400/30">
                {failedBadge}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => copyCode(`${endpoint}-res-${tab}`, activeContent)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold text-purple-100 hover:text-white bg-white/10 hover:bg-white/15 border border-purple-300/25 transition-all active:scale-95 ml-2 shrink-0"
          >
            {isCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#10B981]" />
                <span className="text-[#10B981] text-[11px]">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-purple-200" />
                <span className="text-[11px]">Copy JSON</span>
              </>
            )}
          </button>
        </div>

        <pre
          className={`p-4 font-mono text-xs overflow-x-auto leading-relaxed bg-[#1E1B4B] ${
            tab === 'success' ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          <code>{activeContent}</code>
        </pre>
      </div>
    </div>
  );
}

const RESPONSE_MOCKS = {
  auth: {
    success: `{
  "status": "SUCCESS",
  "user": {
    "id": 1,
    "telegram_id": "8821434690",
    "username": "DemoUser",
    "balance": 98.9,
    "status": "active",
    "role": "reseller",
    "total_orders": 9,
    "total_spent": 0.65,
    "created_at": "2026-06-18 13:42:58",
    "updated_at": "2026-09-30 10:30:15"
  }
}`,
    failed: `{
  "status": "FAILED",
  "error": {
    "code": 401,
    "message": "Invalid API token or unauthorized request. Please check your Bearer token in the header."
  }
}`,
  },
  checkId: {
    success: `{
  "status": "SUCCESS",
  "data": {
    "valid": true,
    "username": "SakuraMaster99",
    "region": "Cambodia (Asia)",
    "game": "mobile-legends",
    "userid": "1473883595",
    "serverid": "14309",
    "message": "Player ID verified successfully"
  }
}`,
    failed: `{
  "status": "FAILED",
  "error": {
    "code": 400,
    "message": "Player ID 1473883595 or Server ID 14309 not found. Please verify the credentials."
  }
}`,
  },
  orders: {
    success: `{
  "status": "SUCCESS",
  "data": {
    "order_id": "SK-20260930-8849",
    "reseller_order_id": "ORD-20260930-001",
    "game": "mobile-legends",
    "product_code": "mlbb-86",
    "amount": 1.45,
    "currency": "USD",
    "player_id": "1473883595 (14309)",
    "status": "PROCESSING",
    "created_at": "2026-09-30T13:40:00.000Z"
  }
}`,
    failed: `{
  "status": "FAILED",
  "error": {
    "code": 402,
    "message": "Insufficient wallet balance. Current: $0.25, Required: $1.45. Please deposit funds via KHQR."
  }
}`,
  },
  games: {
    success: `{
  "status": "SUCCESS",
  "count": 2,
  "data": [
    {
      "id": "mobile-legends",
      "name": "Mobile Legends: Bang Bang",
      "status": "ONLINE",
      "server_required": true,
      "products_count": 15
    },
    {
      "id": "free-fire",
      "name": "Garena Free Fire",
      "status": "ONLINE",
      "server_required": false,
      "products_count": 19
    }
  ]
}`,
    failed: `{
  "status": "FAILED",
  "error": {
    "code": 503,
    "message": "Game catalog service temporarily undergoing maintenance. Please retry in 1 minute."
  }
}`,
  },
};

export default function ApiDocsPage() {
  const [activeLang, setActiveLang] = useState<SupportedLang>('curl');
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>('quickstart');

  const copyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedSection(id);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  // Highlight active section on scroll
  useEffect(() => {
    const sectionIds = [
      'quickstart',
      'auth',
      'check-id',
      'orders',
      'games',
      'webhooks',
      'errors',
    ];
    const handleScroll = () => {
      const scrollPos = window.scrollY + 160;
      for (let i = sectionIds.length - 1; i >= 0; i--) {
        const el = document.getElementById(sectionIds[i]);
        if (el && el.offsetTop <= scrollPos) {
          setActiveSection(sectionIds[i]);
          break;
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const getExampleCode = (endpoint: string) => {
    switch (endpoint) {
      case 'auth':
        if (activeLang === 'curl') {
          return `curl -X GET "https://sakuraapi.lol/api/v1/reseller/me" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Accept: application/json"`;
        }
        if (activeLang === 'termux') {
          return `# ក្នុង Termux (សូមដំឡើង: pkg install curl jq -y)
API_KEY="sk_live_YOUR_API_KEY"

curl -s -X GET "https://sakuraapi.lol/api/v1/reseller/me" \\
  -H "Authorization: Bearer $API_KEY" \\
  -H "Accept: application/json" | jq .`;
        }
        if (activeLang === 'js') {
          return `const axios = require('axios');

const res = await axios.get('https://sakuraapi.lol/api/v1/reseller/me', {
  headers: {
    'Authorization': 'Bearer sk_live_YOUR_API_KEY',
    'Accept': 'application/json'
  }
});
console.log(res.data);`;
        }
        if (activeLang === 'php') {
          return `<?php
$ch = curl_init("https://sakuraapi.lol/api/v1/reseller/me");
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    "Authorization: Bearer sk_live_YOUR_API_KEY",
    "Accept: application/json"
]);
$response = curl_exec($ch);
curl_close($ch);
echo $response;`;
        }
        return `import requests

headers = {
    "Authorization": "Bearer sk_live_YOUR_API_KEY",
    "Accept": "application/json"
}
response = requests.get("https://sakuraapi.lol/api/v1/reseller/me", headers=headers)
print(response.json())`;

      case 'check-id':
        if (activeLang === 'curl') {
          return `curl -X POST "https://sakuraapi.lol/api/v1/games/check-id" \\
  -H "Authorization: Bearer sk_live_YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "game": "mobile-legends",
    "userid": "1473883595",
    "serverid": "14309"
  }'`;
        }
        if (activeLang === 'termux') {
          return `# ឆែកស្វែងរកឈ្មោះ In-game Name ក្នុង Termux
API_KEY="sk_live_YOUR_API_KEY"

curl -s -X POST "https://sakuraapi.lol/api/v1/games/check-id" \\
  -H "Authorization: Bearer $API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "game": "mobile-legends",
    "userid": "1473883595",
    "serverid": "14309"
  }' | jq .`;
        }
        if (activeLang === 'js') {
          return `const axios = require('axios');

async function checkPlayerId() {
  const response = await axios.post('https://sakuraapi.lol/api/v1/games/check-id', {
    game: 'mobile-legends',
    userid: '1473883595',
    serverid: '14309'
  }, {
    headers: {
      'Authorization': 'Bearer sk_live_YOUR_API_KEY',
      'Content-Type': 'application/json'
    }
  });

  console.log(response.data);
}`;
        }
        if (activeLang === 'php') {
          return `<?php
$data = [
    "game" => "mobile-legends",
    "userid" => "1473883595",
    "serverid" => "14309"
];

$ch = curl_init("https://sakuraapi.lol/api/v1/games/check-id");
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    "Authorization: Bearer sk_live_YOUR_API_KEY",
    "Content-Type: application/json"
]);

$response = curl_exec($ch);
curl_close($ch);
echo $response;`;
        }
        return `import requests

url = "https://sakuraapi.lol/api/v1/games/check-id"
headers = {
    "Authorization": "Bearer sk_live_YOUR_API_KEY",
    "Content-Type": "application/json"
}
payload = {
    "game": "mobile-legends",
    "userid": "1473883595",
    "serverid": "14309"
}

response = requests.post(url, json=payload, headers=headers)
print(response.json())`;

      case 'create-order':
        if (activeLang === 'curl') {
          return `curl -X POST "https://sakuraapi.lol/api/v1/orders" \\
  -H "Authorization: Bearer sk_live_YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "game": "mobile-legends",
    "product": "mlbb-86",
    "player_id": "1473883595",
    "serverid": "14309",
    "reseller_order_id": "ORD-20260930-001"
  }'`;
        }
        if (activeLang === 'termux') {
          return `# បញ្ជាទិញ Top-up ស្វ័យប្រវត្តតាម Termux Terminal
API_KEY="sk_live_YOUR_API_KEY"
ORDER_ID="ORD-$(date +%s)"

curl -s -X POST "https://sakuraapi.lol/api/v1/orders" \\
  -H "Authorization: Bearer $API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "game": "mobile-legends",
    "product": "mlbb-86",
    "player_id": "1473883595",
    "serverid": "14309",
    "reseller_order_id": "'"$ORDER_ID"'"
  }' | jq .`;
        }
        if (activeLang === 'js') {
          return `const axios = require('axios');

async function createTopupOrder() {
  const response = await axios.post('https://sakuraapi.lol/api/v1/orders', {
    game: 'mobile-legends',
    product: 'mlbb-86',
    player_id: '1473883595',
    serverid: '14309',
    reseller_order_id: 'ORD-20260930-001'
  }, {
    headers: {
      'Authorization': 'Bearer sk_live_YOUR_API_KEY',
      'Content-Type': 'application/json'
    }
  });

  console.log(response.data);
}`;
        }
        if (activeLang === 'php') {
          return `<?php
$data = [
    "game" => "mobile-legends",
    "product" => "mlbb-86",
    "player_id" => "1473883595",
    "serverid" => "14309",
    "reseller_order_id" => "ORD-20260930-001"
];

$ch = curl_init("https://sakuraapi.lol/api/v1/orders");
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    "Authorization: Bearer sk_live_YOUR_API_KEY",
    "Content-Type: application/json"
]);

$response = curl_exec($ch);
curl_close($ch);
echo $response;`;
        }
        return `import requests

url = "https://sakuraapi.lol/api/v1/orders"
headers = {
    "Authorization": "Bearer sk_live_YOUR_API_KEY",
    "Content-Type": "application/json"
}
payload = {
    "game": "mobile-legends",
    "product": "mlbb-86",
    "player_id": "1473883595",
    "serverid": "14309",
    "reseller_order_id": "ORD-20260930-001"
}

response = requests.post(url, json=payload, headers=headers)
print(response.json())`;

      case 'get-games':
        if (activeLang === 'curl') {
          return `curl -X GET "https://sakuraapi.lol/api/v1/games" \\
  -H "Authorization: Bearer sk_live_YOUR_API_KEY" \\
  -H "Accept: application/json"`;
        }
        if (activeLang === 'termux') {
          return `# ទាញយកបញ្ជីហ្គេម & ស្តុកទំនិញក្នុង Termux
API_KEY="sk_live_YOUR_API_KEY"

curl -s -X GET "https://sakuraapi.lol/api/v1/games" \\
  -H "Authorization: Bearer $API_KEY" \\
  -H "Accept: application/json" | jq .`;
        }
        if (activeLang === 'js') {
          return `const axios = require('axios');

const res = await axios.get('https://sakuraapi.lol/api/v1/games', {
  headers: { 
    'Authorization': 'Bearer sk_live_YOUR_API_KEY',
    'Accept': 'application/json'
  }
});
console.log(res.data);`;
        }
        if (activeLang === 'php') {
          return `<?php
$ch = curl_init("https://sakuraapi.lol/api/v1/games");
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    "Authorization: Bearer sk_live_YOUR_API_KEY",
    "Accept: application/json"
]);
$res = curl_exec($ch);
curl_close($ch);
echo $res;`;
        }
        return `import requests

headers = {
    "Authorization": "Bearer sk_live_YOUR_API_KEY",
    "Accept": "application/json"
}
res = requests.get("https://sakuraapi.lol/api/v1/games", headers=headers)
print(res.json())`;

      default:
        return '';
    }
  };

  const navLinks = [
    { id: 'quickstart', label: 'ដំណើរការទូទៅ (How It Works)', icon: Zap },
    { id: 'auth', label: 'ការផ្ទៀងផ្ទាត់សិទ្ធិ (Authentication)', icon: ShieldCheck },
    { id: 'check-id', label: 'ឆែក ID ហ្គេម (Check Game ID)', icon: UserCheck },
    { id: 'orders', label: 'បញ្ជាទិញពេជ្រ (Create Order)', icon: Receipt },
    { id: 'games', label: 'បញ្ជីហ្គេម & ស្តុក (Games Catalog)', icon: Gamepad2 },
    { id: 'webhooks', label: 'Webhook Callbacks (ដំណឹងស្វ័យប្រវត្តិ)', icon: Webhook },
    { id: 'errors', label: 'កូដកំហុសទូទៅ (Error Codes)', icon: AlertCircle },
  ];

  const baseUrl = 'https://sakuraapi.lol/api/v1';

  return (
    <div className="min-h-screen bg-[#FAF8FF] text-[#1E1B4B] flex flex-col justify-between relative overflow-x-hidden selection:bg-purple-500/20 selection:text-[#7C3AED]">
      {/* Soft Ambient Pastel Mesh Gradient Canvas */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-28 -left-24 w-[480px] h-[480px] rounded-full bg-[#F3E8FF]/80 blur-[110px]" />
        <div className="absolute top-[22%] -right-24 w-[420px] h-[420px] rounded-full bg-[#FCE7F3]/70 blur-[115px]" />
        <div className="absolute bottom-10 left-[15%] w-[460px] h-[460px] rounded-full bg-[#EDE9FE]/75 blur-[120px]" />
      </div>

      <div>
        <Navigation pageTitle="ឯកសារ API (API Docs)" />

        <main className="relative z-10 max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-28 space-y-5">
          {/* 2. Compact Hero Banner & 4-Card Bento Specs Grid */}
          <div className="space-y-3.5">
            {/* Hero Bento Card */}
            <div className="sakura-card relative overflow-hidden rounded-2xl bg-gradient-to-br from-purple-50/90 via-white/80 to-pink-50/80 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 p-5 sm:p-6 shadow-[0_8px_30px_rgba(139,92,246,0.06)]">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-2.5 max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EDE9FE] border border-purple-200/80 text-[#7C3AED] text-xs font-extrabold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>✨ SakuraAPI Official Documentation v1.2</span>
                  </div>
                  <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-[#1E1B4B] sakura-text-main">
                    មគ្គុទ្ទេសក៍ភ្ជាប់{' '}
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#7C3AED] to-[#C084FC]">
                      REST API
                    </span>{' '}
                    សម្រាប់ Resellers
                  </h1>
                  <p className="text-xs sm:text-sm text-[#64748B] sakura-text-muted leading-relaxed">
                    ឯកសារបច្ចេកទេស និងកូដគំរូសម្រាប់ Developer យកទៅភ្ជាប់ប្រព័ន្ធស្វ័យប្រវត្តិជាមួយ Website, Telegram Mini App, Webhook ឬ Bot យ៉ាងងាយស្រួល និងរហ័ស។
                  </p>
                </div>

                <Link
                  href="/settings"
                  className="px-4 py-2.5 rounded-full bg-gradient-to-r from-purple-600 to-violet-500 hover:from-purple-700 hover:to-violet-600 text-white font-extrabold text-xs sm:text-sm shadow-[0_8px_20px_rgba(124,58,237,0.26)] transition-all flex items-center gap-2 active:scale-95 shrink-0 self-start md:self-auto"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>ទទួលយក API Key</span>
                </Link>
              </div>
            </div>

            {/* 4-Card API Specs Bento Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Spec 1: Base URL */}
              <div className="sakura-card p-4 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center shrink-0">
                      <Server className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                      Base URL
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyCode('base-url', baseUrl)}
                    title="Copy Base URL"
                    className="p-1.5 rounded-lg text-[#7C3AED] hover:bg-purple-100/70 transition shrink-0"
                  >
                    {copiedSection === 'base-url' ? (
                      <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <div className="mt-2.5 font-mono text-[11px] sm:text-xs font-extrabold text-[#7C3AED] break-all leading-snug">
                  {baseUrl}
                </div>
              </div>

              {/* Spec 2: Speed */}
              <div className="sakura-card p-4 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                    ល្បឿនបញ្ចូល
                  </span>
                </div>
                <div className="mt-2.5 text-xs sm:text-sm font-extrabold text-[#1E1B4B] sakura-text-main">
                  &lt; 3.0 វិនាទី (Instant Auto)
                </div>
              </div>

              {/* Spec 3: Security */}
              <div className="sakura-card p-4 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#DCFCE7] text-[#10B981] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                    សុវត្ថិភាពទិន្នន័យ
                  </span>
                </div>
                <div className="mt-2.5 text-xs sm:text-sm font-extrabold text-[#10B981]">
                  SHA-256 Bearer Token
                </div>
              </div>

              {/* Spec 4: Rate Limit */}
              <div className="sakura-card p-4 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#E0E7FF] text-[#4F46E5] flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                    Rate Limit
                  </span>
                </div>
                <div className="mt-2.5 text-xs sm:text-sm font-extrabold text-[#1E1B4B] sakura-text-main">
                  100 Requests / នាទី
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Horizontal Scrollable Glass Pill Bar */}
          <div className="lg:hidden sticky top-[68px] z-30 -mx-3.5 px-3.5 py-2 bg-[#FAF8FF]/85 backdrop-blur-xl border-b border-purple-200/50">
            <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap scrollbar-none">
              {navLinks.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={() => setActiveSection(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 ${
                      active
                        ? 'bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white shadow-[0_4px_14px_rgba(124,58,237,0.28)]'
                        : 'sakura-card bg-white/75 text-[#64748B] border border-purple-200/60 hover:text-[#1E1B4B]'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-[#7C3AED]'}`} />
                    <span>{item.label}</span>
                  </a>
                );
              })}
            </div>
          </div>

          {/* 3. Clean 2-Column Documentation Layout (Sticky Sidebar + Main Content) */}
          <div className="lg:grid lg:grid-cols-12 lg:gap-6 items-start">
            {/* Left Column (lg:col-span-4 xl:col-span-3) — Sticky Glass Navigation on Desktop */}
            <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 sticky top-24">
              <div className="sakura-card rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 p-4 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-1.5">
                <div className="text-[11px] font-extrabold text-[#64748B] sakura-text-muted uppercase tracking-wider px-2.5 py-1">
                  បញ្ជីមាតិកា (NAVIGATION)
                </div>
                {navLinks.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      onClick={() => setActiveSection(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 ${
                        active
                          ? 'bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white shadow-[0_6px_18px_rgba(124,58,237,0.25)]'
                          : 'text-[#64748B] sakura-text-muted hover:text-[#1E1B4B] hover:bg-purple-50/80'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-white' : 'text-[#7C3AED]'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </a>
                  );
                })}
              </div>
            </aside>

            {/* Right Column (lg:col-span-8 xl:col-span-9) — Clean Bento Documentation Sections */}
            <div className="lg:col-span-8 xl:col-span-9 space-y-5">
              {/* Section 1: Quickstart (How SakuraAPI Works) */}
              <section
                id="quickstart"
                className="sakura-card scroll-mt-28 bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 rounded-2xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#7C3AED] text-white font-num font-extrabold text-sm flex items-center justify-center shadow-sm shadow-purple-500/25 shrink-0">
                    1
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                      ដំណើរការទូទៅ (How SakuraAPI Works)
                    </h2>
                    <p className="text-xs text-[#64748B] sakura-text-muted">
                      របៀបដំណើរការប្រព័ន្ធ Top-up ហ្គេមស្វ័យប្រវត្តិតាមរយៈ API
                    </p>
                  </div>
                </div>

                <div className="text-xs sm:text-sm text-[#64748B] sakura-text-muted space-y-3 leading-relaxed">
                  <p>
                    SakuraAPI ផ្ដល់ជូននូវ Gateway សម្រាប់តំណាងចែកចាយ (Resellers) ធ្វើការកុម្ម៉ង់បញ្ចូលពេជ្រ និង UC ទៅក្នុងគណនីអតិថិជនដោយស្វ័យប្រវត្តិតាមរយៈ HTTP REST requests 100% គ្មានការរង់ចាំដោយដៃ។
                  </p>

                  <div className="sakura-subcard p-4 rounded-xl bg-[#F3E8FF]/45 border border-purple-200/60 space-y-2.5 text-xs">
                    <div className="font-extrabold text-[#1E1B4B] sakura-text-main flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                      <span>ជំហានទាំង ៣ ដើម្បីចាប់ផ្ដើមសមាហរណកម្ម (Integration Steps)៖</span>
                    </div>
                    <ol className="list-decimal list-inside space-y-1.5 text-[#1E1B4B]/90 sakura-text-main pl-1">
                      <li>
                        <strong>បង្កើត API Key៖</strong> ចូលទៅកាន់ទំព័រ{' '}
                        <Link
                          href="/settings"
                          className="text-[#7C3AED] font-bold hover:underline"
                        >
                          Settings (ការកំណត់ &amp; API)
                        </Link>{' '}
                        ដើម្បីបង្កើត Production Live API Key ផ្ទាល់ខ្លួន។
                      </li>
                      <li>
                        <strong>ផ្ទៀងផ្ទាត់ Player ID៖</strong> ហៅ Endpoint{' '}
                        <code className="px-1.5 py-0.5 rounded bg-purple-100/80 text-[#7C3AED] font-mono font-bold">
                          POST /api/v1/games/check-id
                        </code>{' '}
                        ដើម្បីបញ្ជាក់ឈ្មោះ In-game Name របស់អតិថិជន។
                      </li>
                      <li>
                        <strong>បង្កើត Order Top-up៖</strong> ហៅ Endpoint{' '}
                        <code className="px-1.5 py-0.5 rounded bg-purple-100/80 text-[#7C3AED] font-mono font-bold">
                          POST /api/v1/orders
                        </code>{' '}
                        ដើម្បីកាត់ទឹកប្រាក់ក្នុងកាបូប និងបញ្ជូនពេជ្រចូលភ្លាមៗ។
                      </li>
                    </ol>
                  </div>
                </div>
              </section>

              {/* Section 2: Authentication */}
              <section
                id="auth"
                className="sakura-card scroll-mt-28 bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 rounded-2xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-purple-100 sakura-divider">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#7C3AED] text-white font-num font-extrabold text-sm flex items-center justify-center shadow-sm shadow-purple-500/25 shrink-0">
                      2
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                        ការផ្ទៀងផ្ទាត់សិទ្ធិ (Authentication)
                      </h2>
                      <p className="text-xs text-[#64748B] sakura-text-muted">
                        ប្រើប្រាស់ Bearer Token ក្នុង HTTP Header លើគ្រប់ API Requests
                      </p>
                    </div>
                  </div>

                  {/* Endpoint Pill with Copy Button */}
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F8F7FF] border border-purple-200/70 self-start sm:self-auto">
                    <span className="px-2 py-0.5 rounded-md bg-[#DCFCE7] text-[#10B981] font-mono font-extrabold text-[11px]">
                      GET
                    </span>
                    <span className="font-mono text-xs font-bold text-[#1E1B4B] sakura-text-main">
                      /api/v1/reseller/me
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyCode('ep-auth', 'https://sakuraapi.lol/api/v1/reseller/me')
                      }
                      className="p-1 rounded-md text-[#64748B] hover:text-[#7C3AED] transition"
                      title="Copy Endpoint URL"
                    >
                      {copiedSection === 'ep-auth' ? (
                        <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="text-xs sm:text-sm text-[#64748B] sakura-text-muted space-y-3 leading-relaxed">
                  <p>
                    រាល់ API Request ទាំងអស់ដែលផ្ញើមកកាន់ SakuraAPI ត្រូវតែភ្ជាប់មកជាមួយ API Key របស់អ្នកនៅក្នុង HTTP Header{' '}
                    <code className="px-1.5 py-0.5 rounded bg-purple-100/80 text-[#7C3AED] font-mono font-bold">
                      Authorization
                    </code>
                    ៖
                  </p>

                  <div className="sakura-subcard p-3.5 rounded-xl bg-[#F3E8FF]/55 border border-purple-200/70 font-mono text-xs text-[#7C3AED] font-bold flex items-center justify-between gap-2">
                    <span className="truncate">Authorization: Bearer sk_live_your_api_key_here</span>
                    <span className="text-[10px] text-[#64748B] uppercase font-sans font-extrabold shrink-0">
                      Standard Header
                    </span>
                  </div>

                  <CodeBlockBox
                    endpoint="auth"
                    activeLang={activeLang}
                    setActiveLang={setActiveLang}
                    code={getExampleCode('auth')}
                    copyCode={copyCode}
                    isCopied={copiedSection === 'auth'}
                  />

                  <ResponseBlockBox
                    endpoint="auth"
                    successJson={RESPONSE_MOCKS.auth.success}
                    failedJson={RESPONSE_MOCKS.auth.failed}
                    successBadge="200 OK"
                    failedBadge="401 UNAUTHORIZED"
                    copyCode={copyCode}
                    isCopied={copiedSection?.startsWith('auth-res') ?? false}
                  />
                </div>
              </section>

              {/* Section 3: Check Game ID */}
              <section
                id="check-id"
                className="sakura-card scroll-mt-28 bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 rounded-2xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-purple-100 sakura-divider">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#7C3AED] text-white font-num font-extrabold text-sm flex items-center justify-center shadow-sm shadow-purple-500/25 shrink-0">
                      3
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                        ឆែក ID ហ្គេម (Check Game ID)
                      </h2>
                      <p className="text-xs text-[#64748B] sakura-text-muted">
                        Auto Username Validator មុនពេលកុម្ម៉ង់ទិញ
                      </p>
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F8F7FF] border border-purple-200/70 self-start sm:self-auto">
                    <span className="px-2 py-0.5 rounded-md bg-[#EDE9FE] text-[#7C3AED] font-mono font-extrabold text-[11px]">
                      POST
                    </span>
                    <span className="font-mono text-xs font-bold text-[#1E1B4B] sakura-text-main">
                      /api/v1/games/check-id
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyCode('ep-check-id', 'https://sakuraapi.lol/api/v1/games/check-id')
                      }
                      className="p-1 rounded-md text-[#64748B] hover:text-[#7C3AED] transition"
                      title="Copy Endpoint URL"
                    >
                      {copiedSection === 'ep-check-id' ? (
                        <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="text-xs sm:text-sm text-[#64748B] sakura-text-muted space-y-3 leading-relaxed">
                  <p>
                    ប្រើប្រាស់ Endpoint នេះដើម្បីឆែកស្វែងរកឈ្មោះ In-game Name របស់តួអង្គហ្គេម មុនពេលអតិថិជនចុចទិញ ដើម្បីកាត់បន្ថយបញ្ហាក្នុងការវាយខុស ID ឬ Server ID។
                  </p>

                  {/* Request Body Parameters Table */}
                  <div className="pt-1">
                    <div className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main mb-2">
                      ប៉ារ៉ាម៉ែត្រក្នុង Request Body (JSON)៖
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-purple-200/60 bg-white/60">
                      <table className="w-full text-left text-xs">
                        <thead className="sakura-subcard bg-[#F3E8FF]/60 text-[#64748B] uppercase text-[10px] font-extrabold tracking-wider border-b border-purple-200/60">
                          <tr>
                            <th className="py-2.5 px-3.5">Field</th>
                            <th className="py-2.5 px-3.5">Type</th>
                            <th className="py-2.5 px-3.5">Required</th>
                            <th className="py-2.5 px-3.5">Description</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-purple-100/80 font-mono text-[11px]">
                          <tr>
                            <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">game</td>
                            <td className="py-2.5 px-3.5 text-[#64748B]">string</td>
                            <td className="py-2.5 px-3.5 text-[#10B981] font-bold">Yes</td>
                            <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                              កូដសម្គាល់ហ្គេម (ឧ.{' '}
                              <code className="text-[#7C3AED] font-mono font-bold">
                                mobile-legends
                              </code>
                              ,{' '}
                              <code className="text-[#7C3AED] font-mono font-bold">free-fire</code>)
                            </td>
                          </tr>
                          <tr>
                            <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">userid</td>
                            <td className="py-2.5 px-3.5 text-[#64748B]">string</td>
                            <td className="py-2.5 px-3.5 text-[#10B981] font-bold">Yes</td>
                            <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                              Player ID ឬ User ID របស់អ្នកលេង
                            </td>
                          </tr>
                          <tr>
                            <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">serverid</td>
                            <td className="py-2.5 px-3.5 text-[#64748B]">string</td>
                            <td className="py-2.5 px-3.5 text-[#D97706] font-bold">Optional</td>
                            <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                              Zone ID (តម្រូវការចាំបាច់សម្រាប់តែ Mobile Legends និង Genshin)
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <CodeBlockBox
                    endpoint="check-id"
                    activeLang={activeLang}
                    setActiveLang={setActiveLang}
                    code={getExampleCode('check-id')}
                    copyCode={copyCode}
                    isCopied={copiedSection === 'check-id'}
                  />

                  <ResponseBlockBox
                    endpoint="check-id"
                    successJson={RESPONSE_MOCKS.checkId.success}
                    failedJson={RESPONSE_MOCKS.checkId.failed}
                    successBadge="200 OK"
                    failedBadge="400 BAD REQUEST"
                    copyCode={copyCode}
                    isCopied={copiedSection?.startsWith('check-id-res') ?? false}
                  />
                </div>
              </section>

              {/* Section 4: Create Order */}
              <section
                id="orders"
                className="sakura-card scroll-mt-28 bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 rounded-2xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-purple-100 sakura-divider">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#7C3AED] text-white font-num font-extrabold text-sm flex items-center justify-center shadow-sm shadow-purple-500/25 shrink-0">
                      4
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                        បញ្ជាទិញពេជ្រ (Create Order)
                      </h2>
                      <p className="text-xs text-[#64748B] sakura-text-muted">
                        Instant Top-up Gateway ជាមួយប្រព័ន្ធ Auto-Refund 100%
                      </p>
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F8F7FF] border border-purple-200/70 self-start sm:self-auto">
                    <span className="px-2 py-0.5 rounded-md bg-[#EDE9FE] text-[#7C3AED] font-mono font-extrabold text-[11px]">
                      POST
                    </span>
                    <span className="font-mono text-xs font-bold text-[#1E1B4B] sakura-text-main">
                      /api/v1/orders
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyCode('ep-orders', 'https://sakuraapi.lol/api/v1/orders')
                      }
                      className="p-1 rounded-md text-[#64748B] hover:text-[#7C3AED] transition"
                      title="Copy Endpoint URL"
                    >
                      {copiedSection === 'ep-orders' ? (
                        <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="text-xs sm:text-sm text-[#64748B] sakura-text-muted space-y-3 leading-relaxed">
                  <p>
                    បង្កើត Order បញ្ចូលពេជ្រដោយស្វ័យប្រវត្តិ។ ប្រព័ន្ធនឹងកាត់ទឹកប្រាក់ក្នុងកាបូប Reseller Balance ភ្លាមៗ និងផ្ញើការបញ្ចូលទៅ Provider ក្នុងរយៈពេលក្រោម 3 វិនាទី។ ប្រសិនបើតួអង្គមិនត្រឹមត្រូវ ប្រព័ន្ធនឹង{' '}
                    <strong className="text-[#7C3AED]">Auto-Refund</strong> បង្វិលលុយចូលគណនីវិញភ្លាមៗ 100%។
                  </p>

                  <div className="overflow-x-auto rounded-xl border border-purple-200/60 bg-white/60">
                    <table className="w-full text-left text-xs">
                      <thead className="sakura-subcard bg-[#F3E8FF]/60 text-[#64748B] uppercase text-[10px] font-extrabold tracking-wider border-b border-purple-200/60">
                        <tr>
                          <th className="py-2.5 px-3.5">Field</th>
                          <th className="py-2.5 px-3.5">Type</th>
                          <th className="py-2.5 px-3.5">Required</th>
                          <th className="py-2.5 px-3.5">Description</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-purple-100/80 font-mono text-[11px]">
                        <tr>
                          <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">game</td>
                          <td className="py-2.5 px-3.5 text-[#64748B]">string</td>
                          <td className="py-2.5 px-3.5 text-[#10B981] font-bold">Yes</td>
                          <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                            កូដហ្គេម (ឧ.{' '}
                            <code className="text-[#7C3AED] font-mono font-bold">
                              mobile-legends
                            </code>
                            )
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">product</td>
                          <td className="py-2.5 px-3.5 text-[#64748B]">string</td>
                          <td className="py-2.5 px-3.5 text-[#10B981] font-bold">Yes</td>
                          <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                            កូដកញ្ចប់ពេជ្រ (ឧ.{' '}
                            <code className="text-[#7C3AED] font-mono font-bold">mlbb-86</code>)
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">player_id</td>
                          <td className="py-2.5 px-3.5 text-[#64748B]">string</td>
                          <td className="py-2.5 px-3.5 text-[#10B981] font-bold">Yes</td>
                          <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                            Player ID របស់អតិថិជន
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">serverid</td>
                          <td className="py-2.5 px-3.5 text-[#64748B]">string</td>
                          <td className="py-2.5 px-3.5 text-[#D97706] font-bold">Optional</td>
                          <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                            Zone ID (សម្រាប់ MLBB / Genshin)
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">
                            reseller_order_id
                          </td>
                          <td className="py-2.5 px-3.5 text-[#64748B]">string</td>
                          <td className="py-2.5 px-3.5 text-[#10B981] font-bold">Yes</td>
                          <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                            លេខសម្គាល់ Order ផ្ទាល់ខ្លួនរបស់អ្នក (ការពារការបញ្ជាទិញស្ទួន Idempotency)
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">callback_url</td>
                          <td className="py-2.5 px-3.5 text-[#64748B]">string</td>
                          <td className="py-2.5 px-3.5 text-[#D97706] font-bold">Optional</td>
                          <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                            Webhook URL ដោយឡែកសម្រាប់ទទួល Callback លទ្ធផលនៃ Order នេះ (HTTPS)
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <CodeBlockBox
                    endpoint="create-order"
                    activeLang={activeLang}
                    setActiveLang={setActiveLang}
                    code={getExampleCode('create-order')}
                    copyCode={copyCode}
                    isCopied={copiedSection === 'create-order'}
                  />

                  <ResponseBlockBox
                    endpoint="orders"
                    successJson={RESPONSE_MOCKS.orders.success}
                    failedJson={RESPONSE_MOCKS.orders.failed}
                    successBadge="201 CREATED"
                    failedBadge="402 PAYMENT REQUIRED"
                    copyCode={copyCode}
                    isCopied={copiedSection?.startsWith('orders-res') ?? false}
                  />
                </div>
              </section>

              {/* Section 5: Games Catalog */}
              <section
                id="games"
                className="sakura-card scroll-mt-28 bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 rounded-2xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-purple-100 sakura-divider">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#7C3AED] text-white font-num font-extrabold text-sm flex items-center justify-center shadow-sm shadow-purple-500/25 shrink-0">
                      5
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                        បញ្ជីហ្គេម &amp; ស្តុក (Games Catalog)
                      </h2>
                      <p className="text-xs text-[#64748B] sakura-text-muted">
                        Live Stock, Product Codes &amp; Reseller Pricing
                      </p>
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F8F7FF] border border-purple-200/70 self-start sm:self-auto">
                    <span className="px-2 py-0.5 rounded-md bg-[#DCFCE7] text-[#10B981] font-mono font-extrabold text-[11px]">
                      GET
                    </span>
                    <span className="font-mono text-xs font-bold text-[#1E1B4B] sakura-text-main">
                      /api/v1/games
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyCode('ep-games', 'https://sakuraapi.lol/api/v1/games')
                      }
                      className="p-1 rounded-md text-[#64748B] hover:text-[#7C3AED] transition"
                      title="Copy Endpoint URL"
                    >
                      {copiedSection === 'ep-games' ? (
                        <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="text-xs sm:text-sm text-[#64748B] sakura-text-muted space-y-3 leading-relaxed">
                  <p>
                    ទាញយកបញ្ជីហ្គេម និងកញ្ចប់ពេជ្រទាំងអស់ដែលកំពុងដំណើរការ រួមទាំងតម្លៃ Reseller Cost ដើម្បីដាក់បញ្ចូលលើ Website ឬ Telegram Bot របស់អ្នកដោយស្វ័យប្រវត្តិ។
                  </p>

                  <CodeBlockBox
                    endpoint="get-games"
                    activeLang={activeLang}
                    setActiveLang={setActiveLang}
                    code={getExampleCode('get-games')}
                    copyCode={copyCode}
                    isCopied={copiedSection === 'get-games'}
                  />

                  <ResponseBlockBox
                    endpoint="games"
                    successJson={RESPONSE_MOCKS.games.success}
                    failedJson={RESPONSE_MOCKS.games.failed}
                    successBadge="200 OK"
                    failedBadge="503 MAINTENANCE"
                    copyCode={copyCode}
                    isCopied={copiedSection?.startsWith('games-res') ?? false}
                  />
                </div>
              </section>

              {/* Section 6: Webhook Callbacks */}
              <section
                id="webhooks"
                className="sakura-card scroll-mt-28 bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 rounded-2xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-purple-100 sakura-divider">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#7C3AED] text-white font-num font-extrabold text-sm flex items-center justify-center shadow-sm shadow-purple-500/25 shrink-0">
                      6
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                        Webhook Callbacks (ដំណឹងស្វ័យប្រវត្តិ)
                      </h2>
                      <p className="text-xs text-[#64748B] sakura-text-muted">
                        Real-time Outbound HTTP POST Callback (HMAC-SHA256)
                      </p>
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F8F7FF] border border-purple-200/70 self-start sm:self-auto">
                    <span className="px-2 py-0.5 rounded-md bg-[#EDE9FE] text-[#7C3AED] font-mono font-extrabold text-[11px]">
                      POST
                    </span>
                    <span className="font-mono text-xs font-bold text-[#1E1B4B] sakura-text-main">
                      [Your Webhook URL]
                    </span>
                  </div>
                </div>

                <div className="text-xs sm:text-sm text-[#64748B] sakura-text-muted space-y-4 leading-relaxed">
                  <p>
                    SakuraAPI ផ្ញើ <strong className="text-[#1E1B4B] sakura-text-main">HTTP POST Callback</strong> ដោយស្វ័យប្រវត្តិនូវរាល់ពេលដែល Order របស់អ្នកត្រូវបានបញ្ចប់ដោយ Provider (ស្ថានភាព{' '}
                    <strong className="text-[#10B981]">SUCCESS</strong> ឬ{' '}
                    <strong className="text-[#EF4444]">FAILED</strong>)។ អ្នកអាចកំណត់ Webhook URL និង Signing Secret នៅក្នុងទំព័រ{' '}
                    <Link href="/settings#api-config" className="text-[#7C3AED] font-bold hover:underline">
                      Settings (API &amp; Webhook)
                    </Link>
                    ។
                  </p>

                  {/* Webhook Headers Table */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                      <span>HTTP Headers ដែល SakuraAPI ផ្ញើទៅកាន់ Webhook របស់អ្នក៖</span>
                    </h4>
                    <div className="overflow-x-auto rounded-xl border border-purple-200/60 bg-white/60">
                      <table className="w-full text-left text-xs">
                        <thead className="sakura-subcard bg-[#F3E8FF]/60 text-[#64748B] uppercase text-[10px] font-extrabold tracking-wider border-b border-purple-200/60">
                          <tr>
                            <th className="py-2.5 px-3.5">Header Name</th>
                            <th className="py-2.5 px-3.5">Value Format</th>
                            <th className="py-2.5 px-3.5">Description</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-purple-100/80 font-mono text-[11px]">
                          <tr>
                            <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">Content-Type</td>
                            <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main">
                              application/json
                            </td>
                            <td className="py-2.5 px-3.5 text-[#64748B] font-sans">
                              ទម្រង់ទិន្នន័យជា JSON
                            </td>
                          </tr>
                          <tr>
                            <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">User-Agent</td>
                            <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main">
                              SakuraAPI-Callback/1.0
                            </td>
                            <td className="py-2.5 px-3.5 text-[#64748B] font-sans">
                              កូដសម្គាល់ SakuraAPI Dispatcher
                            </td>
                          </tr>
                          <tr>
                            <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">
                              X-Sakura-Signature
                            </td>
                            <td className="py-2.5 px-3.5 text-[#10B981] font-bold">
                              sha256=HMAC_SHA256(secret, rawBody)
                            </td>
                            <td className="py-2.5 px-3.5 text-[#64748B] font-sans">
                              ហត្ថលេខាសុវត្ថិភាពសម្រាប់ផ្ទៀងផ្ទាត់ថា Request មកពី SakuraAPI ពិតប្រាកដ
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* JSON Callback Payload */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main flex items-center gap-1.5">
                        <Code2 className="w-4 h-4 text-[#7C3AED]" />
                        <span>គំរូ JSON Callback Payload (ពេល Order ជោគជ័យ)៖</span>
                      </h4>
                      <button
                        type="button"
                        onClick={() =>
                          copyCode(
                            'webhook-payload',
                            `{\n  "event": "order.success",\n  "order_id": "SK-20261105-824277",\n  "reseller_order_id": "ORDER-100234",\n  "status": "SUCCESS",\n  "game": "Garena Free Fire",\n  "game_code": "free-fire",\n  "product": "Weekly Diamond Pass",\n  "product_code": "weeklylite",\n  "player_id": "7529178137",\n  "server_id": null,\n  "amount": "0.30",\n  "currency": "USD",\n  "failure_reason": null,\n  "timestamp": "2026-11-05T03:30:56.593Z"\n}`,
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#7C3AED] hover:underline"
                      >
                        {copiedSection === 'webhook-payload' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                            <span className="text-[#10B981]">Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy JSON</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-4 rounded-xl bg-[#1E1B4B] border border-purple-200/70 text-purple-100 font-mono text-xs overflow-x-auto leading-relaxed">
                      <code>{`{
  "event": "order.success",         // "order.success" ឬ "order.failed"
  "order_id": "SK-20261105-824277", // លេខ Order ក្នុង SakuraAPI
  "reseller_order_id": "ORDER-100234", // លេខសម្គាល់ដើមរបស់ Reseller
  "status": "SUCCESS",              // ស្ថានភាពចុងក្រោយ: "SUCCESS" ឬ "FAILED"
  "game": "Garena Free Fire",       // ឈ្មោះហ្គេម
  "game_code": "free-fire",         // កូដហ្គេម
  "product": "Weekly Diamond Pass", // ឈ្មោះកញ្ចប់
  "product_code": "weeklylite",     // កូដកញ្ចប់
  "player_id": "7529178137",        // Player ID / UID
  "server_id": null,                // Zone / Server ID (បើមាន)
  "amount": "0.30",                 // តម្លៃដែលបានកាត់ប្រាក់ ($ USD)
  "currency": "USD",
  "failure_reason": null,           // មូលហេតុប្រសិនបើបរាជ័យ (e.g. "Player ID not found")
  "timestamp": "2026-11-05T03:30:56.593Z"
}`}</code>
                    </pre>
                  </div>

                  {/* Signature Verification Code Sample */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main flex items-center gap-1.5">
                      <Terminal className="w-4 h-4 text-[#7C3AED]" />
                      <span>របៀបផ្ទៀងផ្ទាត់ HMAC-SHA256 Signature (Node.js Express)៖</span>
                    </h4>
                    <pre className="p-4 rounded-xl bg-[#1E1B4B] border border-purple-200/70 text-purple-100 font-mono text-xs overflow-x-auto leading-relaxed">
                      <code>{`const crypto = require('crypto');

app.post('/api/webhooks/sakura', express.json(), (req, res) => {
  const signature = req.headers['x-sakura-signature'];
  const secret = process.env.SAKURA_WEBHOOK_SECRET;

  const expectedSig = 'sha256=' + crypto.createHmac('sha256', secret)
    .update(JSON.stringify(req.body))
    .digest('hex');

  if (signature !== expectedSig) {
    return res.status(401).send('Invalid signature');
  }

  const { order_id, status, reseller_order_id } = req.body;
  if (status === 'SUCCESS') {
    // ផ្ដល់ទំនិញ ឬសម្គាល់ Order ថាបានជោគជ័យ
  }

  res.status(200).json({ ok: true });
});`}</code>
                    </pre>
                  </div>
                </div>
              </section>

              {/* Section 7: Standard Error Responses Dictionary */}
              <section
                id="errors"
                className="sakura-card scroll-mt-28 bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 rounded-2xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-4"
              >
                <div className="flex items-center gap-3 pb-2 border-b border-purple-100 sakura-divider">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#7C3AED] text-white font-num font-extrabold text-sm flex items-center justify-center shadow-sm shadow-purple-500/25 shrink-0">
                    7
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                      កូដកំហុសទូទៅ (Error Codes &amp; Responses)
                    </h2>
                    <p className="text-xs text-[#64748B] sakura-text-muted">
                      រចនាសម្ព័ន្ធនៃកំហុសស្តង់ដារដែលប្រព័ន្ធអាចបញ្ជូនត្រឡប់មកវិញ
                    </p>
                  </div>
                </div>

                <div className="text-xs sm:text-sm text-[#64748B] sakura-text-muted space-y-3 leading-relaxed">
                  <p>
                    SakuraAPI ប្រើប្រាស់ទម្រង់ JSON ស្តង់ដាររួមមួយសម្រាប់រាល់ Error Responses ដើម្បីងាយស្រួលចាប់ក្នុង Try/Catch block របស់អ្នក៖
                  </p>

                  <div className="overflow-x-auto rounded-xl border border-purple-200/60 bg-white/60">
                    <table className="w-full text-left text-xs">
                      <thead className="sakura-subcard bg-[#F3E8FF]/60 text-[#64748B] uppercase text-[10px] font-extrabold tracking-wider border-b border-purple-200/60">
                        <tr>
                          <th className="py-2.5 px-3.5">HTTP Status</th>
                          <th className="py-2.5 px-3.5">Error Code</th>
                          <th className="py-2.5 px-3.5">មូលហេតុ &amp; ដំណោះស្រាយ (Khmer Explanation)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-purple-100/80 font-mono text-[11px]">
                        <tr>
                          <td className="py-2.5 px-3.5 text-[#EF4444] font-bold">
                            401 Unauthorized
                          </td>
                          <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">
                            INVALID_API_KEY
                          </td>
                          <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                            API Key មិនត្រឹមត្រូវ ផុតកំណត់ ឬត្រូវបានលុបចោល (Revoked)។
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3.5 text-[#D97706] font-bold">
                            402 Payment Required
                          </td>
                          <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">
                            INSUFFICIENT_BALANCE
                          </td>
                          <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                            សមតុល្យក្នុងកាបូប Reseller មិនគ្រប់គ្រាន់សម្រាប់កុម្ម៉ង់កញ្ចប់នេះឡើយ។ សូមបញ្ចូលសមតុល្យបន្ថែម។
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3.5 text-[#D97706] font-bold">409 Conflict</td>
                          <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">
                            DUPLICATE_ORDER
                          </td>
                          <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                            លេខសម្គាល់{' '}
                            <code className="text-[#7C3AED] font-mono font-bold">
                              reseller_order_id
                            </code>{' '}
                            នេះត្រូវបានដំណើរការរួចរាល់ហើយ មិនអាចបញ្ជូនស្ទួនបានទេ។
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 px-3.5 text-[#EF4444] font-bold">
                            429 Too Many Requests
                          </td>
                          <td className="py-2.5 px-3.5 text-[#7C3AED] font-bold">RATE_LIMITED</td>
                          <td className="py-2.5 px-3.5 text-[#1E1B4B] sakura-text-main font-sans">
                            ចំនួន Requests លើសពីកូតាកំណត់ 100 requests / នាទី។ សូមពន្យារពេលបន្តិចមុនហៅម្ដងទៀត។
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </main>
      </div>

      <Footer />
    </div>
  );
}
