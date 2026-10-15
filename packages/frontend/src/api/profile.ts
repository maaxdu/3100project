import type { Session } from "@supabase/supabase-js";

export type UserProfile = {
  id: string;
  name: string | null;
  year: string | null;
  avatarUrl: string | null;
  major: string | null;
  pronouns: string | null;
};

export type ProfileInput = {
  firstName: string;
  lastName: string;
  year?: string | null;
  avatarUrl?: string | null;
  major?: string | null;
  pronouns?: string | null;
};

function isProfile(value: unknown): value is UserProfile {
  if (!value || typeof value !== "object") return false;
  const profile = value as Record<string, unknown>;
  return (
    typeof profile.id === "string" &&
    ["name", "year", "avatarUrl", "major", "pronouns"].every(
      (field) => profile[field] === null || typeof profile[field] === "string",
    )
  );
}

export type ProfileUpdate = Omit<ProfileInput, "firstName" | "lastName"> & {
  name: string;
};

function apiBaseUrl() {
  return (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
}

/** The backend returns at most the caller's own row. A missing profile is explicit. */
export async function fetchUserProfile(
  session:
    | (Pick<Session, "access_token"> & { user: Pick<Session["user"], "id"> })
    | null,
  signal?: AbortSignal,
): Promise<UserProfile | null> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in before loading your profile.");
  const response = await fetch(`${apiBaseUrl()}/api/users`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    cache: "no-store",
    signal,
  });
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Your session has expired. Please sign in again."
        : "Unable to load your profile. Please try again.",
    );
  const rows: unknown = await response.json();
  if (
    !Array.isArray(rows) ||
    rows.length > 1 ||
    (rows.length === 1 &&
      (!isProfile(rows[0]) || rows[0].id !== session.user.id))
  )
    throw new Error("The server returned an invalid profile.");
  return rows[0] ?? null;
}

/** Full name maps directly to public.user.name, without splitting or rewriting it. */
export async function updateUserProfile(
  session: Pick<Session, "access_token" | "user"> | null,
  input: ProfileUpdate,
): Promise<UserProfile> {
  if (!session?.access_token || !session.user?.id) {
    throw new Error("Sign in before saving your profile.");
  }
  const name = input.name.trim();
  if (!name) throw new Error("Enter your name.");
  const response = await fetch(
    `${apiBaseUrl()}/api/users/${encodeURIComponent(session.user.id)}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        name,
        ...(input.year !== undefined ? { year: input.year } : {}),
        ...(input.avatarUrl !== undefined
          ? { avatarUrl: input.avatarUrl }
          : {}),
        ...(input.major !== undefined ? { major: input.major } : {}),
        ...(input.pronouns !== undefined ? { pronouns: input.pronouns } : {}),
      }),
    },
  );
  if (!response.ok) {
    if (response.status === 401)
      throw new Error("Your session has expired. Please sign in again.");
    if (response.status === 403)
      throw new Error("You can only save your own profile.");
    if (response.status === 400)
      throw new Error(
        "Check your profile fields and try again. Year must be text or blank.",
      );
    throw new Error("Unable to save your profile. Please try again.");
  }
  const profile: unknown = await response.json();
  if (!isProfile(profile) || profile.id !== session.user.id)
    throw new Error("The server returned an invalid profile.");
  return profile;
}

/** Signup compatibility: names are combined only when initially creating a profile. */
export async function saveUserProfile(
  session: Pick<Session, "access_token" | "user"> | null,
  input: ProfileInput,
): Promise<UserProfile> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in before saving your profile.");
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!firstName || !lastName)
    throw new Error("Enter your first and last name.");
  return updateUserProfile(session, {
    ...input,
    name: `${firstName} ${lastName}`,
  });
}
