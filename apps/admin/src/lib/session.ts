/** The server answered 401 to somebody who was signed in. AuthProvider listens and asks for the password on top of the
 * page, so a form that is being filled in stays as it is. */
let listener: (() => void) | null = null;
export const onSessionEnded = (f: () => void) => { listener = f; return () => { listener = null; }; };
export const sessionEnded = () => listener?.();
