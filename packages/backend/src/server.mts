import express from "express";
import type { ErrorRequestHandler, RequestHandler } from "express";
import cors from "cors";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { parseSessionInput } from "./sessionInput.mjs";

// Works from both src/ and compiled dist/, regardless of the launch directory.
dotenv.config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  quiet: true,
});

export const app = express();
// Vercel invokes the default export as the serverless request handler.
export default app;
const port = process.env.PORT || 8000;

app.use(cors());
app.use(express.json());

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing Supabase environment variables in backend .env");
}

// Backend-only admin client. Every protected query needs explicit authorization.
export const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

const requireAuth: RequestHandler = async (req, res, next) => {
  const match = req
    .get("Authorization")
    ?.trim()
    .match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    res.status(401).json({ error: "A valid Bearer access token is required." });
    return;
  }

  try {
    // Validate with Supabase Auth; never trust a decoded token alone.
    const { data, error } = await supabase.auth.getUser(match[1]);
    if (error) {
      const unavailable =
        error.name === "AuthRetryableFetchError" || (error.status ?? 0) >= 500;
      res.status(unavailable ? 503 : 401).json({
        error: unavailable
          ? "Authentication is temporarily unavailable."
          : "Invalid or expired access token.",
      });
      return;
    }
    if (!data.user?.id) {
      res.status(401).json({ error: "Invalid or expired access token." });
      return;
    }
    res.locals.userId = data.user.id;
    res.locals.userEmail = data.user.email ?? null;
    next();
  } catch {
    res
      .status(503)
      .json({ error: "Authentication is temporarily unavailable." });
  }
};

app.get("/", (_req, res) => {
  res.send("StudySync API is running successfully!");
});

// Public sign-in. Supabase Auth compares the password against its stored hash
// and issues the JWT; the browser then sends that token on protected calls.
app.post("/api/auth/login", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const body: unknown = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({ error: "Provide an email and password." });
    return;
  }
  const { email, password, ...extra } = body as Record<string, unknown>;
  if (
    Object.keys(extra).length > 0 ||
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password
  ) {
    res.status(400).json({ error: "Provide an email and password." });
    return;
  }

  try {
    // A per-request client: signing in on the shared admin client would
    // replace its service-role credentials with this user's session.
    const authClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { data, error } = await authClient.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      if (error.code === "email_not_confirmed") {
        res
          .status(403)
          .json({ error: "Please confirm your email before logging in." });
      } else if (error.status === 429) {
        res.status(429).json({
          error: "Too many login attempts. Please wait and try again.",
        });
      } else if (
        error.name === "AuthRetryableFetchError" ||
        (error.status ?? 0) >= 500
      ) {
        res
          .status(503)
          .json({ error: "Authentication is temporarily unavailable." });
      } else {
        res.status(401).json({ error: "Invalid email or password." });
      }
      return;
    }
    if (!data.session) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    res.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
    });
  } catch {
    res
      .status(503)
      .json({ error: "Authentication is temporarily unavailable." });
  }
});

app.get("/api/notifications", requireAuth, async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const { data, error } = await supabase.rpc("fetch_session_notifications", {
      p_user_id: res.locals.userId,
    });
    if (error) {
      res.status(error.code === "PGRST202" ? 503 : 500).json({
        error:
          error.code === "PGRST202"
            ? "Notifications are not configured yet. Apply the notifications migration."
            : "Unable to fetch notifications.",
        code:
          error.code === "PGRST202"
            ? "NOTIFICATION_SCHEMA_MISSING"
            : "NOTIFICATIONS_FAILED",
      });
      return;
    }
    if (
      !data ||
      !Array.isArray(data.notifications) ||
      !Number.isInteger(data.unreadCount) ||
      data.unreadCount < 0
    ) {
      res.status(500).json({ error: "Unable to fetch notifications." });
      return;
    }
    res.json(data);
  } catch {
    res.status(500).json({ error: "Unable to fetch notifications." });
  }
});

