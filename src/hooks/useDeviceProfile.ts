import { useEffect, useState } from 'react';
import { AppLanguage, DeviceType } from '../types';

export type ResolutionTier =
  | 'mobile_fold_xs'
  | 'mobile_compact'
  | 'mobile_standard'
  | 'mobile_large'
  | 'mobile_wide'
  | 'tablet_portrait'
  | 'tablet_landscape'
  | 'laptop_hd'
  | 'desktop_fhd'
  | 'ultrawide_4k';

export type AdequacyStatus = 'ideal' | 'adaptado' | 'janela_reduzida';

export interface RecommendedScreenProfile {
  deviceClassification: string;
  recommendedResolution: string;
  recommendedLayout: 'mobile_app' | 'compact' | 'sidebar';
  recommendedLayoutLabel: string;
  adequacyStatus: AdequacyStatus;
  adequacyLabel: string;
  adequacyMessage: string;
}

export interface DeviceProfile {
  deviceType: DeviceType;
  orientation: 'portrait' | 'landscape';
  isTouch: boolean;
  width: number;
  height: number;
  screenWidth: number;
  screenHeight: number;
  physicalWidth: number;
  physicalHeight: number;
  dpr: number;
  resolutionTier: ResolutionTier;
  aspectRatioLabel: string;
}

function resolveResolutionTier(
  width: number,
  height: number,
  deviceType: DeviceType,
  orientation: 'portrait' | 'landscape'
): ResolutionTier {
  if (deviceType === 'mobile' || width < 768) {
    if (orientation === 'landscape' && width >= 481 && height <= 520) return 'mobile_wide';
    if (width < 360) return 'mobile_fold_xs';
    if (width < 390) return 'mobile_compact';
    if (width < 414) return 'mobile_standard';
    if (width <= 480) return 'mobile_large';
    return 'mobile_wide';
  }
  if (deviceType === 'tablet') {
    if (orientation === 'portrait' || width < 1024) return 'tablet_portrait';
    return 'tablet_landscape';
  }
  if (width < 1024) return 'tablet_portrait';
  if (width < 1280) return 'tablet_landscape';
  if (width < 1440) return 'laptop_hd';
  if (width < 1920) return 'desktop_fhd';
  return 'ultrawide_4k';
}

function computeAspectRatioLabel(w: number, h: number): string {
  if (w <= 0 || h <= 0) return '16:9';
  const ratio = w / h;
  if (Math.abs(ratio - 16 / 9) < 0.14) return '16:9';
  if (Math.abs(ratio - 16 / 10) < 0.1) return '16:10';
  if (Math.abs(ratio - 4 / 3) < 0.1) return '4:3';
  if (Math.abs(ratio - 21 / 9) < 0.25) return '21:9';
  if (ratio < 0.72) return '9:16';
  return ratio >= 1 ? `${ratio.toFixed(2)}:1` : `1:${(1 / ratio).toFixed(2)}`;
}

