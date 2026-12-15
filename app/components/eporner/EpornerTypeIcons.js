"use client";

import React from 'react';

export function EpornerTypeIcon({ typeId, size = 14, className = '' }) {
  if (typeId === 'gay') {
    // Interlocked double male (Mars) symbol
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <circle cx="9" cy="14" r="4.5" />
        <path d="M12.2 10.8 16.5 6.5" />
        <path d="M13 6.5h3.5V10" />
        <circle cx="15" cy="14" r="4.5" />
        <path d="M18.2 10.8 21.5 7.5" />
        <path d="M18.5 7.5h3v3" />
      </svg>
    );
  }

  if (typeId === 'lesbian') {
    // Interlocked double female (Venus) symbol
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <circle cx="9" cy="9" r="4.5" />
        <path d="M9 13.5v7" />
        <path d="M6.5 17.5h5" />
        <circle cx="15" cy="9" r="4.5" />
        <path d="M15 13.5v7" />
        <path d="M12.5 17.5h5" />
      </svg>
    );
  }

  if (typeId === 'trans') {
    // Transgender symbol
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4.5" />
        <path d="M15.2 8.8 20 4" />
        <path d="M16.5 4H20v3.5" />
        <path d="M8.8 8.8 4 4" />
        <path d="M4 7.5V4h3.5" />
        <path d="M4.5 7.5 7.5 4.5" />
        <path d="M12 16.5V22" />
        <path d="M9.5 19.5h5" />
      </svg>
    );
  }

  // Straight (male + female interlocked symbol)
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="9" cy="13" r="4.2" />
      <path d="M9 17.2V22" />
      <path d="M6.8 19.8h4.4" />
      <circle cx="14.8" cy="11" r="4.2" />
      <path d="M17.8 8 21 4.8" />
      <path d="M17.5 4.8H21v3.5" />
    </svg>
  );
}
