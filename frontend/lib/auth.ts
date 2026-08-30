export type Role = "admin" | "proprietaire" | "locataire";

export interface Session {
  token: string;
  role: Role;
  nom: string;
  prenom: string;
}

const KEY_TOKEN = "kaizen_token";
const KEY_ROLE = "kaizen_role";
const KEY_NAME = "kaizen_name";

/** Cookies utilisés uniquement par middleware.ts pour la redirection par rôle. */
function setCookie(name: string, value: string, days = 7) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${days * 86400}; samesite=lax`;
}

function deleteCookie(name: string) {
  document.cookie = `${name}=; path=/; max-age=0`;
}

export function saveSession(session: Session) {
  localStorage.setItem(KEY_TOKEN, session.token);
  localStorage.setItem(KEY_ROLE, session.role);
  localStorage.setItem(KEY_NAME, `${session.prenom} ${session.nom}`);
  setCookie(KEY_TOKEN, session.token);
  setCookie(KEY_ROLE, session.role);
}

export function getRole(): Role | null {
  return (localStorage.getItem(KEY_ROLE) as Role) || null;
}

export function getName(): string | null {
  return localStorage.getItem(KEY_NAME);
}

export function clearSession() {
  localStorage.removeItem(KEY_TOKEN);
  localStorage.removeItem(KEY_ROLE);
  localStorage.removeItem(KEY_NAME);
  deleteCookie(KEY_TOKEN);
  deleteCookie(KEY_ROLE);
}

/** Chemin de redirection après connexion, par rôle (cahier des charges §4-6). */
export function homePathForRole(role: Role): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "proprietaire":
      return "/proprietaire";
    default:
      return "/locataire";
  }
}
