/**
 * CyberBlitz & CYBERMANIA branding configuration.
 *
 * Replaceable Organizer Logo Asset Location:
 *   public/assets/cyberblitz-logo.jpeg
 * Keep original proportions untouched (square-ish emblem with "CYBERBLITZ" wordmark).
 *
 * Primary Platform Logo Asset Location:
 *   public/assets/cybermania-logo.svg
 */
export const BRANDING = {
  platformName: 'CYBERMANIA',
  organizerName: 'CyberBlitz',
  eventDate: 'DEC 18, 2026',
  eventSubtitle: 'Live College Competitive Arena',
  logoPath: '/assets/cyberblitz-logo.jpeg',
  logoAlt: 'CyberBlitz Official Logo',
  cybermaniaLogoPath: '/assets/cybermania-logo.svg',
  cybermaniaLogoAlt: 'CYBERMANIA Arcade Mascot Logo',
} as const;
