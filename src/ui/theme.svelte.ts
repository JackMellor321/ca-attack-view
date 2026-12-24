/** Follows the device's light or dark setting until the person picks one. */

type Theme = 'light' | 'dark';

const KEY = 'ca-attack-view-theme';
// The build renders the start page outside a browser, where there's no matchMedia.
const device = globalThis.matchMedia?.('(prefers-color-scheme: dark)');

let chosen = $state<Theme | null>(readChoice());
let deviceTheme = $state<Theme>(device?.matches ? 'dark' : 'light');
device?.addEventListener('change', () => (deviceTheme = device.matches ? 'dark' : 'light'));

export const theme = {
  get current(): Theme {
    return chosen ?? deviceTheme;
  },
  toggle(): void {
    chosen = theme.current === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(KEY, chosen);
    } catch {
      // Storage can be turned off. The choice then lasts until the page closes.
    }
  },
};

function readChoice(): Theme | null {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : null;
  } catch {
    return null;
  }
}
