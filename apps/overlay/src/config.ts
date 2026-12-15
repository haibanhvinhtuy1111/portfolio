import type { BgMode, LayoutMode, ThemeId } from '@race/shared';

export interface OverlayUrlConfig {
  layout: LayoutMode;
  themeOverride: ThemeId | null;
  bg: BgMode;
  sound: boolean;
  wsUrl: string;
  demoMode: 'auto' | 'force' | 'off';
  width: number;
  height: number;
}

function parseTheme(val: string | null): ThemeId | null {
  if (val === 'neon' || val === 'desert' || val === 'snow') return val;
  return null;
}

function parseBg(val: string | null): BgMode {
  if (val === 'transparent' || val === 'green' || val === 'scene') return val;
  return 'scene';
}

export function parseOverlayConfig(): OverlayUrlConfig {
  const params = new URLSearchParams(window.location.search);
  const layout: LayoutMode = params.get('layout') === 'landscape' ? 'landscape' : 'portrait';
  const themeOverride = parseTheme(params.get('theme'));
  const bg = parseBg(params.get('bg'));
  const sound = params.get('sound') === '1';

  const demoParam = params.get('demo');
  const demoMode: OverlayUrlConfig['demoMode'] =
    demoParam === '1' ? 'force' : demoParam === '0' ? 'off' : 'auto';

  const explicitWs = params.get('ws');
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = explicitWs || `${proto}//${window.location.host}/ws`;

  return {
    layout,
    themeOverride,
    bg,
    sound,
    wsUrl,
    demoMode,
    width: layout === 'landscape' ? 1920 : 1080,
    height: layout === 'landscape' ? 1080 : 1920,
  };
}
