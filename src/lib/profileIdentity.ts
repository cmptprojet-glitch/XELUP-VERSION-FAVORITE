export interface StoredProfileIdentity {
  firstName: string;
  lastName: string;
  displayName: string;
  avatarUrl: string;
  email: string;
  role: string;
  language: string;
  timezone: string;
  showOnlineStatus: boolean;
}

export const PROFILE_STORAGE_KEY = "atelier_noir_profile_identity_v1";
export const PROFILE_UPDATED_EVENT = "xelup-profile-updated";

export const DEFAULT_PROFILE_IDENTITY: StoredProfileIdentity = {
  firstName: "Mouhamadou",
  lastName: "Ndoye",
  displayName: "Mouhamadou Ndoye",
  avatarUrl: "",
  email: "ndoyemouhamadou56@gmail.com",
  role: "Terminale · Sciences",
  language: "Français (FR)",
  timezone: "Europe/Paris (UTC+1)",
  showOnlineStatus: true,
};

export function loadProfileIdentity(): StoredProfileIdentity {
  if (typeof window === "undefined") return DEFAULT_PROFILE_IDENTITY;
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE_IDENTITY;
    const parsed = JSON.parse(raw) as Partial<StoredProfileIdentity> & {
      fullName?: string;
    };

    const legacyName =
      typeof parsed.fullName === "string" &&
      parsed.fullName.trim() &&
      parsed.fullName.trim() !== "Atelier Noir"
        ? parsed.fullName.trim()
        : "";

    const firstName =
      typeof parsed.firstName === "string" && parsed.firstName.trim()
        ? parsed.firstName.trim()
        : legacyName
          ? legacyName.split(/\s+/)[0] || DEFAULT_PROFILE_IDENTITY.firstName
          : DEFAULT_PROFILE_IDENTITY.firstName;

    const lastName =
      typeof parsed.lastName === "string" && parsed.lastName.trim()
        ? parsed.lastName.trim()
        : legacyName
          ? legacyName.split(/\s+/).slice(1).join(" ") ||
            DEFAULT_PROFILE_IDENTITY.lastName
          : DEFAULT_PROFILE_IDENTITY.lastName;

    const rawDisplay =
      typeof parsed.displayName === "string" &&
      parsed.displayName.trim() &&
      parsed.displayName.trim() !== "Atelier Noir"
        ? parsed.displayName.trim()
        : `${firstName} ${lastName}`.trim();

    return {
      firstName,
      lastName,
      displayName: rawDisplay,
      avatarUrl: typeof parsed.avatarUrl === "string" ? parsed.avatarUrl : "",
      email:
        typeof parsed.email === "string" && parsed.email.trim()
          ? parsed.email.trim()
          : DEFAULT_PROFILE_IDENTITY.email,
      role:
        typeof parsed.role === "string" && parsed.role.trim()
          ? parsed.role.trim()
          : DEFAULT_PROFILE_IDENTITY.role,
      language:
        typeof parsed.language === "string" && parsed.language.trim()
          ? parsed.language
          : DEFAULT_PROFILE_IDENTITY.language,
      timezone:
        typeof parsed.timezone === "string" && parsed.timezone.trim()
          ? parsed.timezone
          : DEFAULT_PROFILE_IDENTITY.timezone,
      showOnlineStatus:
        typeof parsed.showOnlineStatus === "boolean"
          ? parsed.showOnlineStatus
          : true,
    };
  } catch {
    return DEFAULT_PROFILE_IDENTITY;
  }
}

export function saveProfileIdentity(next: StoredProfileIdentity): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function getProfileFullName(profile: StoredProfileIdentity): string {
  const combined = `${profile.firstName} ${profile.lastName}`.trim();
  return combined || profile.displayName || "Mouhamadou Ndoye";
}

export function getProfileInitials(profile: StoredProfileIdentity): string {
  const f = profile.firstName.trim()[0] ?? "";
  const l = profile.lastName.trim()[0] ?? "";
  const combined = `${f}${l}`.toUpperCase();
  if (combined) return combined;
  const parts = profile.displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}
