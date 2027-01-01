import { toast } from './dom';
import { loadBoards, saveBoards } from './store';

export const boards = loadBoards();
export function persist() {
  if (!saveBoards(boards)) toast('This browser could not save. Use “Save as file” to keep your questions.');
}