app.patch("/api/notifications/:id/read", requireAuth, async (req, res) => {
  const id = req.params.id;
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      id,
    ) ||
    (req.body &&
      (typeof req.body !== "object" ||
        Array.isArray(req.body) ||
        Object.keys(req.body).length))
  ) {
    res.status(400).json({
      error: "Provide a valid notification ID without identity overrides.",
    });
    return;
  }
  res.set("Cache-Control", "no-store");
  try {
    const { data, error } = await supabase
      .from("notification")
      .update({ read: true })
      .eq("id", id)
      .eq("userID", res.locals.userId)
      .select("id,read")
      .maybeSingle();
    if (error) {
      res
        .status(500)
        .json({ error: "Unable to mark this notification as read." });
      return;
    }
    if (!data) {
      res.status(404).json({ error: "Notification not found." });
      return;
    }
    res.json(data);
  } catch {
    res
      .status(500)
      .json({ error: "Unable to mark this notification as read." });
  }
});

// Preserve the array response shape, scoped to the caller's own profile.
// public.user.id must match the corresponding Supabase Auth user ID.
app.get("/api/users", requireAuth, async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const { data, error } = await supabase
      .from("user")
      .select("id,name,year,avatarUrl,major,pronouns")
      .eq("id", res.locals.userId);

    if (error) {
      res.status(500).json({ error: "Unable to fetch your profile." });
      return;
    }
    res.json(data);
  } catch {
    res.status(500).json({ error: "Unable to fetch your profile." });
  }
});

type ProfileUpsert = {
  id: string;
  email: string | null;
  name: string;
  year?: string | null;
  avatarUrl?: string | null;
  major?: string | null;
  pronouns?: string | null;
};

// Idempotent profile sync after Supabase sign-up/login. Credentials stay in Auth.
app.put("/api/users/:id", requireAuth, async (req, res) => {
  if (req.params.id !== res.locals.userId) {
    res.status(403).json({ error: "You can only save your own profile." });
    return;
  }

  const body: unknown = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({ error: "Provide a JSON profile object." });
    return;
  }
  const fields = body as Record<string, unknown>;
  const allowed = new Set(["name", "year", "avatarUrl", "major", "pronouns"]);
  if (Object.keys(fields).some((field) => !allowed.has(field))) {
    res.status(400).json({ error: "The profile contains unsupported fields." });
    return;
  }
  if (typeof fields.name !== "string" || !fields.name.trim()) {
    res.status(400).json({ error: "A nonempty profile name is required." });
    return;
  }
  for (const field of ["year", "avatarUrl", "major", "pronouns"] as const) {
    if (
      fields[field] !== undefined &&
      fields[field] !== null &&
      typeof fields[field] !== "string"
    ) {
      res.status(400).json({ error: `${field} must be text or null.` });
      return;
    }
  }

  const profile: ProfileUpsert = {
    id: res.locals.userId,
    email: res.locals.userEmail,
    name: fields.name.trim(),
  };
  for (const field of ["year", "avatarUrl", "major", "pronouns"] as const) {
    if (fields[field] !== undefined) {
      profile[field] =
        typeof fields[field] === "string" ? fields[field].trim() || null : null;
    }
  }

  try {
    const { data, error } = await supabase
      .from("user")
      .upsert(profile, { onConflict: "id", defaultToNull: false })
      .select("id,name,year,avatarUrl,major,pronouns")
      .single();
    if (error || !data) {
      res.status(500).json({ error: "Unable to save your profile." });
      return;
    }
    res.json(data);
  } catch {
    res.status(500).json({ error: "Unable to save your profile." });
  }
});

// Page through the catalog instead of silently stopping at PostgREST's row limit.
app.get("/api/courses", requireAuth, async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const courses: {
      id: string;
      department: string | null;
      number: string | null;
      title: string | null;
    }[] = [];
    while (true) {
      const { data, error, count } = await supabase
        .from("course")
        .select("id,department,number,title", { count: "exact" })
        .order("id")
        .range(courses.length, courses.length + 999);
      if (
        error ||
        !data ||
        (!data.length && count !== null && courses.length < count)
      ) {
        res.status(500).json({ error: "Unable to fetch the course catalog." });
        return;
      }
      courses.push(...data);
      if (count !== null ? courses.length >= count : data.length < 1000) break;
    }
    res.json(courses);
  } catch {
    res.status(500).json({ error: "Unable to fetch the course catalog." });
  }
});

