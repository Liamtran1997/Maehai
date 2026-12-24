/** Short messages in the corner: "saved", "payment confirmed". Shown by <Toasts/>, sent for every mutation (main.tsx). */
type Toast = { id: number; text: string };
let list: Toast[] = [];
let next = 1;
const listeners = new Set<() => void>();
const set = (to: Toast[]) => { list = to; listeners.forEach((f) => f()); };

export function toast(text: string) {
  const id = next++;
  set([...list.slice(-2), { id, text }]);
  setTimeout(() => set(list.filter((x) => x.id !== id)), 4000);
}
export const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const current = () => list;
