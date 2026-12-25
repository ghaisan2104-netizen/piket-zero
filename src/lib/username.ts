/** Username diubah menjadi email internal karena Supabase Auth membutuhkan email. */
export const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;

export function toAuthEmail(username: string, orgSlug: string | null) {
  return `${username.toLowerCase()}@${orgSlug ?? "super"}.piketzero.local`;
}