// One INSERT/ON CONFLICT statement saves the batch atomically; no client user ID.
app.post("/api/courses/enrolled", requireAuth, async (req, res) => {
  const body: unknown = req.body;
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => key !== "courseIDs") ||
    !("courseIDs" in body) ||
    !Array.isArray(body.courseIDs) ||
    body.courseIDs.length === 0 ||
    !body.courseIDs.every(
      (id: unknown) =>
        typeof id === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          id,
        ),
    )
  ) {
    res
      .status(400)
      .json({ error: "Provide a nonempty list of database course IDs." });
    return;
  }
  const courseIDs = [
    ...new Set((body.courseIDs as string[]).map((id) => id.toLowerCase())),
  ];
  try {
    const { error } = await supabase.from("userCourse").upsert(
      courseIDs.map((courseID) => ({ userID: res.locals.userId, courseID })),
      { onConflict: "userID,courseID", ignoreDuplicates: true },
    );
    if (error) {
      res.status(error.code === "23503" ? 409 : 500).json({
        error:
          error.code === "23503"
            ? "Save your profile and select existing courses before trying again."
            : "Unable to save your enrolled courses.",
      });
      return;
    }
    res.json({ courseIDs });
  } catch {
    res.status(500).json({ error: "Unable to save your enrolled courses." });
  }
});

// Remove only the caller's enrollment, retaining the catalog and session memberships.
app.delete("/api/courses/enrolled/:courseID", requireAuth, async (req, res) => {
  const courseID = req.params.courseID;
  if (
    typeof courseID !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      courseID,
    ) ||
    (req.body &&
      (typeof req.body !== "object" ||
        Array.isArray(req.body) ||
        Object.keys(req.body).length > 0))
  ) {
    res
      .status(400)
      .json({ error: "Provide a valid course ID without identity overrides." });
    return;
  }
  res.set("Cache-Control", "no-store");
  try {
    const { error } = await supabase
      .from("userCourse")
      .delete()
      .eq("userID", res.locals.userId)
      .eq("courseID", courseID.toLowerCase());
    if (error) {
      res.status(500).json({ error: "Unable to remove your enrolled course." });
      return;
    }
    // Already absent enrollments succeed, making a retry harmless.
    res.status(204).end();
  } catch {
    res.status(500).json({ error: "Unable to remove your enrolled course." });
  }
});

// Read only the caller's saved enrollment; browser-generated course IDs are not DB IDs.
app.get("/api/courses/enrolled", requireAuth, async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const { data, error } = await supabase
      .from("userCourse")
      .select("course:courseID(id,department,number)")
      .eq("userID", res.locals.userId);
    if (error) {
      res.status(500).json({ error: "Unable to fetch your enrolled courses." });
      return;
    }
    res.json(data ?? []);
  } catch {
    res.status(500).json({ error: "Unable to fetch your enrolled courses." });
  }
});

// Authenticated students may browse sessions. Never expose emails or member IDs.
app.get("/api/sessions", requireAuth, async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const { data, error } = await supabase
      .from("session")
      .select(
        "id,courseID,title,topic,startsAt,isVirtual,maxSize,course:courseID(id,department,number),host:creatorID(name),members:sessionMember(count)",
      )
      .order("startsAt", { ascending: true, nullsFirst: false });
    if (error) {
      if (error.code === "42703" && /\bstartsAt\b/.test(error.message)) {
        res.status(503).json({
          code: "SESSION_SCHEMA_MISSING",
          error:
            "Session scheduling is not configured yet. Apply the session database migration.",
        });
        return;
      }
      res.status(500).json({ error: "Unable to fetch study sessions." });
      return;
    }
    res.json(data ?? []);
  } catch {
    res.status(500).json({ error: "Unable to fetch study sessions." });
  }
});

