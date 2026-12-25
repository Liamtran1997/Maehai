/** The orders placed or looked up on this device, newest first. Only the number and the secret of its link are kept. */
export type SavedOrder = { number: string; token: string };
const KEY = "maehai.orders.v1";
const MAX = 20;

export function savedOrders(): SavedOrder[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as SavedOrder[];
    return Array.isArray(list) ? list.filter((o) => o?.number && o?.token) : [];
  } catch { return []; }
}
function save(list: SavedOrder[]) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* private mode: nothing is remembered */ } }

export const rememberOrder = ({ number, token }: SavedOrder) => save([{ number, token }, ...savedOrders().filter((o) => o.number !== number)]);
export const dropOrder = (number: string) => save(savedOrders().filter((o) => o.number !== number));
export const forgetOrders = () => { try { localStorage.removeItem(KEY); } catch { /* as above */ } };
