"use client";

import React from 'react';
import { useRouter } from 'next/navigation';
import Stream from '../pages/Stream';
import AccessRouteGuard from '../components/auth/AccessRouteGuard';

export default function StreamPage() {
  const router = useRouter();

  return (
    <AccessRouteGuard require="watch" actionLabel="use local wireless streaming">
      <div className="min-h-screen text-white">
        <Stream onBack={() => router.push('/')} />
      </div>
    </AccessRouteGuard>
  );
}