// Scope personal sessions to the verified Auth ID, never a browser-supplied identity.
app.get("/api/sessions/mine", requireAuth, async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const { data: memberships, error: membershipError } = await supabase
      .from("sessionMember")
      .select("sessionID")
      .eq("userID", res.locals.userId);
    if (membershipError) {
      res.status(500).json({ error: "Unable to fetch your study sessions." });
      return;
    }
    const ids = (memberships ?? []).map(
      (row: { sessionID: string }) => row.sessionID,
    );
    const { data, error } = await supabase
      .from("session")
      .select(
        "id,courseID,title,topic,startsAt,isVirtual,maxSize,course:courseID(id,department,number),host:creatorID(name),members:sessionMember(count)",
      )
      .or(
        ids.length
          ? `creatorID.eq.${res.locals.userId},id.in.(${ids.join(",")})`
          : `creatorID.eq.${res.locals.userId}`,
      )
      .gte("startsAt", new Date().toISOString())
      .order("startsAt", { ascending: true });
    if (error) {
      res.status(500).json({ error: "Unable to fetch your study sessions." });
      return;
    }
    res.json(data ?? []);
  } catch {
    res.status(500).json({ error: "Unable to fetch your study sessions." });
  }
});

// Fetch the routed session, including public host/member fields (never emails).
app.get("/api/sessions/:id", requireAuth, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const id = req.params.id;
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    res.status(400).json({ error: "Provide a valid database session ID." });
    return;
  }
  try {
    const { data, error } = await supabase
      .from("session")
      .select(
        "id,creatorID,courseID,title,description,topic,location,isVirtual,maxSize,status,startsAt,course:courseID(id,department,number),host:creatorID(id,name,year,major,pronouns,enrollments:userCourse(course:courseID(department,number))),members:sessionMember(userID,joinedAt,profile:userID(id,name,year,major,pronouns,enrollments:userCourse(course:courseID(department,number))))",
      )
      .eq("id", id)
      .maybeSingle();
    if (error) {
      res.status(500).json({ error: "Unable to fetch session details." });
      return;
    }
    if (!data) {
      res.status(404).json({ error: "Session not found." });
      return;
    }
    res.json(data);
  } catch {
    res.status(500).json({ error: "Unable to fetch session details." });
  }
});

app.post("/api/sessions/:id/membership", requireAuth, async (req, res) => {
  const id = req.params.id;
  const body: unknown = req.body;
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      id,
    ) ||
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => key !== "action") ||
    !("action" in body) ||
    (body.action !== "join" && body.action !== "leave")
  ) {
    res
      .status(400)
      .json({ error: "Provide a valid session ID and join or leave action." });
    return;
  }
  try {
    const { data, error } = await supabase.rpc("set_study_session_membership", {
      p_session_id: id,
      p_user_id: res.locals.userId,
      p_action: body.action,
    });
    if (error) {
      const failures: Record<string, { status: number; message: string }> = {
        "22023": { status: 400, message: "Check your membership request." },
        PT403: {
          status: 403,
          message: "You cannot leave a session you are hosting.",
        },
        PT404: { status: 404, message: "Session not found." },
        PT409: {
          status: 409,
          message: "Save your profile before joining a session.",
        },
        PT410: {
          status: 409,
          message: "This session is no longer available to join.",
        },
        PT412: { status: 409, message: "This session is full." },
        "23503": {
          status: 409,
          message: "Your profile or session changed. Please refresh.",
        },
        PGRST202: {
          status: 503,
          message:
            "Membership changes are not configured yet. Apply the membership database migration.",
        },
      };
      const failure = failures[error.code];
      res.status(failure?.status ?? 500).json({
        error: failure?.message ?? "Unable to update session membership.",
        code:
          error.code === "PGRST202"
            ? "MEMBERSHIP_SCHEMA_MISSING"
            : error.code === "PT412"
              ? "SESSION_FULL"
              : error.code === "PT410"
                ? "SESSION_CLOSED"
                : "MEMBERSHIP_FAILED",
      });
      return;
    }
    if (
      !data ||
      typeof data.joined !== "boolean" ||
      !Number.isInteger(data.memberCount) ||
      data.memberCount < 0 ||
      !(data.status === null || typeof data.status === "string") ||
      data.joined !== (body.action === "join")
    ) {
      res.status(500).json({ error: "Unable to confirm session membership." });
      return;
    }
    res.json(data);
  } catch {
    res.status(500).json({ error: "Unable to update session membership." });
  }
});

