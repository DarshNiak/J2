// Everything is kept in this browser (localStorage).
import { cleanBoard, type Board, type Game } from './model';
import { sample } from './sample';

const BOARDS = 'jn-boards', GAME = 'jn-game', NAMES = 'jn-names', DEFAULT = 'jn-default';
const read = (k: string): any => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
/** false when the browser refuses (storage full or blocked), so the UI can say so. */
const write = (k: string, v: unknown): boolean => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

export function loadBoards(): Board[] {
  const raw = read(BOARDS);
  return Array.isArray(raw) ? raw.map(cleanBoard).filter(b => b !== null) : [sample()];
}
export const saveBoards = (b: Board[]) => write(BOARDS, b);
export const loadGame = (): Game | null => { const g = read(GAME); 
  if (!g?.board || !Array.isArray(g.players)) return null;
  g.board.step ??= 200; // games begun before values could be chosen
  return g;
};
export const saveGame = (g: Game | null) => write(GAME, g);
export const loadNames = (): string[] => { const n = read(NAMES); return Array.isArray(n) && n.length ? n.map(String) : ['Team 1', 'Team 2']; };
export const saveNames = (n: string[]) => write(NAMES, n);
/** The game whose questions a new game can start from; kept on this device only. */
export const loadDefault = (): string => String(read(DEFAULT) ?? '');
export const saveDefault = (id: string) => write(DEFAULT, id);
