import React from 'react';

export const KestrelLogo: React.FC<{ size?: number }> = ({ size = 48 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 64 64"
    width={size}
    height={size}
    style={{ display: 'block' }}
  >
    <path
      d="M8 10 L29 21 L29 31 L17 25 L29 40 L29 49 L8 19 L22 57 L37 40 L48 25 L59 18 L52 33 L39 45 L22 62 L22 45 L39 30 L46 26 L30 27 Z"
      fill="#E6EDF3"
    />
    <path d="M8 19 L29 32 L29 40 L17 31 L22 57 Z" fill="#06B6D4" />
  </svg>
);