// The admin client bypasses RLS, so both chat endpoints explicitly check membership.
const requireSessionMember: RequestHandler = async (req, res, next) => {
  const id = req.params.id;
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    res.status(400).json({ error: "Provide a valid database session ID." });
    return;
  }
  try {
    const { data, error } = await supabase
      .from("sessionMember")
      .select("sessionID")
      .eq("sessionID", id)
      .eq("userID", res.locals.userId)
      .maybeSingle();
    if (error) {
      res.status(500).json({ error: "Unable to verify session membership." });
      return;
    }
    if (!data) {
      res.status(403).json({ error: "Join this session to access its chat." });
      return;
    }
    res.locals.sessionId = id;
    next();
  } catch {
    res.status(500).json({ error: "Unable to verify session membership." });
  }
};

app.get(
  "/api/sessions/:id/messages",
  requireAuth,
  requireSessionMember,
  async (_req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const messages: unknown[] = [];
      while (true) {
        const { data, error, count } = await supabase
          .from("message")
          .select(
            "id,sessionID,senderID,content,sentAt,sender:senderID(id,name)",
            { count: "exact" },
          )
          .eq("sessionID", res.locals.sessionId)
          .order("sentAt", { ascending: true, nullsFirst: true })
          .order("id", { ascending: true })
          .range(messages.length, messages.length + 999);
        if (
          error ||
          !data ||
          (!data.length && count !== null && messages.length < count)
        ) {
          res.status(500).json({ error: "Unable to fetch session messages." });
          return;
        }
        messages.push(...data);
        if (count !== null ? messages.length >= count : data.length < 1000)
          break;
      }
      res.json(messages);
    } catch {
      res.status(500).json({ error: "Unable to fetch session messages." });
    }
  },
);

app.post(
  "/api/sessions/:id/messages",
  requireAuth,
  requireSessionMember,
  async (req, res) => {
    const body: unknown = req.body;
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).some((key) => key !== "content") ||
      !("content" in body) ||
      typeof body.content !== "string" ||
      !body.content.trim()
    ) {
      res.status(400).json({
        error: "Provide a nonblank message without identity overrides.",
      });
      return;
    }
    res.set("Cache-Control", "no-store");
    try {
      const { data, error } = await supabase
        .from("message")
        .insert({
          sessionID: res.locals.sessionId,
          senderID: res.locals.userId,
          content: body.content.trim(),
          sentAt: new Date().toISOString(),
        })
        .select("id,sessionID,senderID,content,sentAt,sender:senderID(id,name)")
        .single();
      if (error || !data) {
        res
          .status(error?.code === "23503" ? 409 : 500)
          .json({ error: "Unable to send your message." });
        return;
      }
      res.status(201).json(data);
    } catch {
      res.status(500).json({ error: "Unable to send your message." });
    }
  },
);

