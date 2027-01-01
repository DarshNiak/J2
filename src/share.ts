// A whole board inside a link: JSON → deflate → base64url, after '#b='. Nothing is uploaded.
import { cleanBoard, newId, type Board } from './model';

const pipe = async (data: Uint8Array, t: GenericTransformStream) =>
  new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(t as any)).arrayBuffer());

export async function encodeBoard(b: Board): Promise<string> {
  const { id: _, ...rest } = b;
  const packed = await pipe(new TextEncoder().encode(JSON.stringify(rest)), new CompressionStream('deflate-raw'));
  let s = '';
  for (const byte of packed) s += String.fromCharCode(byte);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function decodeBoard(code: string): Promise<Board | null> {
  try {
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const b = cleanBoard(JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw')))));
    if (b) b.id = newId();
    return b;
  } catch { return null; }
}
