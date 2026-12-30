"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Horizontal scrolling row with desktop hover-only left/right black vignette
 * edge chevrons. Mobile keeps native touch scrolling with no arrow overlays.
 */
export default function HorizontalScrollRow({
  children,
  className = '',
  scrollStepRatio = 0.78,
  leftTitle = 'Scroll left',
  rightTitle = 'Scroll right',
  onMouseDown,
  onMouseMove,
  onMouseUp,
  onMouseLeave,
  innerRef,
}) {
  const localRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const setRef = useCallback(
    (node) => {
      localRef.current = node;
      if (typeof innerRef === 'function') {
        innerRef(node);
      } else if (innerRef && typeof innerRef === 'object') {
        innerRef.current = node;
      }
    },
    [innerRef]
  );

  const updateScrollBounds = useCallback(() => {
    const el = localRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = localRef.current;
    if (!el) return undefined;

    updateScrollBounds();

    const handleScroll = () => updateScrollBounds();
    el.addEventListener('scroll', handleScroll, { passive: true });

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => updateScrollBounds());
      resizeObserver.observe(el);
    }

    let mutationObserver = null;
    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(() => updateScrollBounds());
      mutationObserver.observe(el, { childList: true });
    }

    window.addEventListener('resize', updateScrollBounds);
    const rafId = window.requestAnimationFrame(updateScrollBounds);

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', updateScrollBounds);
      if (resizeObserver) resizeObserver.disconnect();
      if (mutationObserver) mutationObserver.disconnect();
    };
  }, [updateScrollBounds]);

  const scrollByDirection = (direction) => {
    const el = localRef.current;
    if (!el) return;
    const delta = el.clientWidth * scrollStepRatio;
    el.scrollTo({
      left: direction === 'left' ? el.scrollLeft - delta : el.scrollLeft + delta,
      behavior: 'smooth',
    });
  };

  const trackClassName = `${className.replace(/\boverflow-x-auto\b/g, '').trim()} overflow-x-auto sm:overflow-x-hidden`.trim();

  return (
    <div className="relative group/row">
      {/* Left Hover Vignette & Chevron (Desktop only) */}
      <div
        className={`hidden sm:flex items-center justify-start pointer-events-none absolute inset-y-0 left-0 w-16 md:w-20 z-20 bg-gradient-to-r from-black via-black/65 to-transparent transition-opacity duration-200 ${
          canScrollLeft ? 'opacity-0 group-hover/row:opacity-100' : 'opacity-0'
        }`}
      >
        <button
          type="button"
          onClick={() => scrollByDirection('left')}
          aria-label={leftTitle}
          title={leftTitle}
          tabIndex={canScrollLeft ? 0 : -1}
          className={`h-full w-11 md:w-12 flex items-center justify-start pl-1.5 md:pl-2 text-white/90 hover:text-white transition-transform duration-150 hover:scale-110 active:scale-95 focus-visible:outline-none ${
            canScrollLeft ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
          }`}
        >
          <ChevronLeft size={28} strokeWidth={2.25} className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]" />
        </button>
      </div>

      {/* Scrollable Track (Desktop: chevron-only via sm:overflow-x-hidden; Mobile: native touch scroll) */}
      <div
        ref={setRef}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseLeave}
        className={trackClassName}
      >
        {children}
      </div>

      {/* Right Hover Vignette & Chevron (Desktop only) */}
      <div
        className={`hidden sm:flex items-center justify-end pointer-events-none absolute inset-y-0 right-0 w-16 md:w-20 z-20 bg-gradient-to-l from-black via-black/65 to-transparent transition-opacity duration-200 ${
          canScrollRight ? 'opacity-0 group-hover/row:opacity-100' : 'opacity-0'
        }`}
      >
        <button
          type="button"
          onClick={() => scrollByDirection('right')}
          aria-label={rightTitle}
          title={rightTitle}
          tabIndex={canScrollRight ? 0 : -1}
          className={`h-full w-11 md:w-12 flex items-center justify-end pr-1.5 md:pr-2 text-white/90 hover:text-white transition-transform duration-150 hover:scale-110 active:scale-95 focus-visible:outline-none ${
            canScrollRight ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
          }`}
        >
          <ChevronRight size={28} strokeWidth={2.25} className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]" />
        </button>
      </div>
    </div>
  );
}
