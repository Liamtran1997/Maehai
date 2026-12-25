/** Short messages in the corner: "saved", "payment confirmed". Shown by <Toasts/>, sent for every mutation (main.tsx). */
type Toast = { id: number; text: string; to?: string };
let list: Toast[] = [];
let next = 1;
const listeners = new Set<() => void>();
const set = (to: Toast[]) => { list = to; listeners.forEach((f) => f()); };

/** to: news that opens a page. It stays longer, because nobody was waiting for it. */
export function toast(text: string, to?: string) {
  const id = next++;
  set([...list.slice(-2), { id, text, to }]);
  setTimeout(() => dismiss(id), to ? 20_000 : 4000);
}
export const dismiss = (id: number) => set(list.filter((x) => x.id !== id));
export const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const current = () => list;
