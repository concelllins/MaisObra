import { useCallback, useRef, useState } from 'react';
import {
  DriveAuthRequiredError,
  DriveUploadResult,
  getDriveAccessToken,
  googleDriveSignIn,
  uploadPhotoToProjectDrive,
} from '../lib/googleDrive';
import { GoogleDriveProjectConfig, ObraProject } from '../types';

export interface CustomDriveUploadOptions {
  driveConfig?: GoogleDriveProjectConfig;
  descriptionLabel?: string;
  missingConfigMessage?: string;
}

export function useDrivePhotoUpload(
  project: ObraProject,
  customOptions?: CustomDriveUploadOptions
) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [authPromptFiles, setAuthPromptFiles] = useState<File[] | null>(null);
  const pendingCallbackRef = useRef<((results: DriveUploadResult[]) => void) | null>(null);

  const activeConfig = customOptions ? customOptions.driveConfig : project.googleDriveConfig;
  const descLabel = customOptions?.descriptionLabel || `MaisObra · Obra: ${project.nome}`;
  const missingMsg =
    customOptions?.missingConfigMessage ||
    'Nenhuma foto pode ser salva no banco de dados. Peça ao Gestor para vincular uma pasta do Google Drive a esta obra no Painel Geral ou em Configurações.';

  const performUpload = useCallback(
    async (files: File[]): Promise<DriveUploadResult[]> => {
      if (!activeConfig?.enabled || !activeConfig.folderId) {
        throw new Error(missingMsg);
      }
      const results: DriveUploadResult[] = [];
      for (const file of files) {
        const uploaded = await uploadPhotoToProjectDrive({
          file,
          folderId: activeConfig.folderId,
          description: descLabel,
        });
        results.push(uploaded);
      }
      return results;
    },
    [activeConfig, descLabel, missingMsg]
  );

  const uploadFiles = useCallback(
    async (
      files: File[],
      onUploaded: (results: DriveUploadResult[]) => void
    ) => {
      setUploadError(null);
      if (!files.length) return;

      if (!activeConfig?.enabled || !activeConfig.folderId) {
        setUploadError(missingMsg);
        return;
      }

      if (!getDriveAccessToken()) {
        pendingCallbackRef.current = onUploaded;
        setAuthPromptFiles(files);
        return;
      }

      setUploading(true);
      try {
        const results = await performUpload(files);
        onUploaded(results);
      } catch (err) {
        if (err instanceof DriveAuthRequiredError) {
          pendingCallbackRef.current = onUploaded;
          setAuthPromptFiles(files);
          setUploadError(err.message);
        } else {
          setUploadError(
            err instanceof Error ? err.message : 'Erro ao enviar foto para o Google Drive.'
          );
        }
      } finally {
        setUploading(false);
      }
    },
    [activeConfig, missingMsg, performUpload]
  );

  const handleSignInAndUpload = useCallback(async () => {
    const files = authPromptFiles;
    const cb = pendingCallbackRef.current;
    if (!files || !cb) {
      setAuthPromptFiles(null);
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      await googleDriveSignIn();
      const results = await performUpload(files);
      setAuthPromptFiles(null);
      pendingCallbackRef.current = null;
      cb(results);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Não foi possível autenticar e enviar a foto ao Google Drive.'
      );
    } finally {
      setUploading(false);
    }
  }, [authPromptFiles, performUpload]);

  const cancelAuthPrompt = useCallback(() => {
    setAuthPromptFiles(null);
    pendingCallbackRef.current = null;
  }, []);

  return {
    uploading,
    uploadError,
    clearUploadError: () => setUploadError(null),
    uploadFiles,
    authPromptOpen: Boolean(authPromptFiles && authPromptFiles.length > 0),
    pendingFileCount: authPromptFiles?.length ?? 0,
    handleSignInAndUpload,
    cancelAuthPrompt,
    isDriveConfigured: Boolean(activeConfig?.enabled && activeConfig?.folderId),
    expectedAccountEmail: activeConfig?.accountEmail,
  };
}
