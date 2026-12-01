import { useEffect, useState } from 'react';
import { AppLanguage, DeviceType } from '../types';

export interface DeviceProfile {
  deviceType: DeviceType;
  orientation: 'portrait' | 'landscape';
  isTouch: boolean;
  width: number;
  height: number;
}

function detectDeviceProfile(): DeviceProfile {
  if (typeof window === 'undefined') {
    return {
      deviceType: 'desktop',
      orientation: 'landscape',
      isTouch: false,
      width: 1440,
      height: 900,
    };
  }

  const width = window.innerWidth || document.documentElement.clientWidth || 1440;
  const height = window.innerHeight || document.documentElement.clientHeight || 900;
  const orientation: 'portrait' | 'landscape' = width >= height ? 'landscape' : 'portrait';

  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasTouch =
    coarsePointer ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    'ontouchstart' in window;

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const uaMobile = /iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry/i.test(ua);
  const uaTablet =
    /iPad|Tablet|PlayBook|Silk/i.test(ua) ||
    (/Android/i.test(ua) && !/Mobile/i.test(ua)) ||
    (/Macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);

  const shortSide = Math.min(width, height);
  let deviceType: DeviceType = 'desktop';

  if (width < 768 || (uaMobile && width < 940) || (hasTouch && shortSide < 560 && width < 940)) {
    deviceType = 'mobile';
  } else if (
    width < 1024 ||
    (uaTablet && width <= 1366) ||
    (hasTouch && shortSide >= 560 && width <= 1280)
  ) {
    deviceType = 'tablet';
  } else {
    deviceType = 'desktop';
  }

  return {
    deviceType,
    orientation,
    isTouch: hasTouch,
    width,
    height,
  };
}

export function useDeviceProfile(): DeviceProfile {
  const [profile, setProfile] = useState<DeviceProfile>(() => detectDeviceProfile());

  useEffect(() => {
    let rafId = 0;

    const scheduleUpdate = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const next = detectDeviceProfile();
        setProfile((prev) =>
          prev.deviceType === next.deviceType &&
          prev.orientation === next.orientation &&
          prev.isTouch === next.isTouch &&
          prev.width === next.width &&
          prev.height === next.height
            ? prev
            : next
        );
      });
    };

    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('orientationchange', scheduleUpdate, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('orientationchange', scheduleUpdate);
      window.visualViewport?.removeEventListener('resize', scheduleUpdate);
    };
  }, []);

  return profile;
}

export function getDeviceLabel(deviceType: DeviceType, lang: AppLanguage): string {
  const labels: Record<AppLanguage, Record<DeviceType, string>> = {
    pt: {
      mobile: 'Celular (Smartphone)',
      tablet: 'Tablet',
      desktop: 'Computador (PC / Notebook)',
    },
    en: {
      mobile: 'Smartphone',
      tablet: 'Tablet',
      desktop: 'Desktop / Laptop PC',
    },
    es: {
      mobile: 'Celular (Smartphone)',
      tablet: 'Tablet',
      desktop: 'Computadora (PC)',
    },
  };
  return labels[lang][deviceType];
}