const manageSession: RequestHandler = async (req, res) => {
  const id = req.params.id;
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    res.status(400).json({ error: "Provide a valid database session ID." });
    return;
  }
  const action =
    req.method === "PUT"
      ? "edit"
      : req.method === "DELETE"
        ? "delete"
        : "cancel";
  const parsed = action === "edit" ? parseSessionInput(req.body) : null;
  if (parsed && !parsed.data) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  if (
    action !== "edit" &&
    req.body &&
    (typeof req.body !== "object" ||
      Array.isArray(req.body) ||
      Object.keys(req.body).length)
  ) {
    res
      .status(400)
      .json({ error: "Identity and status overrides are not allowed." });
    return;
  }
  res.set("Cache-Control", "no-store");
  try {
    const { data, error } = await supabase.rpc("manage_study_session", {
      p_session_id: id,
      p_actor_id: res.locals.userId,
      p_action: action,
      p_details: parsed?.data ?? null,
    });
    if (error) {
      const failures: Record<string, [number, string]> = {
        PT403: [403, "Only the host can manage this session."],
        PT404: [404, "Session not found."],
        PT409: [409, "Check your course enrollment and refresh the session."],
        PT410: [
          410,
          "This session has already started and can no longer be edited or cancelled.",
        ],
        PT412: [409, "Group size cannot be smaller than current attendance."],
        "22023": [400, "Check your session details."],
        "22P02": [400, "Check your session details."],
        "23503": [
          409,
          "The session has related records that could not be updated. Please refresh.",
        ],
        PGRST202: [
          503,
          "Session management is not configured yet. Apply the session management migration.",
        ],
      };
      const failure = failures[error.code];
      res.status(failure?.[0] ?? 500).json({
        error: failure?.[1] ?? "Unable to manage this session.",
        code:
          error.code === "PGRST202"
            ? "SESSION_MANAGEMENT_SCHEMA_MISSING"
            : "SESSION_MANAGEMENT_FAILED",
      });
      return;
    }
    if (
      !data ||
      data.id?.toLowerCase() !== id.toLowerCase() ||
      (action !== "edit"
        ? data.deleted !== true
        : !(data.status === null || typeof data.status === "string"))
    ) {
      res.status(500).json({ error: "Unable to confirm the session change." });
      return;
    }
    if (action !== "edit") res.status(204).end();
    else res.json(data);
  } catch {
    res.status(500).json({ error: "Unable to manage this session." });
  }
};
app.put("/api/sessions/:id", requireAuth, manageSession);
app.post("/api/sessions/:id/cancel", requireAuth, manageSession);
app.delete("/api/sessions/:id", requireAuth, manageSession);

// One RPC inserts both the session and creator membership in one transaction.
app.post("/api/sessions", requireAuth, async (req, res) => {
  const input = parseSessionInput(req.body);
  if (!input.data) {
    res.status(400).json({ error: input.error });
    return;
  }
  const fields = input.data;
  try {
    const { data, error } = await supabase
      .rpc("create_study_session", {
        p_creator_id: res.locals.userId,
        p_course_id: fields.courseID,
        p_title: fields.title,
        p_starts_at: fields.startsAt,
        p_is_virtual: fields.isVirtual,
        p_max_size: fields.maxSize,
        p_location: fields.location,
        p_description: fields.description,
        p_topic: fields.topic,
      })
      .select(
        "id,creatorID,courseID,title,description,topic,location,isVirtual,maxSize,status,startsAt,createdAt",
      )
      .single();
    if (error) {
      const errors: Record<string, { status: number; message: string }> = {
        "22023": {
          status: 400,
          message: "Check your session details and choose a future start time.",
        },
        PT403: {
          status: 403,
          message: "You must be enrolled in this course to create a session.",
        },
        PT404: { status: 404, message: "Course not found." },
        PT409: {
          status: 409,
          message: "Save your profile before creating a session.",
        },
        "23503": {
          status: 409,
          message:
            "Your profile or course changed. Please refresh and try again.",
        },
        PGRST202: {
          status: 503,
          message:
            "Session creation is not configured yet. Apply the session migration first.",
        },
      };
      const failure = errors[error.code];
      res.status(failure?.status ?? 500).json({
        error: failure?.message ?? "Unable to create your session.",
        ...(error.code === "PGRST202"
          ? { code: "SESSION_SCHEMA_MISSING" }
          : {}),
      });
      return;
    }
    if (!data) {
      res.status(500).json({ error: "Unable to create your session." });
      return;
    }
    res.status(201).json(data);
  } catch {
    res.status(500).json({ error: "Unable to create your session." });
  }
});

const handleInvalidJson: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
) => {
  if (
    error instanceof SyntaxError &&
    "type" in error &&
    error.type === "entity.parse.failed"
  ) {
    res.status(400).json({ error: "Provide a valid JSON object." });
    return;
  }
  next(error);
};
app.use(handleInvalidJson);

// Keep a listener for local development and integration checks only. Vercel
// invokes the Express app directly and must not create a long-lived listener.
export const server = process.env.VERCEL
  ? undefined
  : app.listen(port, () => {
      console.log(`Server is listening on port ${port}`);
    });
