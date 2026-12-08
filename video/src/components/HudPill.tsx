import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

export interface BeatInfo {
  step: string;
  label: string;
  startFrame: number;
  endFrame: number;
}

export const BEATS: BeatInfo[] = [
  {
    step: '01',
    label: 'Attach & Multi-Core Scan (5,584)',
    startFrame: 108,
    endFrame: 300,
  },
  {
    step: '02',
    label: 'Delta Refinement \u2192 Hit Isolated',
    startFrame: 300,
    endFrame: 492,
  },
  {
    step: '03',
    label: 'Struct Peek, Pin & 25ms Freeze (999,999)',
    startFrame: 492,
    endFrame: 708,
  },
  {
    step: '04',
    label: 'Live Memory Locked In-Game',
    startFrame: 708,
    endFrame: 852,
  },
];

export const HudPill: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const activeBeat = BEATS.find(
    (b) => frame >= b.startFrame && frame < b.endFrame
  );

  if (!activeBeat) {
    return null;
  }

  const localFrame = frame - activeBeat.startFrame;
  const beatDuration = activeBeat.endFrame - activeBeat.startFrame;

  const enterSpring = spring({
    frame: localFrame,
    fps,
    config: { damping: 16, stiffness: 180 },
  });

  const exitOpacity = interpolate(
    localFrame,
    [beatDuration - 12, beatDuration],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  const exitY = interpolate(
    localFrame,
    [beatDuration - 12, beatDuration],
    [0, -8],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  const enterY = interpolate(enterSpring, [0, 1], [18, 0]);
  const opacity = Math.min(enterSpring, exitOpacity);

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 22,
        left: 0,
        right: 0,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 20,
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 12,
          padding: '10px 20px 10px 12px',
          borderRadius: 999,
          backgroundColor: 'rgba(17, 21, 28, 0.82)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: '1px solid #06B6D4',
          boxShadow:
            '0 10px 30px rgba(0, 0, 0, 0.55), 0 0 22px rgba(6, 182, 212, 0.22)',
          transform: `translateY(${enterY + exitY}px)`,
          opacity,
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '4px 9px',
            borderRadius: 999,
            backgroundColor: 'rgba(6, 182, 212, 0.16)',
            border: '1px solid rgba(6, 182, 212, 0.45)',
            color: '#22D3EE',
            fontFamily:
              '"JetBrains Mono", "SF Mono", "Cascadia Code", monospace',
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: '0.04em',
            lineHeight: 1,
          }}
        >
          {activeBeat.step}
        </span>
        <span
          style={{
            color: '#F1F5F9',
            fontFamily:
              '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", sans-serif',
            fontSize: 16,
            fontWeight: 600,
            letterSpacing: '-0.015em',
            lineHeight: 1.2,
            whiteSpace: 'nowrap',
          }}
        >
          {activeBeat.label}
        </span>
      </div>
    </div>
  );
};
