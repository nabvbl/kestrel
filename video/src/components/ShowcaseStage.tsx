import React from 'react';
import {
  AbsoluteFill,
  Easing,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
} from 'remotion';

const CARD_W = 1152;
const CARD_H = 580; // Exact 1920:968 ratio (cropping 32px top & 80px bottom)
const BASE_SCALE = CARD_W / 1920; // 0.6

interface Keyframe {
  frame: number;
  cardScale: number;
  rotX: number;
  rotY: number;
  zoom: number;
  panX: number;
  panY: number;
}

const KEYFRAMES: Keyframe[] = [
  { frame: 96, cardScale: 0.88, rotX: 6.0, rotY: 0.0, zoom: 1.0, panX: 0, panY: 0 },
  { frame: 132, cardScale: 1.0, rotX: 2.5, rotY: -1.5, zoom: 1.0, panX: 0, panY: 0 },
  { frame: 290, cardScale: 1.0, rotX: 2.0, rotY: -4.2, zoom: 1.18, panX: -65, panY: 38 },
  { frame: 480, cardScale: 1.0, rotX: 1.5, rotY: 3.6, zoom: 1.28, panX: -35, panY: 50 },
  { frame: 695, cardScale: 1.0, rotX: 2.5, rotY: -3.0, zoom: 1.35, panX: -125, panY: -10 },
  // Beat 4: establish full game window, then zoom 2.2x into top-middle 999... bar
  { frame: 740, cardScale: 1.0, rotX: 0.0, rotY: 0.0, zoom: 1.0, panX: 0, panY: 0 },
  { frame: 800, cardScale: 1.0, rotX: 1.5, rotY: 0.0, zoom: 2.2, panX: -12, panY: 335 },
  { frame: 842, cardScale: 1.0, rotX: 1.5, rotY: 0.0, zoom: 2.2, panX: -12, panY: 335 },
  { frame: 862, cardScale: 0.84, rotX: -5.0, rotY: 0.0, zoom: 1.4, panX: 0, panY: 0 },
];

const appleEase = Easing.bezier(0.25, 0.1, 0.25, 1.0);

function sampleCamera(frame: number) {
  if (frame <= KEYFRAMES[0].frame) return KEYFRAMES[0];
  const last = KEYFRAMES[KEYFRAMES.length - 1];
  if (frame >= last.frame) return last;

  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    const a = KEYFRAMES[i];
    const b = KEYFRAMES[i + 1];
    if (frame >= a.frame && frame <= b.frame) {
      const t = interpolate(frame, [a.frame, b.frame], [0, 1], {
        easing: appleEase,
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      const lerp = (v0: number, v1: number) => v0 + (v1 - v0) * t;
      const zoom = lerp(a.zoom, b.zoom);
      const rawPanX = lerp(a.panX, b.panX);
      const rawPanY = lerp(a.panY, b.panY);

      // Mathematically guarantee zoomed video stays 100% inside the glass card bounds
      const maxPanX = Math.max(0, (CARD_W * (zoom - 1)) / 2 - 1);
      const maxPanY = Math.max(0, (CARD_H * (zoom - 1)) / 2 - 1);
      const panX = Math.max(-maxPanX, Math.min(maxPanX, rawPanX));
      const panY = Math.max(-maxPanY, Math.min(maxPanY, rawPanY));

      return {
        frame,
        cardScale: lerp(a.cardScale, b.cardScale),
        rotX: lerp(a.rotX, b.rotX),
        rotY: lerp(a.rotY, b.rotY),
        zoom,
        panX,
        panY,
      };
    }
  }
  return last;
}

const VideoChapter: React.FC<{
  sourceStartSec: number;
  playbackRate: number;
}> = ({ sourceStartSec, playbackRate }) => {
  const src = staticFile('source.mp4');
  return (
    <div
      style={{
        width: 1920,
        height: 968,
        overflow: 'hidden',
        position: 'relative',
        backgroundColor: '#090B0E',
      }}
    >
      <OffthreadVideo
        src={src}
        startFrom={Math.round(sourceStartSec * 60)}
        playbackRate={playbackRate}
        muted
        style={{
          width: 1920,
          height: 1080,
          marginTop: -32,
          display: 'block',
        }}
      />
    </div>
  );
};

export const ShowcaseStage: React.FC = () => {
  const frame = useCurrentFrame();
  const cam = sampleCamera(frame);

  // Cross-fade in from Intro (96..112) and out to Outro (844..862)
  const enterOpacity = interpolate(frame, [96, 112], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const exitOpacity = interpolate(frame, [844, 862], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const stageOpacity = Math.min(enterOpacity, exitOpacity);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#090B0E',
        opacity: stageOpacity,
        perspective: 1200,
      }}
    >
      {/* Subtle ambient cyan stage glow behind the 3D card */}
      <div
        style={{
          position: 'absolute',
          top: 20,
          left: '50%',
          width: 980,
          height: 520,
          transform: 'translateX(-50%)',
          background:
            'radial-gradient(ellipse at center, rgba(6, 182, 212, 0.16) 0%, rgba(6, 182, 212, 0.04) 48%, rgba(9, 11, 14, 0) 75%)',
          pointerEvents: 'none',
        }}
      />

      {/* 3D Perspective Glass Card */}
      <div
        style={{
          position: 'absolute',
          top: 42,
          left: (1280 - CARD_W) / 2,
          width: CARD_W,
          height: CARD_H,
          borderRadius: 16,
          overflow: 'hidden',
          border: '1px solid rgba(6, 182, 212, 0.35)',
          boxShadow:
            '0 30px 70px rgba(0, 0, 0, 0.78), 0 0 48px rgba(6, 182, 212, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
          transform: `perspective(1200px) scale(${cam.cardScale}) rotateX(${cam.rotX}deg) rotateY(${cam.rotY}deg)`,
          transformStyle: 'preserve-3d',
          backgroundColor: '#0B0F14',
        }}
      >
        {/* Native 1920x968 viewport scaled by BASE_SCALE * zoom for razor-sharp zooms */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: 1920,
            height: 968,
            transformOrigin: 'center center',
            transform: `translate(-50%, -50%) translate3d(${cam.panX}px, ${cam.panY}px, 0) scale(${BASE_SCALE * cam.zoom})`,
          }}
        >
          {/* Beat 1 (1.6s–5.0s, frames 96..300): Source 00:00 @ 1.8x */}
          <Sequence from={96} durationInFrames={204} layout="none">
            <VideoChapter sourceStartSec={0.0} playbackRate={1.8} />
          </Sequence>

          {/* Beat 2 (5.0s–8.2s, frames 300..492): Source 07.5 @ 2.2x */}
          <Sequence from={300} durationInFrames={192} layout="none">
            <VideoChapter sourceStartSec={7.5} playbackRate={2.2} />
          </Sequence>

          {/* Beat 3 (8.2s–11.8s, frames 492..708): Source 17.5 @ 2.5x */}
          <Sequence from={492} durationInFrames={216} layout="none">
            <VideoChapter sourceStartSec={17.5} playbackRate={2.5} />
          </Sequence>

          {/* Beat 4 (11.8s–14.37s, frames 708..862): Source 34.0 @ 1.8x */}
          <Sequence from={708} durationInFrames={154} layout="none">
            <VideoChapter sourceStartSec={34.0} playbackRate={1.8} />
          </Sequence>
        </div>
      </div>
    </AbsoluteFill>
  );
};
