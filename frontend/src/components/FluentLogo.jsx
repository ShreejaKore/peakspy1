import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

const SHUFFLE_WORDS = [
  'ಫ್ಲೂಯೆಂಟ್',
  'फ्लूएंट',
  'ஃப்ளூயண்ட்',
  'ఫ్లూయెంట్',
  'फ्लूएंट',
  'FLUENT',
];

function MascotHeadSvg({ className = '', style = {} }) {
  return (
    <svg
      viewBox="0 0 220 190"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{ background: 'transparent', border: 'none', outline: 'none', boxShadow: 'none', ...style }}
      aria-hidden="true"
    >
      {/* Crown tuft */}
      <path d="M96 34 L103 14 L112 27 L122 14 L125 35 Z" fill="#E68A3E" stroke="#1E293B" strokeWidth="5" strokeLinejoin="round" />
      {/* Left & Right Ears */}
      <circle cx="52" cy="58" r="28" fill="#E68A3E" stroke="#1E293B" strokeWidth="5.5" />
      <circle cx="52" cy="58" r="15" fill="#FBCFE8" />
      <circle cx="168" cy="58" r="28" fill="#E68A3E" stroke="#1E293B" strokeWidth="5.5" />
      <circle cx="168" cy="58" r="15" fill="#FBCFE8" />
      {/* Teal Hoodie Collar & Shoulders */}
      <path d="M38 188 C42 155, 68 144, 110 144 C152 144, 178 155, 182 188 Z" fill="#0F766E" stroke="#1E293B" strokeWidth="5.5" strokeLinejoin="round" />
      <path d="M58 148 Q110 172 162 148" fill="#0B5550" stroke="#1E293B" strokeWidth="5" strokeLinecap="round" />
      {/* Drawstrings */}
      <line x1="94" y1="158" x2="94" y2="188" stroke="#E2E8F0" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="126" y1="158" x2="126" y2="188" stroke="#E2E8F0" strokeWidth="4.5" strokeLinecap="round" />
      {/* Head */}
      <ellipse cx="110" cy="96" rx="68" ry="60" fill="#E68A3E" stroke="#1E293B" strokeWidth="5.5" />
      {/* White Muzzle & Cheeks */}
      <path d="M46 104 C46 138, 74 152, 110 152 C146 152, 174 138, 174 104 C166 94, 146 92, 134 98 C122 86, 98 86, 86 98 C74 92, 54 94, 46 104 Z" fill="#FFFFFF" />
      {/* Eyes */}
      <circle cx="80" cy="86" r="13" fill="#0F172A" />
      <circle cx="76" cy="81" r="4.5" fill="#FFFFFF" />
      <circle cx="85" cy="90" r="2" fill="#FFFFFF" />
      <line x1="69" y1="76" x2="62" y2="70" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="140" cy="86" r="13" fill="#0F172A" />
      <circle cx="136" cy="81" r="4.5" fill="#FFFFFF" />
      <circle cx="145" cy="90" r="2" fill="#FFFFFF" />
      <line x1="151" y1="76" x2="158" y2="70" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
      {/* Nose */}
      <ellipse cx="110" cy="107" rx="9" ry="6.5" fill="#F472B6" stroke="#1E293B" strokeWidth="3" />
      {/* Smile & Buck Teeth */}
      <path d="M98 119 Q110 130 122 119" stroke="#1E293B" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <rect x="104" y="123" width="5.5" height="7" rx="1.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2.2" />
      <rect x="110.5" y="123" width="5.5" height="7" rx="1.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2.2" />
      {/* Whiskers */}
      <line x1="42" y1="110" x2="64" y2="112" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="40" y1="118" x2="64" y2="118" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="178" y1="110" x2="156" y2="112" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="180" y1="118" x2="156" y2="118" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export default function FluentLogo({ variant = 'brand', size = 'md', onHeroDone }) {
  const [phase, setPhase] = useState(variant === 'hero' ? 'shuffle' : 'locked');
  const [wordIdx, setWordIdx] = useState(0);
  const [uCoords, setUCoords] = useState(null);

  const containerRef = useRef(null);
  const uLetterRef = useRef(null);

  useEffect(() => {
    if (variant !== 'hero') return undefined;
    let idx = 0;
    const iv = setInterval(() => {
      idx += 1;
      if (idx >= SHUFFLE_WORDS.length - 1) {
        setWordIdx(SHUFFLE_WORDS.length - 1);
        clearInterval(iv);
        setTimeout(() => {
          setPhase('locked');
          if (onHeroDone) onHeroDone();
        }, 250);
      } else {
        setWordIdx(idx);
      }
    }, 320);
    return () => clearInterval(iv);
  }, [variant, onHeroDone]);

  const measureU = () => {
    if (!containerRef.current || !uLetterRef.current) return;
    const cRect = containerRef.current.getBoundingClientRect();
    const uRect = uLetterRef.current.getBoundingClientRect();
    if (cRect.width === 0 || uRect.width === 0) return;
    setUCoords({
      left: uRect.left - cRect.left + uRect.width * 0.5,
      top: uRect.top - cRect.top + uRect.height * 0.14,
      width: uRect.width * 0.74,
    });
  };

  useLayoutEffect(() => {
    measureU();
    let ro;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver(measureU);
      ro.observe(containerRef.current);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(measureU).catch(() => {});
    }
    window.addEventListener('resize', measureU);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', measureU);
    };
  }, [phase, size, variant]);

  if (variant === 'hero') {
    const isLocked = phase === 'locked';
    return (
      <div
        ref={containerRef}
        className="relative inline-flex items-center justify-center min-h-[260px] px-12 py-8 select-none"
      >
        {!isLocked && (
          <MascotHeadSvg
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: '250px',
              transform: 'translate(-50%, -50%)',
              opacity: 0.22,
              zIndex: 1,
              pointerEvents: 'none',
            }}
          />
        )}
        <div
          className="relative z-[2] text-center font-black tracking-[-0.02em] leading-none"
          style={{
            fontFamily: isLocked ? "'Dovde', 'Rubik Mono One', 'Archivo Black', sans-serif" : 'inherit',
            fontSize: 'clamp(3.5rem, 8vw, 5.75rem)',
            color: 'var(--text-primary, #18181B)',
          }}
        >
          {isLocked ? (
            <span className="fluent-wordmark" style={{ position: 'relative', display: 'inline-flex', alignItems: 'baseline' }}>
              <span>F</span>
              <span>L</span>
              <span ref={uLetterRef} style={{ position: 'relative', display: 'inline-block', lineHeight: 0.85 }}>
                U
                <MascotHeadSvg
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '14%',
                    width: '74%',
                    transform: 'translate(-50%, -50%)',
                    opacity: 1,
                    zIndex: 3,
                    pointerEvents: 'none',
                  }}
                />
              </span>
              <span>E</span>
              <span>N</span>
              <span>T</span>
            </span>
          ) : (
            <span>{SHUFFLE_WORDS[wordIdx]}</span>
          )}
        </div>
      </div>
    );
  }

  const sizeClass = size === 'sm' ? 'text-xl' : size === 'lg' ? 'text-4xl' : 'text-2xl';
  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center select-none pt-3"
    >
      <span
        className={`${sizeClass} fluent-wordmark inline-flex items-baseline font-black tracking-[-0.02em] leading-none`}
        style={{
          fontFamily: "'Dovde', 'Rubik Mono One', 'Archivo Black', sans-serif",
          color: 'var(--text-primary, #18181B)',
          position: 'relative',
        }}
      >
        <span>F</span>
        <span>L</span>
        <span ref={uLetterRef} style={{ position: 'relative', display: 'inline-block', lineHeight: 0.85 }}>
          U
          <MascotHeadSvg
            style={{
              position: 'absolute',
              left: '50%',
              top: '14%',
              width: '74%',
              transform: 'translate(-50%, -50%)',
              opacity: 1,
              zIndex: 3,
              pointerEvents: 'none',
            }}
          />
        </span>
        <span>E</span>
        <span>N</span>
        <span>T</span>
      </span>
    </div>
  );
}
