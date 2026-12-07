import { Capacitor } from '@capacitor/core';

const COLORS = { light: '#f4f5f8', dark: '#0e1014' };

function isDark(mode) {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** mode: 'auto' | 'light' | 'dark'. В режиме «auto» тема следует за настройками Android. */
export async function applyTheme(mode = 'auto') {
  document.documentElement.dataset.theme = mode;
  const dark = isDark(mode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? COLORS.dark : COLORS.light);
  if (Capacitor.isNativePlatform()) {
    try {
      const { StatusBar, Style } = await import('@capacitor/status-bar');
      await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
      if (Capacitor.getPlatform() === 'android') await StatusBar.setBackgroundColor({ color: dark ? COLORS.dark : COLORS.light });
    } catch {
      /* строка состояния не критична */
    }
  }
}

export function watchSystemTheme(getMode) {
  if (!window.matchMedia) return;
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (getMode() === 'auto') applyTheme('auto');
  });
}
