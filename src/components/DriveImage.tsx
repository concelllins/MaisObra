import React, { useEffect, useState } from 'react';
import { HardDrive, Loader2 } from 'lucide-react';
import {
  DriveAuthSnapshot,
  extractDriveFileId,
  fetchDriveImageBlobUrl,
  getDriveAuthSnapshot,
  googleDriveSignIn,
  isDrivePhotoRef,
  subscribeDriveAuth,
} from '../lib/googleDrive';

interface DriveImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  compactFallback?: boolean;
  hideConnectCta?: boolean;
}

export const DriveImage: React.FC<DriveImageProps> = ({
  src,
  alt = '',
  className = '',
  compactFallback = false,
  hideConnectCta = false,
  onError,
  ...rest
}) => {
  const driveFileId = extractDriveFileId(src);
  const isDrive = isDrivePhotoRef(src) && Boolean(driveFileId);

  const [authSnap, setAuthSnap] = useState<DriveAuthSnapshot>(getDriveAuthSnapshot);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    if (!isDrive) return;
    return subscribeDriveAuth(setAuthSnap);
  }, [isDrive]);

  useEffect(() => {
    let active = true;
    if (!isDrive || !driveFileId) {
      setResolvedUrl(null);
      setLoading(false);
      setLoadError(false);
      return;
    }
    if (!authSnap.accessToken) {
      setResolvedUrl(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(false);
    fetchDriveImageBlobUrl(driveFileId)
      .then((blobUrl) => {
        if (!active) return;
        setResolvedUrl(blobUrl);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setResolvedUrl(null);
        setLoading(false);
        setLoadError(true);
      });

    return () => {
      active = false;
    };
  }, [isDrive, driveFileId, authSnap.accessToken]);

  if (!isDrive) {
    if (!src) return null;
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        className={className}
        onError={onError}
        {...rest}
      />
    );
  }

  if (resolvedUrl) {
    return (
      <img
        src={resolvedUrl}
        alt={alt}
        className={className}
        onError={(e) => {
          setLoadError(true);
          onError?.(e);
        }}
        {...rest}
      />
    );
  }

  const handleQuickConnect = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setConnecting(true);
    try {
      await googleDriveSignIn();
    } catch {
      // handled cleanly via UI state
    } finally {
      setConnecting(false);
    }
  };

  if (compactFallback) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-900/90 text-slate-200 ${className}`}
        title="Foto armazenada no Google Drive"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin text-blue-300" />
        ) : (
          <HardDrive className="h-4 w-4 text-blue-300" />
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 bg-slate-900 p-4 text-center text-slate-200 ${className}`}
    >
      {loading ? (
        <>
          <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
          <span className="text-[11px] font-medium text-slate-300">
            Carregando foto do Google Drive...
          </span>
        </>
      ) : (
        <>
          <HardDrive className="h-6 w-6 text-blue-400 shrink-0" />
          <span className="text-[11px] font-semibold text-white leading-tight">
            {loadError
              ? 'Sem acesso a esta foto no Google Drive'
              : 'Foto no Google Drive'}
          </span>
          {!hideConnectCta && authSnap.needsAuth && (
            <button
              type="button"
              disabled={connecting}
              onClick={handleQuickConnect}
              className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
            >
              {connecting ? 'Conectando...' : 'Conectar Google'}
            </button>
          )}
        </>
      )}
    </div>
  );
};
