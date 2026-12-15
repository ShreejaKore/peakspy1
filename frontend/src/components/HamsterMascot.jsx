import React, { useEffect, useState } from 'react';
import { getAudioAmplitude, speakText } from '../api';

const GREETINGS = {
  en: 'Hi there! Tap Speak or Doubt Bell anytime—I am right here with you!',
  kn: 'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಜೊತೆ ಇದ್ದೇನೆ, ನಿಧಾನವಾಗಿ ಕಲಿಯೋಣ!',
  hi: 'नमस्ते! मैं आपके साथ हूँ, आइए आराम से सीखते हैं!',
  ta: 'வணக்கம்! நான் உங்களுடன் இருக்கிறேன், சேர்ந்து கற்போம்!',
  te: 'నమస్తే! నేను మీతో ఉన్నాను, నెమ్మదిగా నేర్చుకుందాం!',
  mr: 'नमस्कार! मी तुमच्या सोबत आहे, चला आरामात शिकूया!',
};

export default function HamsterMascot({
  state = 'idle', // 'idle' | 'speaking' | 'listening' | 'celebrating' | 'encouraging'
  language = 'en',
  size = 240,
  onTap,
}) {
  const [amp, setAmp] = useState(0);
  const [tickTime, setTickTime] = useState(0);
  const [waving, setWaving] = useState(false);

  useEffect(() => {
    let rafId = null;
    const tick = (now) => {
      setAmp(getAudioAmplitude());
      setTickTime(now * 0.001);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const isTalking = state === 'speaking' || amp > 0.04;
  const pulse = isTalking ? Math.max(amp, 0.35 + 0.35 * Math.abs(Math.sin(tickTime * 14))) : 0;

  // Periodic natural eye blink every ~3.8 seconds
  const blinkCycle = tickTime % 3.8;
  const eyeScaleY = blinkCycle > 3.65 ? 0.08 : 1;

  // Ear wiggle
  const earWiggle = state === 'listening' ? 8 : Math.sin(tickTime * 2.5) * 3;

  // Head tilt & body bounce
  const headTilt = state === 'listening' ? -7 : isTalking ? Math.sin(tickTime * 4) * 2.5 : Math.sin(tickTime * 1.4) * 1.2;
  const bodyHop = state === 'celebrating' ? -Math.abs(Math.sin(tickTime * 7)) * 16 : isTalking ? -Math.abs(Math.sin(tickTime * 5)) * 4 : Math.sin(tickTime * 2.2) * 2;

  // Rigged hoodie arms (#left-arm, #right-arm)
  let leftArmRot = Math.sin(tickTime * 1.8) * 3;
  let rightArmRot = -Math.sin(tickTime * 1.8) * 3;
  if (state === 'celebrating') {
    leftArmRot = 55 + Math.sin(tickTime * 10) * 12;
    rightArmRot = -55 - Math.sin(tickTime * 10) * 12;
  } else if (waving) {
    rightArmRot = -55 + Math.sin(tickTime * 12) * 18;
  } else if (state === 'listening') {
    rightArmRot = -42;
  } else if (isTalking) {
    leftArmRot = 14 + Math.sin(tickTime * 5.5) * 16;
    rightArmRot = -14 - Math.cos(tickTime * 5.5) * 16;
  }

  // Mouth morphing
  const mouthOpenH = isTalking ? Math.max(6, Math.min(24, pulse * 26)) : 4;

  const handleClick = async () => {
    setWaving(true);
    setTimeout(() => setWaving(false), 1600);
    if (onTap) {
      onTap();
    } else {
      await speakText(GREETINGS[language] || GREETINGS.en, language);
    }
  };

  return (
    <div
      onClick={handleClick}
      className="relative inline-flex cursor-pointer select-none items-center justify-center"
      style={{ width: size, height: size * 1.125 }}
      title="Tap your FLUENT Hamster!"
    >
      <svg
        viewBox="0 0 320 360"
        className="h-full w-full overflow-visible"
        aria-label="FLUENT Animated Hamster Mascot"
      >
        {/* Subtle Ground Contact Shadow */}
        <ellipse
          cx="160"
          cy="340"
          rx={state === 'celebrating' ? 56 : 74}
          ry="11"
          fill="#0F172A"
          opacity="0.14"
        />

        <g transform={`translate(0, ${bodyHop})`}>
          {/* Red-and-White Low-Top Sneakers */}
          <g id="sneakers">
            {/* Left Sneaker */}
            <g transform="translate(95, 294)">
              <rect x="0" y="12" width="54" height="28" rx="14" fill="#EF4444" stroke="#1E293B" strokeWidth="3.5" />
              <rect x="-2" y="30" width="58" height="11" rx="5.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="3" />
              <path d="M 12 24 Q 26 28 38 18" fill="none" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
              <line x1="22" y1="12" x2="34" y2="12" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
              <line x1="20" y1="18" x2="32" y2="18" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
            </g>
            {/* Right Sneaker */}
            <g transform="translate(171, 294)">
              <rect x="0" y="12" width="54" height="28" rx="14" fill="#EF4444" stroke="#1E293B" strokeWidth="3.5" />
              <rect x="-2" y="30" width="58" height="11" rx="5.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="3" />
              <path d="M 16 18 Q 28 28 42 24" fill="none" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
              <line x1="20" y1="12" x2="32" y2="12" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
              <line x1="22" y1="18" x2="34" y2="18" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
            </g>
          </g>

          {/* Left Hoodie Arm (#left-arm) */}
          <g id="left-arm" transform={`rotate(${leftArmRot}, 94, 196)`}>
            <path
              d="M 94 188 C 60 202, 54 242, 72 258 C 84 268, 102 254, 104 232 Z"
              fill="#0F766E"
              stroke="#1E293B"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <ellipse cx="78" cy="256" rx="13" ry="11" fill="#FDBA74" stroke="#1E293B" strokeWidth="3" />
          </g>

          {/* Right Hoodie Arm (#right-arm) */}
          <g id="right-arm" transform={`rotate(${rightArmRot}, 226, 196)`}>
            <path
              d="M 226 188 C 260 202, 266 242, 248 258 C 236 268, 218 254, 216 232 Z"
              fill="#0F766E"
              stroke="#1E293B"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <ellipse cx="242" cy="256" rx="13" ry="11" fill="#FDBA74" stroke="#1E293B" strokeWidth="3" />
          </g>

          {/* Dark Teal Hoodie Torso */}
          <g id="hoodie-body">
            <rect x="86" y="170" width="148" height="126" rx="54" fill="#0F766E" stroke="#1E293B" strokeWidth="4" />
            {/* Ribbed Hem */}
            <rect x="92" y="280" width="136" height="16" rx="8" fill="#115E59" stroke="#1E293B" strokeWidth="3.5" />
            {/* Front Kangaroo Pocket */}
            <path
              d="M 114 230 L 206 230 L 214 274 L 106 274 Z"
              fill="#115E59"
              stroke="#1E293B"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            {/* Hood Collar */}
            <path
              d="M 96 178 Q 160 208 224 178"
              fill="none"
              stroke="#134E4A"
              strokeWidth="12"
              strokeLinecap="round"
            />
            {/* Two Grey Drawstrings */}
            <line x1="138" y1="188" x2="134" y2="232" stroke="#CBD5E1" strokeWidth="5" strokeLinecap="round" />
            <line x1="182" y1="188" x2="186" y2="232" stroke="#CBD5E1" strokeWidth="5" strokeLinecap="round" />
          </g>

          {/* Head Group with Tilt */}
          <g id="head" transform={`rotate(${headTilt}, 160, 130)`}>
            {/* Left Ear (#left-ear) */}
            <g id="left-ear" transform={`rotate(${-earWiggle}, 92, 58)`}>
              <ellipse cx="86" cy="54" rx="26" ry="28" fill="#E68A3E" stroke="#1E293B" strokeWidth="4" />
              <ellipse cx="87" cy="56" rx="15" ry="17" fill="#FBCFE8" />
            </g>

            {/* Right Ear (#right-ear) */}
            <g id="right-ear" transform={`rotate(${earWiggle}, 228, 58)`}>
              <ellipse cx="234" cy="54" rx="26" ry="28" fill="#E68A3E" stroke="#1E293B" strokeWidth="4" />
              <ellipse cx="233" cy="56" rx="15" ry="17" fill="#FBCFE8" />
            </g>

            {/* Golden-Orange Fur Head + Spiky Tuft */}
            <path
              d="M 142 36 L 154 16 L 162 32 L 174 18 L 176 38"
              fill="#E68A3E"
              stroke="#1E293B"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <ellipse cx="160" cy="116" rx="86" ry="74" fill="#E68A3E" stroke="#1E293B" strokeWidth="4" />

            {/* White Puffy Cheeks & Muzzle */}
            <ellipse cx="122" cy="138" rx="44" ry="34" fill="#FFFDF9" />
            <ellipse cx="198" cy="138" rx="44" ry="34" fill="#FFFDF9" />
            <ellipse cx="160" cy="132" rx="34" ry="26" fill="#FFFDF9" />

            {/* Whiskers */}
            <g stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round">
              <line x1="76" y1="130" x2="104" y2="134" />
              <line x1="74" y1="142" x2="104" y2="142" />
              <line x1="244" y1="130" x2="216" y2="134" />
              <line x1="246" y1="142" x2="216" y2="142" />
            </g>

            {/* Big Glossy Anime Eyes with Blink & Sparkle Dots */}
            <g transform={`translate(122, 102) scale(1, ${eyeScaleY})`}>
              <ellipse cx="0" cy="0" rx="16" ry="19" fill="#0F172A" />
              <circle cx="-5" cy="-6" r="5.5" fill="#FFFFFF" />
              <circle cx="5" cy="5" r="2.5" fill="#FFFFFF" />
              <path d="M -14 -12 L -19 -17" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
            </g>
            <g transform={`translate(198, 102) scale(1, ${eyeScaleY})`}>
              <ellipse cx="0" cy="0" rx="16" ry="19" fill="#0F172A" />
              <circle cx="-5" cy="-6" r="5.5" fill="#FFFFFF" />
              <circle cx="5" cy="5" r="2.5" fill="#FFFFFF" />
              <path d="M 14 -12 L 19 -17" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
            </g>

            {/* Small Pink Nose */}
            <ellipse cx="160" cy="124" rx="11" ry="8" fill="#F472B6" stroke="#1E293B" strokeWidth="2.5" />

            {/* Real-Time Lip-Synced Mouth (#mouth-group) */}
            <g id="mouth-group" transform="translate(160, 146)">
              {isTalking ? (
                <g>
                  <ellipse cx="0" cy={mouthOpenH * 0.3} rx="18" ry={mouthOpenH * 0.65} fill="#7F1D1D" stroke="#1E293B" strokeWidth="3" />
                  <ellipse cx="0" cy={mouthOpenH * 0.6} rx="10" ry={mouthOpenH * 0.3} fill="#FB7185" />
                  <rect x="-7" y="-2" width="6.5" height="8" rx="1.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
                  <rect x="0.5" y="-2" width="6.5" height="8" rx="1.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
                </g>
              ) : (
                <g>
                  <path d="M -14 -2 Q 0 10 14 -2" fill="none" stroke="#1E293B" strokeWidth="3.5" strokeLinecap="round" />
                  <rect x="-6" y="1" width="5.5" height="6" rx="1" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
                  <rect x="0.5" y="1" width="5.5" height="6" rx="1" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
                </g>
              )}
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
