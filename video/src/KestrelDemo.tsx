import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { INTRO_DURATION, IntroCard } from './components/IntroCard';
import { ShowcaseStage } from './components/ShowcaseStage';
import { HudPill } from './components/HudPill';
import { OUTRO_DURATION, OUTRO_START, OutroCard } from './components/OutroCard';

export const FPS = 60;
export const WIDTH = 1280;
export const HEIGHT = 720;
export const TOTAL_FRAMES = OUTRO_START + OUTRO_DURATION; // 948 frames = 15.8s

export const KestrelDemo: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#090B0E' }}>
      {/* 3D Perspective Showcase (frames 96..862) */}
      <ShowcaseStage />

      {/* Sleek Floating HUD Callout Pills */}
      <HudPill />

      {/* Dynamic Intro Title Card (0.0s - 1.8s) */}
      <Sequence from={0} durationInFrames={INTRO_DURATION}>
        <IntroCard />
      </Sequence>

      {/* Outro Card (14.2s - 15.8s) */}
      <Sequence from={OUTRO_START} durationInFrames={OUTRO_DURATION}>
        <OutroCard />
      </Sequence>
    </AbsoluteFill>
  );
};
