import React from 'react';

interface BrandMarkProps {
  className?: string;
  inverted?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  className = 'h-7 w-7',
  inverted = false,
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect
      x="1.5"
      y="1.5"
      width="29"
      height="29"
      rx="7"
      className={inverted ? 'fill-white/10 stroke-white/30' : 'fill-blue-700 stroke-blue-700'}
      strokeWidth="1.5"
    />
    <path
      d="M8.5 23V12.5L16 8.5L23.5 12.5V23"
      stroke="white"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M13 23V16.5H19V23"
      stroke="white"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7.5 23H24.5"
      stroke="white"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);
