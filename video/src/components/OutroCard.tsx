import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { KestrelLogo } from './KestrelLogo';

export const OUTRO_START = 852; // 14.2s
export const OUTRO_DURATION = 96; // 1.6s (ends at 15.8s)

export const OutroCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enterSpring = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 130 },
  });

  const badgeSpring = spring({
    frame: Math.max(0, frame - 10),
    fps,
    config: { damping: 16, stiffness: 150 },
  });

  const bgOpacity = interpolate(frame, [0, 16], [0, 1], {
    extrapolateRight: 'clamp',
  });

  const glowPulse = interpolate(frame, [0, 48, OUTRO_DURATION], [0.6, 1.05, 0.9], {
    extrapolateRight: 'clamp',
  });

  const textScale = interpolate(enterSpring, [0, 1], [1.08, 1]);
  const textY = interpolate(enterSpring, [0, 1], [16, 0]);
  const badgeY = interpolate(badgeSpring, [0, 1], [14, 0]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#090B0E',
        justifyContent: 'center',
        alignItems: 'center',
        opacity: bgOpacity,
      }}
    >
      {/* Glowing cyan accent */}
      <div
        style={{
          position: 'absolute',
          width: 680,
          height: 680,
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(6,182,212,0.30) 0%, rgba(6,182,212,0.08) 45%, rgba(9,11,14,0) 72%)',
          transform: `scale(${glowPulse})`,
          pointerEvents: 'none',
        }}
      />

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 24,
        }}
      >
        <div
          style={{
            transform: `translateY(${textY}px) scale(${textScale})`,
            opacity: enterSpring,
            textAlign: 'center',
          }}
        >
          <span
            style={{
              fontFamily:
                '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", sans-serif',
              fontSize: 52,
              fontWeight: 700,
              letterSpacing: '-0.035em',
              color: '#F8FAFC',
              lineHeight: 1.1,
              textShadow: '0 0 36px rgba(6, 182, 212, 0.25)',
            }}
          >
            Built in Rust.{' '}
            <span style={{ color: '#22D3EE' }}>Zero Latency.</span>
          </span>
        </div>

        {/* Kestrel badge */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 12,
            padding: '10px 20px',
            borderRadius: 999,
            backgroundColor: 'rgba(17, 21, 28, 0.85)',
            border: '1px solid rgba(6, 182, 212, 0.45)',
            boxShadow:
              '0 12px 32px rgba(0, 0, 0, 0.6), 0 0 24px rgba(6, 182, 212, 0.22)',
            transform: `translateY(${badgeY}px)`,
            opacity: badgeSpring,
          }}
        >
          <KestrelLogo size={24} />
          <span
            style={{
              fontFamily:
                '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", sans-serif',
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: '0.08em',
              color: '#E2E8F0',
            }}
          >
            KESTREL
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
