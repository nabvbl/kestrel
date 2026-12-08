import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { KestrelLogo } from './KestrelLogo';

export const INTRO_DURATION = 108; // 1.8s at 60fps

export const IntroCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Kinetic title snap-in
  const titleSpring = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 140 },
  });

  // Subtitle follows 12 frames later
  const subtitleSpring = spring({
    frame: Math.max(0, frame - 12),
    fps,
    config: { damping: 16, stiffness: 160 },
  });

  // Animated radial cyan glow pulse
  const glowScale = interpolate(frame, [0, 75, INTRO_DURATION], [0.7, 1.08, 1.4], {
    extrapolateRight: 'clamp',
  });
  const glowOpacity = interpolate(frame, [0, 20, 82, INTRO_DURATION], [0, 0.42, 0.35, 0], {
    extrapolateRight: 'clamp',
  });

  // Smooth 3D zoom-through transition into the main showcase (last 22 frames)
  const exitProgress = interpolate(frame, [84, INTRO_DURATION], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const exitEase = exitProgress * exitProgress * (3 - 2 * exitProgress);

  const containerScale = interpolate(exitEase, [0, 1], [1, 1.45]);
  const containerOpacity = interpolate(exitEase, [0, 0.7, 1], [1, 0.6, 0]);
  const containerTranslateZ = interpolate(exitEase, [0, 1], [0, 180]);

  const titleY = interpolate(titleSpring, [0, 1], [28, 0]);
  const titleScale = interpolate(titleSpring, [0, 1], [0.9, 1]);
  const subtitleY = interpolate(subtitleSpring, [0, 1], [16, 0]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#090B0E',
        justifyContent: 'center',
        alignItems: 'center',
        perspective: 1200,
        opacity: containerOpacity,
      }}
    >
      {/* Animated radial cyan glow */}
      <div
        style={{
          position: 'absolute',
          width: 760,
          height: 760,
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(6,182,212,0.36) 0%, rgba(6,182,212,0.10) 42%, rgba(9,11,14,0) 72%)',
          transform: `scale(${glowScale})`,
          opacity: glowOpacity,
          pointerEvents: 'none',
        }}
      />

      {/* 3D zoom-through content */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          transform: `translateZ(${containerTranslateZ}px) scale(${containerScale})`,
          transformStyle: 'preserve-3d',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 20,
            transform: `translateY(${titleY}px) scale(${titleScale})`,
            opacity: titleSpring,
          }}
        >
          <KestrelLogo size={62} />
          <span
            style={{
              fontFamily:
                '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", sans-serif',
              fontSize: 82,
              fontWeight: 800,
              letterSpacing: '-0.04em',
              color: '#F8FAFC',
              lineHeight: 1,
              textShadow: '0 0 40px rgba(6, 182, 212, 0.28)',
            }}
          >
            KESTREL
          </span>
        </div>

        <div
          style={{
            marginTop: 18,
            transform: `translateY(${subtitleY}px)`,
            opacity: subtitleSpring,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div
            style={{
              width: 24,
              height: 2,
              backgroundColor: '#06B6D4',
              boxShadow: '0 0 12px #06B6D4',
            }}
          />
          <span
            style={{
              fontFamily:
                '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", sans-serif',
              fontSize: 26,
              fontWeight: 500,
              letterSpacing: '-0.02em',
              color: '#94A3B8',
            }}
          >
            Real-Time Memory Engine.
          </span>
          <div
            style={{
              width: 24,
              height: 2,
              backgroundColor: '#06B6D4',
              boxShadow: '0 0 12px #06B6D4',
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};
