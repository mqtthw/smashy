// Your netplay code, remembered on this device (round 1625): saving it on Play fills it in on the ladder too.
const key = (game: string) => `ladder-code-${game}`;

export function readCode(game: string): string {
  try {
    return localStorage.getItem(key(game)) ?? "";
  } catch {
    return "";
  }
}

export function rememberCode(game: string, code: string): void {
  try {
    if (code) localStorage.setItem(key(game), code);
    else localStorage.removeItem(key(game));
  } catch {}
}
