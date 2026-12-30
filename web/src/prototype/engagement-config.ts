export type EngagementDeviceStyle = {
  backgroundColor: string;
  textColor: string;
  fontSize: number;
  fontWeight: number;
  radiusPx: number;
  title?: EngagementTextStyle;
  time?: EngagementTextStyle;
};

export type EngagementTextStyle = {
  color: string;
  fontSize: number;
  fontWeight: number;
};

export type CountdownConfig = {
  enabled: boolean;
  endsAt?: string;
  style: { desktop: EngagementDeviceStyle; mobile: EngagementDeviceStyle };
};

export type ScratchCardConfig = {
  enabled: boolean;
  style: { desktop: EngagementDeviceStyle; mobile: EngagementDeviceStyle };
};

const defaultDeviceStyle = (backgroundColor: string, textColor: string): EngagementDeviceStyle => ({
  backgroundColor,
  textColor,
  fontSize: 14,
  fontWeight: 700,
  radiusPx: 10,
  title: { color: textColor, fontSize: 13, fontWeight: 600 },
  time: { color: textColor, fontSize: 16, fontWeight: 700 },
});

export function defaultCountdownConfig(): CountdownConfig {
  return { enabled: false, style: { desktop: defaultDeviceStyle('#f1f5f3', '#171717'), mobile: defaultDeviceStyle('#f1f5f3', '#171717') } };
}

export function defaultScratchCardConfig(): ScratchCardConfig {
  return { enabled: false, style: { desktop: defaultDeviceStyle('#d9b765', '#4f3a12'), mobile: defaultDeviceStyle('#d9b765', '#4f3a12') } };
}

function normalizeDeviceStyle(value: Partial<EngagementDeviceStyle> | undefined, fallback: EngagementDeviceStyle): EngagementDeviceStyle {
  const normalizeText = (candidate: Partial<EngagementTextStyle> | undefined, fallbackText: EngagementTextStyle): EngagementTextStyle => ({
    color: typeof candidate?.color === 'string' ? candidate.color : fallbackText.color,
    fontSize: Number.isFinite(candidate?.fontSize) && Number(candidate?.fontSize) > 0 ? Number(candidate?.fontSize) : fallbackText.fontSize,
    fontWeight: Number.isFinite(candidate?.fontWeight) && Number(candidate?.fontWeight) >= 100 ? Number(candidate?.fontWeight) : fallbackText.fontWeight,
  });
  const fallbackTitle = fallback.title ?? { color: fallback.textColor, fontSize: 13, fontWeight: 600 };
  const fallbackTime = fallback.time ?? { color: fallback.textColor, fontSize: 16, fontWeight: 700 };
  return {
    backgroundColor: typeof value?.backgroundColor === 'string' ? value.backgroundColor : fallback.backgroundColor,
    textColor: typeof value?.textColor === 'string' ? value.textColor : fallback.textColor,
    fontSize: Number.isFinite(value?.fontSize) && Number(value?.fontSize) > 0 ? Number(value?.fontSize) : fallback.fontSize,
    fontWeight: Number.isFinite(value?.fontWeight) && Number(value?.fontWeight) >= 100 ? Number(value?.fontWeight) : fallback.fontWeight,
    radiusPx: Number.isFinite(value?.radiusPx) && Number(value?.radiusPx) >= 0 ? Number(value?.radiusPx) : fallback.radiusPx,
    title: normalizeText(value?.title, fallbackTitle),
    time: normalizeText(value?.time, fallbackTime),
  };
}

export function normalizeCountdownConfig(value: Partial<CountdownConfig> | undefined): CountdownConfig {
  const defaults = defaultCountdownConfig();
  return {
    enabled: value?.enabled === true,
    ...(typeof value?.endsAt === 'string' && value.endsAt ? { endsAt: value.endsAt } : {}),
    style: {
      desktop: normalizeDeviceStyle(value?.style?.desktop, defaults.style.desktop),
      mobile: normalizeDeviceStyle(value?.style?.mobile, defaults.style.mobile),
    },
  };
}

export function normalizeScratchCardConfig(value: Partial<ScratchCardConfig> | undefined): ScratchCardConfig {
  const defaults = defaultScratchCardConfig();
  return {
    enabled: value?.enabled === true,
    style: {
      desktop: normalizeDeviceStyle(value?.style?.desktop, defaults.style.desktop),
      mobile: normalizeDeviceStyle(value?.style?.mobile, defaults.style.mobile),
    },
  };
}

export function validateCountdownConfig(value: CountdownConfig): string {
  if (typeof value.enabled !== 'boolean') return 'Countdown enabled must be boolean.';
  if (!value.enabled) return '';
  if (!value.endsAt) return 'Countdown end time is required when enabled.';
  if (!Number.isFinite(Date.parse(value.endsAt))) return 'Countdown end time must be a valid end time.';
  return '';
}

export function validateScratchCardConfig(value: ScratchCardConfig): string {
  return typeof value.enabled === 'boolean' ? '' : 'Scratch card enabled must be boolean.';
}
