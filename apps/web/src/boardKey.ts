/** TanStack Query key of a project board (shared by the board view and the editing controls). */
export const boardKey = (projectId: string) => ['board', projectId] as const;