function detectDeviceProfile(): DeviceProfile {
  if (typeof window === 'undefined') {
    return {
      deviceType: 'desktop',
      orientation: 'landscape',
      isTouch: false,
      width: 1440,
      height: 900,
      screenWidth: 1920,
      screenHeight: 1080,
      physicalWidth: 1920,
      physicalHeight: 1080,
      dpr: 1,
      resolutionTier: 'desktop_fhd',
      aspectRatioLabel: '16:9',
    };
  }

  const vvWidth = window.visualViewport?.width;
  const vvHeight = window.visualViewport?.height;
  const width = Math.round(vvWidth || window.innerWidth || document.documentElement.clientWidth || 1440);
  const height = Math.round(vvHeight || window.innerHeight || document.documentElement.clientHeight || 900);
  const orientation: 'portrait' | 'landscape' = width >= height ? 'landscape' : 'portrait';

  const dpr = Math.round((window.devicePixelRatio || 1) * 100) / 100;
  const screenWidth = Math.round(window.screen?.width || width);
  const screenHeight = Math.round(window.screen?.height || height);
  const physicalWidth = Math.round(screenWidth * dpr);
  const physicalHeight = Math.round(screenHeight * dpr);

  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const finePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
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

  if (
    width < 768 ||
    (uaMobile && width < 960) ||
    (hasTouch && !finePointer && shortSide < 560 && width < 960)
  ) {
    deviceType = 'mobile';
  } else if (
    (width >= 768 && width < 1024 && (uaTablet || hasTouch)) ||
    (uaTablet && width <= 1366) ||
    (hasTouch && !finePointer && shortSide >= 560 && width <= 1280)
  ) {
    deviceType = 'tablet';
  } else {
    deviceType = 'desktop';
  }

  const resolutionTier = resolveResolutionTier(width, height, deviceType, orientation);

  return {
    deviceType,
    orientation,
    isTouch: hasTouch,
    width,
    height,
    screenWidth,
    screenHeight,
    physicalWidth,
    physicalHeight,
    dpr,
    resolutionTier,
    aspectRatioLabel: computeAspectRatioLabel(width, height),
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
          prev.height === next.height &&
          prev.screenWidth === next.screenWidth &&
          prev.screenHeight === next.screenHeight &&
          prev.dpr === next.dpr &&
          prev.resolutionTier === next.resolutionTier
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

export function getRecommendedScreenProfile(
  profile: DeviceProfile,
  lang: AppLanguage
): RecommendedScreenProfile {
  const { deviceType, orientation, width, height, screenWidth, dpr, resolutionTier } = profile;

  const isDesktopHardwareNarrowWindow =
    deviceType === 'desktop' && screenWidth >= 1200 && width < 1024;

  const isMobileTier =
    deviceType === 'mobile' ||
    resolutionTier === 'mobile_fold_xs' ||
    resolutionTier === 'mobile_compact' ||
    resolutionTier === 'mobile_standard' ||
    resolutionTier === 'mobile_large' ||
    resolutionTier === 'mobile_wide';

  if (isMobileTier) {
    const isLandscapePhone = orientation === 'landscape' && height <= 520;
    const isFoldXs = resolutionTier === 'mobile_fold_xs';
    const isCompact = resolutionTier === 'mobile_compact';
    const isLarge = resolutionTier === 'mobile_large';
    const isWide = resolutionTier === 'mobile_wide';

    if (isLandscapePhone) {
      return {
        deviceClassification:
          lang === 'en' ? 'Smartphone (Landscape)' : 'Celular em Modo Paisagem',
        recommendedResolution: '568×320 a 932×430 px (Paisagem Mobile)',
        recommendedLayout: 'mobile_app',
        recommendedLayoutLabel:
          lang === 'en'
            ? 'Compact Header + Inline Bottom Bar'
            : 'Cabeçalho Compacto + Barra em Linha',
        adequacyStatus: 'ideal',
        adequacyLabel: lang === 'en' ? 'Landscape Optimized' : 'Paisagem Otimizada',
        adequacyMessage:
          lang === 'en'
            ? 'Header and bottom bar compacted horizontally to preserve vertical workspace.'
            : 'Topo e barra inferior compactados em linha para liberar altura útil na rotação horizontal.',
      };
    }

    const classification = isFoldXs
      ? lang === 'en'
        ? 'Foldable Cover / Ultra-Compact (280–359px)'
        : 'Celular Dobrável / Ultra-Compacto (280–359px)'
      : isCompact
        ? lang === 'en'
          ? 'Compact Smartphone (360–389px)'
          : 'Celular Compacto (360–389px)'
        : isLarge
          ? lang === 'en'
            ? 'Large / Pro Max Smartphone (414–480px)'
            : 'Celular Grande / Pro Max / Ultra (414–480px)'
          : isWide
            ? lang === 'en'
              ? 'Foldable Inner / Wide Mobile (481–767px)'
              : 'Celular Tela Ampla / Dobrável Aberto (481–767px)'
            : lang === 'en'
              ? 'Standard Smartphone (390–413px)'
              : 'Celular Padrão (390–413px)';

    const recommendedRange = isFoldXs
      ? '280×653 a 359×882 px (Compatível 100%)'
      : isCompact
        ? '360×800 a 375×812 px (Escala 100%)'
        : isLarge
          ? '414×896 a 440×956 px (Escala 100%)'
          : isWide
            ? '540×720 a 767×960 px (Tela Interna)'
            : '390×844 a 412×915 px (Escala 100%)';

    return {
      deviceClassification: classification,
      recommendedResolution: recommendedRange,
      recommendedLayout: 'mobile_app',
      recommendedLayoutLabel:
        lang === 'en'
          ? 'Bottom Tab Navigation + Drawer'
          : lang === 'es'
            ? 'Navegación Inferior + Menú'
            : 'Barra Inferior + Menu Mobile',
      adequacyStatus: isFoldXs ? 'adaptado' : 'ideal',
      adequacyLabel: isFoldXs
        ? lang === 'en'
          ? 'Ultra-Compact Adapted'
          : 'Ultra-Compacto Adaptado'
        : isWide
          ? lang === 'en'
            ? 'Wide Mobile Framing'
            : 'Enquadramento Expandido'
          : lang === 'en'
            ? 'Ideal Framing'
            : 'Enquadramento Ideal',
      adequacyMessage: isFoldXs
        ? 'Grade, fontes e barra inferior ajustadas automaticamente para 280–359px sem rolagem lateral.'
        : 'Suporte adaptativo completo para todas as resoluções de celulares (280px a 767px e paisagem).',
    };
  }

  if (deviceType === 'tablet' || resolutionTier === 'tablet_portrait') {
    const isPortrait = orientation === 'portrait' || width < 1024;
    return {
      deviceClassification:
        lang === 'en'
          ? isPortrait
            ? 'Tablet (Portrait)'
            : 'Tablet (Landscape)'
          : isPortrait
            ? 'Tablet (Retrato)'
            : 'Tablet (Paisagem)',
      recommendedResolution: isPortrait
        ? '768×1024 a 834×1194 px'
        : '1024×768 a 1366×1024 px',
      recommendedLayout: 'compact',
      recommendedLayoutLabel:
        lang === 'en'
          ? 'Compact Rail + Collapsible Topics'
          : 'Barra Compacta + Tópicos Opcionais',
      adequacyStatus: isDesktopHardwareNarrowWindow ? 'janela_reduzida' : 'ideal',
      adequacyLabel: isDesktopHardwareNarrowWindow
        ? 'Janela Reduzida no PC'
        : isPortrait
          ? 'Adaptado (Retrato)'
          : 'Enquadramento Ideal',
      adequacyMessage: isDesktopHardwareNarrowWindow
        ? `Sua tela suporta até ${profile.screenWidth}×${profile.screenHeight}px. Maximize a janela (>= 1280px) para liberar a barra lateral completa.`
        : 'Barra lateral compacta em ícones libera largura total para cronogramas e tabelas no tablet.',
    };
  }

  if (resolutionTier === 'tablet_landscape' || resolutionTier === 'laptop_hd') {
    const scalePct = Math.round(dpr * 100);
    return {
      deviceClassification:
        width < 1280 ? 'Notebook Compacto / Janela Dividida' : 'Notebook HD / HD+',
      recommendedResolution: '1366×768 a 1600×900 px (ou 1920×1080 a 125%)',
      recommendedLayout: width < 1340 ? 'compact' : 'sidebar',
      recommendedLayoutLabel:
        width < 1340 ? 'Barra Lateral Compacta Automática' : 'Barra Lateral Completa',
      adequacyStatus: width < 1280 ? 'adaptado' : 'ideal',
      adequacyLabel:
        width < 1280
          ? `Adaptado (${width}px · Escala ${scalePct}%)`
          : 'Enquadramento Ideal',
      adequacyMessage:
        width < 1340
          ? 'Menu principal compactado automaticamente para preservar espaço útil nas tabelas financeiras e cronogramas.'
          : 'Proporção equilibrada para exibir menu lateral, tópicos e painéis em multi-colunas.',
    };
  }

  const is4k = resolutionTier === 'ultrawide_4k';
  return {
    deviceClassification: is4k ? 'Monitor Full HD / QHD / 4K' : 'Desktop / Notebook Full HD',
    recommendedResolution: is4k ? '1920×1080 a 3840×2160 px' : '1440×900 a 1920×1080 px',
    recommendedLayout: 'sidebar',
    recommendedLayoutLabel: 'Barra Lateral Completa + Painel de Tópicos',
    adequacyStatus: 'ideal',
    adequacyLabel: 'Resolução Ideal',
    adequacyMessage: is4k
      ? 'Área útil expandida (até 1920px) com painéis lado a lado e leitura em alta definição.'
      : 'Resolução ideal para operação executiva simultânea com menu, tópicos e grades completas.',
  };
}
