// Read-only deployment check: inspect metadata and query zero rows, never student records.
import { readFileSync } from "node:fs";
import dotenv from "dotenv";

async function check() {
  const env = dotenv.parse(readFileSync(new URL("../.env", import.meta.url)));
  const base = new URL(env.SUPABASE_URL);
  if (
    base.protocol !== "https:" ||
    !base.hostname.endsWith(".supabase.co") ||
    !env.SUPABASE_SERVICE_ROLE_KEY
  )
    throw new Error("Check the backend Supabase environment configuration.");
  const headers = {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
  };
  const response = await fetch(new URL("/rest/v1/", base), {
    headers: { ...headers, Accept: "application/openapi+json" },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new Error(
      `Schema metadata is unavailable (HTTP ${response.status}).`,
    );
  const schema = await response.json();
  let ready = true;
  for (const [table, columns] of Object.entries({
    user: ["id", "name", "email", "year", "avatarUrl", "major", "pronouns"],
    course: ["id", "department", "number"],
    userCourse: ["userID", "courseID"],
    session: [
      "id",
      "creatorID",
      "courseID",
      "title",
      "topic",
      "description",
      "location",
      "startsAt",
      "isVirtual",
      "maxSize",
      "status",
      "createdAt",
    ],
    sessionMember: ["sessionID", "userID", "joinedAt"],
  })) {
    const missing = columns.filter(
      (column) => !schema.definitions?.[table]?.properties?.[column],
    );
    if (missing.length) {
      ready = false;
      console.log(`Missing ${table} column(s): ${missing.join(", ")}`);
    }
  }
  if (!schema.paths?.["/rpc/create_study_session"]) {
    ready = false;
    console.log("Missing function: create_study_session");
  }
  if (!ready) {
    console.log(
      "Apply packages/backend/migrations/20261014_create_study_sessions.sql in the Supabase SQL editor, then rerun this check. No changes were made.",
    );
    process.exitCode = 1;
    return;
  }
  const membershipReady = Boolean(
    schema.paths?.["/rpc/set_study_session_membership"],
  );
  const managementReady = Boolean(schema.paths?.["/rpc/manage_study_session"]);
  const notificationsReady =
    Boolean(schema.paths?.["/rpc/fetch_session_notifications"]) &&
    [
      "id",
      "userID",
      "type",
      "message",
      "read",
      "createdAt",
      "sessionID",
      "dedupeKey",
    ].every((column) => schema.definitions?.notification?.properties?.[column]);
  if (!notificationsReady) {
    console.log(
      "Notifications schema is pending. Apply packages/backend/migrations/20261016_session_notifications.sql after the management migration.",
    );
    process.exitCode = 1;
  }
  const notificationDetailsReady =
    notificationsReady &&
    Boolean(schema.definitions?.notification?.properties?.details);
  if (notificationsReady && !notificationDetailsReady) {
    console.log(
      "Detailed notification snapshots are pending. Apply packages/backend/migrations/20261016_notification_change_details.sql after the notifications migration.",
    );
    process.exitCode = 1;
  }
  if (!managementReady) {
    console.log(
      "Missing function: manage_study_session. Apply packages/backend/migrations/20261016_manage_study_sessions.sql before testing Edit/Cancel/Delete.",
    );
    process.exitCode = 1;
  }
  if (!membershipReady) {
    console.log(
      "Missing function: set_study_session_membership. Apply packages/backend/migrations/20261014_session_membership.sql before testing Join/Leave.",
    );
    process.exitCode = 1;
  }
  for (const [table, select] of [
    [
      "session",
      "id,courseID,title,topic,startsAt,isVirtual,maxSize,course:courseID(id,department,number),host:creatorID(name),members:sessionMember(count)",
    ],
    [
      "session",
      "id,creatorID,courseID,title,description,topic,location,isVirtual,maxSize,status,startsAt,course:courseID(id,department,number),host:creatorID(id,name,year,major,pronouns,enrollments:userCourse(course:courseID(department,number))),members:sessionMember(userID,joinedAt,profile:userID(id,name,year,major,pronouns,enrollments:userCourse(course:courseID(department,number))))",
    ],
    ["userCourse", "course:courseID(id,department,number)"],
    ...(notificationsReady
      ? [
          [
            "notification",
            `id,type,message,read,createdAt,sessionID${notificationDetailsReady ? ",details" : ""}`,
          ],
        ]
      : []),
  ]) {
    const url = new URL(`/rest/v1/${table}`, base);
    url.searchParams.set("select", select);
    url.searchParams.set("limit", "0");
    const result = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(15000),
    });
    if (!result.ok)
      throw new Error(
        `The ${table} relation query failed (HTTP ${result.status}).`,
      );
    console.log(`Verified ${table} field/relation query with zero rows.`);
  }
  console.log(
    membershipReady && managementReady && notificationDetailsReady
      ? "Session columns, RPC names, and relation queries are available. Function bodies and trigger definitions were not verified; test a new session edit to confirm detailed notifications. No database records were read or changed."
      : "Session read queries are ready; a session function migration is pending. No database records were read or changed.",
  );
}

check().catch((error) => {
  // Network exceptions can contain URLs; do not print credentials or remote response bodies.
  console.error(
    error instanceof Error &&
      !["TypeError", "TimeoutError"].includes(error.name)
      ? error.message
      : "Schema check could not reach Supabase. Check connectivity and configuration.",
  );
  process.exitCode = 1;
});
