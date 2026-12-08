export const THEMES = {
  dark: {
    name: 'dark',
    panel: '#0D1117',
    border: '#30363D',
    pill: '#161B22',
    text: '#E6EDF3',
    muted: '#8B949E',
    faint: '#6E7681',
    tint: 0.16,
  },
  light: {
    name: 'light',
    panel: '#FFFFFF',
    border: '#D0D7DE',
    pill: '#F6F8FA',
    text: '#1F2328',
    muted: '#59636E',
    faint: '#818B98',
    tint: 0.1,
  },
};

const channel = (c) => {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

export function luminance(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/**
 * Brand color for an icon, swapped for the text color when its contrast with the panel
 * is too low (below about 3:1 on dark, 2:1 on light).
 */
export function iconColor(hex, theme) {
  const lum = luminance(hex);
  if (theme.name === 'dark' && lum < 0.12) return theme.text;
  if (theme.name === 'light' && lum > 0.5) return theme.text;
  return hex;
}

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
