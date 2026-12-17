'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AddMemoriesInput,
  AddMemoryInput,
  AlbumSummary,
  AnswerDirectorNoteInput,
  AnswerNotQuiteInput,
  CreateAlbumInput,
  GenerateScreenplayInput,
  MemoryAlbum,
  ReviewScreenplayLineInput,
  UpdateMemoryInput,
  UpdateNotebookPersonInput,
} from '@elsewhere/contracts';
import {
  addMemories,
  addMemory,
  answerDirectorNote,
  answerNotQuite,
  ApiError,
  askNextQuestion,
  buildNotebook,
  createAlbum,
  deleteAlbum,
  deleteMemory,
  directAlbum,
  dismissDirectorNote,
  draftMemories,
  editDirectorAnswer,
  generateScreenplay,
  getAlbum,
  listAlbums,
  listRecentMemories,
  reorderMemories,
  reviewNotebookLine,
  reviewScreenplayLine,
  tellStory,
  updateMemory,
  updateNotebookPerson,
  uploadPhoto,
  type NotebookLineAction,
} from '@/services/album-service';

/** Every album change says which revision it was made against, so a stale view cannot overwrite newer work. */
type AlbumChange = { albumId: string; expectedRevision: number };

export function useAlbums() {
  return useQuery({ queryKey: ['albums'], queryFn: listAlbums });
}

export function useAlbum(albumId: string) {
  return useQuery({ queryKey: ['album', albumId], queryFn: () => getAlbum(albumId), enabled: Boolean(albumId) });
}

export function useRecentMemories() {
  return useQuery({ queryKey: ['recent-memories'], queryFn: listRecentMemories });
}

/** Loads an album on demand (from the cache when it is there), for opening a memory that lives in another album. */
export function useLoadAlbum() {
  const queryClient = useQueryClient();
  return (albumId: string) => queryClient.fetchQuery({ queryKey: ['album', albumId], queryFn: () => getAlbum(albumId) });
}

function useAlbumCommit() {
  const queryClient = useQueryClient();
  return (album: MemoryAlbum) => {
    queryClient.setQueryData(['album', album.id], album);
    void queryClient.invalidateQueries({ queryKey: ['albums'] });
    void queryClient.invalidateQueries({ queryKey: ['recent-memories'] });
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

export function useDeleteAlbum() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (albumId: string) => deleteAlbum(albumId),
    onSuccess: (_, albumId) => {
      queryClient.setQueryData<AlbumSummary[]>(['albums'], (albums) => albums?.filter((album) => album.id !== albumId));
      queryClient.removeQueries({ queryKey: ['album', albumId] });
      void queryClient.invalidateQueries({ queryKey: ['albums'] });
      void queryClient.invalidateQueries({ queryKey: ['recent-memories'] });
    },
  });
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

export function useDeleteMemory() {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({
    mutationFn: ({ albumId, memoryId, expectedRevision }: AlbumChange & { memoryId: string }) => deleteMemory(albumId, memoryId, expectedRevision),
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

export function useEditDirectorAnswer() {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({
    mutationFn: ({ albumId, noteId, response, expectedRevision }: AlbumChange & { noteId: string; response: string }) =>
      editDirectorAnswer(albumId, noteId, { response }, expectedRevision),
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

export function useAddMemories() {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({
    mutationFn: ({ albumId, input, expectedRevision }: AlbumChange & { input: AddMemoriesInput }) => addMemories(albumId, input, expectedRevision),
    onSuccess: commit,
    onError: recover,
  });
}

export function useReviewScreenplayLine() {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({
    mutationFn: ({ albumId, input, expectedRevision }: AlbumChange & { input: ReviewScreenplayLineInput }) =>
      reviewScreenplayLine(albumId, input, expectedRevision),
    onSuccess: commit,
    onError: recover,
  });
}

export function useDraftMemories() {
  return useMutation({ mutationFn: (text: string) => draftMemories(text) });
}

export function useUploadPhoto() {
  return useMutation({ mutationFn: (photo: Blob) => uploadPhoto(photo) });
}

type MemoryChange = AlbumChange & { memoryId: string };

function useMemoryMutation<Input extends MemoryChange>(run: (input: Input) => Promise<MemoryAlbum>) {
  const commit = useAlbumCommit();
  const recover = useConflictRecovery();
  return useMutation({ mutationFn: run, onSuccess: commit, onError: recover });
}

export function useAskNextQuestion() {
  return useMemoryMutation(({ albumId, memoryId, expectedRevision }: MemoryChange) => askNextQuestion(albumId, memoryId, expectedRevision));
}

export function useBuildNotebook() {
  return useMemoryMutation(({ albumId, memoryId, expectedRevision }: MemoryChange) => buildNotebook(albumId, memoryId, expectedRevision));
}

export function useTellStory() {
  return useMemoryMutation(({ albumId, memoryId, expectedRevision }: MemoryChange) => tellStory(albumId, memoryId, expectedRevision));
}

export function useReviewNotebookLine() {
  return useMemoryMutation(({ albumId, memoryId, lineId, action, expectedRevision }: MemoryChange & { lineId: string; action: NotebookLineAction }) =>
    reviewNotebookLine(albumId, memoryId, lineId, action, expectedRevision),
  );
}

export function useAnswerNotQuite() {
  return useMemoryMutation(({ albumId, memoryId, lineId, input, expectedRevision }: MemoryChange & { lineId: string; input: AnswerNotQuiteInput }) =>
    answerNotQuite(albumId, memoryId, lineId, input, expectedRevision),
  );
}

export function useUpdateNotebookPerson() {
  return useMemoryMutation(({ albumId, memoryId, input, expectedRevision }: MemoryChange & { input: UpdateNotebookPersonInput }) =>
    updateNotebookPerson(albumId, memoryId, input, expectedRevision),
  );
}
