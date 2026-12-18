import { useCallback, useRef, useState } from 'react';
import {
  DriveAuthRequiredError,
  DriveUploadResult,
  getDriveAccessToken,
  googleDriveSignIn,
  uploadPhotoToProjectDrive,
} from '../lib/googleDrive';
import { ObraProject } from '../types';

export function useDrivePhotoUpload(project: ObraProject) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [authPromptFiles, setAuthPromptFiles] = useState<File[] | null>(null);
  const pendingCallbackRef = useRef<((results: DriveUploadResult[]) => void) | null>(null);

  const performUpload = useCallback(
    async (files: File[]): Promise<DriveUploadResult[]> => {
      const config = project.googleDriveConfig;
      if (!config?.enabled || !config.folderId) {
        throw new Error(
          'Vincule uma pasta do Google Drive a esta obra (no Painel Geral ou em Configurações) antes de inserir fotos. Nenhuma imagem é armazenada no banco de dados do app.'
        );
      }
      const results: DriveUploadResult[] = [];
      for (const file of files) {
        const uploaded = await uploadPhotoToProjectDrive({
          file,
          folderId: config.folderId,
          description: `MaisObra · Obra: ${project.nome}`,
        });
        results.push(uploaded);
      }
      return results;
    },
    [project.googleDriveConfig, project.nome]
  );

  const uploadFiles = useCallback(
    async (
      files: File[],
      onUploaded: (results: DriveUploadResult[]) => void
    ) => {
      setUploadError(null);
      if (!files.length) return;

      const config = project.googleDriveConfig;
      if (!config?.enabled || !config.folderId) {
        setUploadError(
          'Nenhuma foto pode ser salva no banco de dados. Peça ao Gestor para vincular uma pasta do Google Drive a esta obra no Painel Geral ou em Configurações.'
        );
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
    [performUpload, project.googleDriveConfig]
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
    isDriveConfigured: Boolean(project.googleDriveConfig?.enabled && project.googleDriveConfig?.folderId),
    expectedAccountEmail: project.googleDriveConfig?.accountEmail,
  };
}
