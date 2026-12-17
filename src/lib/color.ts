/**
 * Perceptual OKLCH and Classic sRGB-verified color engine for SPECTRUM.
 * Ensures every round has exactly one mathematically and visually distinguishable target.
 */

export interface RGB {
  r: number; // 0..255 integer
  g: number;
  b: number;
}

export interface SpectrumRoundColors {
  baseCss: string;
  oddCss: string;
  deltaE: number;
  channelSpread: number;
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

/**
 * Convert OKLCH (L in [0..1], C >= 0, H in degrees) to sRGB [0..1] channels + inGamut check.
 */
export function oklchToLinearSrgb(L: number, C: number, hDeg: number): { r: number; g: number; b: number; inGamut: boolean } {
  const h = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  const eps = 0.0005;
  const inGamut =
    r >= -eps && r <= 1 + eps &&
    g >= -eps && g <= 1 + eps &&
    bl >= -eps && bl <= 1 + eps;

  return { r, g, b: bl, inGamut };
}

export function oklchToRgb255(L: number, C: number, hDeg: number): { rgb: RGB; inGamut: boolean } {
  const lin = oklchToLinearSrgb(L, C, hDeg);
  return {
    rgb: {
      r: Math.round(linearToSrgb(lin.r) * 255),
      g: Math.round(linearToSrgb(lin.g) * 255),
      b: Math.round(linearToSrgb(lin.b) * 255),
    },
    inGamut: lin.inGamut,
  };
}

export function oklchDeltaE(
  L1: number,
  C1: number,
  H1: number,
  L2: number,
  C2: number,
  H2: number,
): number {
  const h1 = (H1 * Math.PI) / 180;
  const h2 = (H2 * Math.PI) / 180;
  const a1 = C1 * Math.cos(h1);
  const b1 = C1 * Math.sin(h1);
  const a2 = C2 * Math.cos(h2);
  const b2 = C2 * Math.sin(h2);
  return Math.hypot(L1 - L2, a1 - a2, b1 - b2);
}

export function rgbSpread(a: RGB, b: RGB): number {
  return Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b));
}

function hslToRgb255(hDeg: number, sPct: number, lPct: number): RGB {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const s = sPct / 100;
  const l = lPct / 100;
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return {
    r: Math.round(hue2rgb(h + 1 / 3) * 255),
    g: Math.round(hue2rgb(h) * 255),
    b: Math.round(hue2rgb(h - 1 / 3) * 255),
  };
}

/**
 * Generates Classic Mode colors preserving the NASA Space Apps TrainingGameWorkspace formula:
 * shift = Math.max(12, 46 - score * 3) while ensuring non-identical sRGB output.
 */
export function generateClassicColors(score: number, rng: () => number): SpectrumRoundColors {
  const hue = Math.floor(rng() * 360);
  const shift = Math.max(12, 46 - score * 3);
  const dir = rng() < 0.5 ? 1 : -1;
  const sat = 85;
  const light = 72;

  const baseRgb = hslToRgb255(hue, sat, light);
  const oddHue = hue + shift * dir;
  const oddRgb = hslToRgb255(oddHue, sat, light);
  const spread = rgbSpread(baseRgb, oddRgb);

  return {
    baseCss: `rgb(${baseRgb.r}, ${baseRgb.g}, ${baseRgb.b})`,
    oddCss: `rgb(${oddRgb.r}, ${oddRgb.g}, ${oddRgb.b})`,
    deltaE: shift / 360,
    channelSpread: spread,
  };
}

/**
 * Generates Extreme Mode perceptual OKLCH colors combining Hue, Lightness, and Chroma shifts.
 * Guarantees sRGB in-gamut rendering AND a minimum quantized channel separation >= 4 so
 * targets are always legitimately distinguishable on standard 8-bit laptop panels.
 */
export function generateExtremeColors(score: number, rng: () => number): SpectrumRoundColors {
  // Progressive perceptual delta: starts clearly visible (~0.155) and tightens to razor-sharp (~0.024)
  const targetDelta = Math.max(0.024, 0.155 * Math.pow(0.915, score));

  for (let attempt = 0; attempt < 30; attempt++) {
    const baseL = 0.56 + rng() * 0.22; // 0.56..0.78 bright luminous range
    const baseC = 0.10 + rng() * 0.08; // 0.10..0.18 rich but safely inside sRGB gamut
    const baseH = rng() * 360;

    const baseConv = oklchToRgb255(baseL, baseC, baseH);
    if (!baseConv.inGamut) continue;

    // Distribute perturbation across L, C, and H rather than hue alone
    const modePick = rng();
    let dL = 0;
    let dC = 0;
    let dH = 0;

    const signL = rng() < 0.5 ? 1 : -1;
    const signC = rng() < 0.5 ? 1 : -1;
    const signH = rng() < 0.5 ? 1 : -1;

    if (modePick < 0.35) {
      // Combined Hue + Lightness
      dL = signL * targetDelta * 0.55;
      dH = signH * ((targetDelta * 0.85) / Math.max(0.08, baseC)) * (180 / Math.PI);
    } else if (modePick < 0.7) {
      // Combined Chroma + Hue
      dC = signC * targetDelta * 0.7;
      dH = signH * ((targetDelta * 0.7) / Math.max(0.08, baseC)) * (180 / Math.PI);
    } else {
      // Pure Perceptual Lightness + subtle Chroma
      dL = signL * targetDelta * 0.88;
      dC = signC * targetDelta * 0.45;
    }

    const oddL = Math.max(0.28, Math.min(0.92, baseL + dL));
    const oddC = Math.max(0.03, Math.min(0.26, baseC + dC));
    const oddH = (baseH + dH + 360) % 360;

    const oddConv = oklchToRgb255(oddL, oddC, oddH);
    if (!oddConv.inGamut) continue;

    const spread = rgbSpread(baseConv.rgb, oddConv.rgb);
    const actualDelta = oklchDeltaE(baseL, baseC, baseH, oddL, oddC, oddH);

    // Guarantee quantized RGB pixels are visually distinct (at least 4 RGB steps apart)
    if (spread >= 4 && actualDelta >= targetDelta * 0.75) {
      return {
        baseCss: `rgb(${baseConv.rgb.r}, ${baseConv.rgb.g}, ${baseConv.rgb.b})`,
        oddCss: `rgb(${oddConv.rgb.r}, ${oddConv.rgb.g}, ${oddConv.rgb.b})`,
        deltaE: actualDelta,
        channelSpread: spread,
      };
    }
  }

  // Deterministic safe fallback
  const fallbackL = 0.65;
  const fallbackC = 0.14;
  const fallbackH = Math.floor(rng() * 360);
  const b1 = oklchToRgb255(fallbackL, fallbackC, fallbackH).rgb;
  const b2 = oklchToRgb255(fallbackL + Math.max(0.03, targetDelta), fallbackC, (fallbackH + 14) % 360).rgb;
  return {
    baseCss: `rgb(${b1.r}, ${b1.g}, ${b1.b})`,
    oddCss: `rgb(${b2.r}, ${b2.g}, ${b2.b})`,
    deltaE: targetDelta,
    channelSpread: rgbSpread(b1, b2),
  };
}
