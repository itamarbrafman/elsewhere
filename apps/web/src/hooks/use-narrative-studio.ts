'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AddMemoryInput,
  AnswerDirectorNoteInput,
  CreateAlbumInput,
  GenerateScreenplayInput,
  MemoryAlbum,
  UpdateMemoryInput,
} from '@elsewhere/contracts';
import {
  addMemory,
  answerDirectorNote,
  ApiError,
  createAlbum,
  directAlbum,
  dismissDirectorNote,
  generateScreenplay,
  getAlbum,
  listAlbums,
  reorderMemories,
  updateMemory,
} from '@/services/album-service';

/** Every album change says which revision it was made against, so a stale view cannot overwrite newer work. */
type AlbumChange = { albumId: string; expectedRevision: number };

export function useAlbums() {
  return useQuery({ queryKey: ['albums'], queryFn: listAlbums });
}

export function useAlbum(albumId: string) {
  return useQuery({ queryKey: ['album', albumId], queryFn: () => getAlbum(albumId), enabled: Boolean(albumId) });
}

function useAlbumCommit() {
  const queryClient = useQueryClient();
  return (album: MemoryAlbum) => {
    queryClient.setQueryData(['album', album.id], album);
    void queryClient.invalidateQueries({ queryKey: ['albums'] });
    return album;
  };
}

function useConflictRecovery() {
  const queryClient = useQueryClient();
  return (error: Error, { albumId }: AlbumChange) => {
    if (!(error instanceof ApiError) || error.status !== 409) return;
    void queryClient.invalidateQueries({ queryKey: ['album', albumId] });
    void queryClient.invalidateQueries({ queryKey: ['albums'] });
  };
}

export function useCreateAlbum() {
  const commit = useAlbumCommit();
  return useMutation({ mutationFn: (input: CreateAlbumInput) => createAlbum(input), onSuccess: commit });
}

export function useAddMemory() {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({
    mutationFn: ({ albumId, input, expectedRevision }: AlbumChange & { input: AddMemoryInput }) =>
      addMemory(albumId, input, expectedRevision),
    onSuccess: commit,
    onError: recover,
  });
}

export function useUpdateMemory() {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({
    mutationFn: ({ albumId, memoryId, input, expectedRevision }: AlbumChange & { memoryId: string; input: UpdateMemoryInput }) =>
      updateMemory(albumId, memoryId, input, expectedRevision),
    onSuccess: commit,
    onError: recover,
  });
}

export function useReorderMemories() {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({
    mutationFn: ({ albumId, memoryIds, expectedRevision }: AlbumChange & { memoryIds: string[] }) =>
      reorderMemories(albumId, { memoryIds }, expectedRevision),
    onSuccess: commit,
    onError: recover,
  });
}

export function useDirectAlbum() {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({
    mutationFn: ({ albumId, expectedRevision }: AlbumChange) => directAlbum(albumId, expectedRevision),
    onSuccess: commit,
    onError: recover,
  });
}

export function useAnswerDirectorNote() {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({
    mutationFn: ({ albumId, noteId, input, expectedRevision }: AlbumChange & { noteId: string; input: AnswerDirectorNoteInput }) =>
      answerDirectorNote(albumId, noteId, input, expectedRevision),
    onSuccess: commit,
    onError: recover,
  });
}

export function useDismissDirectorNote() {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({
    mutationFn: ({ albumId, noteId, expectedRevision }: AlbumChange & { noteId: string }) =>
      dismissDirectorNote(albumId, noteId, expectedRevision),
    onSuccess: commit,
    onError: recover,
  });
}

export function useGenerateScreenplay() {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({
    mutationFn: ({ albumId, input, expectedRevision }: AlbumChange & { input: GenerateScreenplayInput }) =>
      generateScreenplay(albumId, input, expectedRevision),
    onSuccess: commit,
    onError: recover,
  });
}
