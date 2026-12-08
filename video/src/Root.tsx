import React from 'react';
import { Composition } from 'remotion';
import { KestrelDemo, TOTAL_FRAMES, FPS, WIDTH, HEIGHT } from './KestrelDemo';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="KestrelDemo"
      component={KestrelDemo}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
    />
  );
};
