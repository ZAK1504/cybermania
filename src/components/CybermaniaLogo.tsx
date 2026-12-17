import React from 'react';
import { BRANDING } from '../config/branding';

export const CybermaniaLogo: React.FC<{ className?: string }> = ({ className = 'h-10 w-10' }) => {
  return (
    <img
      src={BRANDING.cybermaniaLogoPath}
      alt={BRANDING.cybermaniaLogoAlt}
      className={className}
      draggable={false}
    />
  );
};
