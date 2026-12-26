"use client";

import React from 'react';
import AccessRouteGuard from '../auth/AccessRouteGuard';

export default function AdminGuard({ children }) {
  return (
    <AccessRouteGuard require="admin" actionLabel="open the Admin Panel">
      {children}
    </AccessRouteGuard>
  );
}
