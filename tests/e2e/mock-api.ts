// A stand-in for the API, typed by the contract so it cannot drift from it.
// Tests change its behavior through the POST /__mock/* routes.
//
// It trusts the Bearer token's claims without checking the signature: the tokens come from
// the test Keycloak, and verifying them is the API's job, covered by the API's own tests.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import type { components, paths } from "@quetzalsoft/phenomena-atlas-contract";

export type HealthMode = "ok" | "failed" | "unreachable";

type HealthBody = paths["/health"]["get"]["responses"][200]["content"]["application/json"];
type Account = components["schemas"]["Account"];
type AccountPage = components["schemas"]["AccountPage"];
type Role = components["schemas"]["Role"];
type ErrorBody = components["schemas"]["Error"];
type AccountProfile = components["schemas"]["AccountProfile"];
type Locale = components["schemas"]["Locale"];
type ChangeRoleBody = paths["/accounts/{accountId}/role"]["put"]["requestBody"]["content"]["application/json"];
type MunicipalityCollection = components["schemas"]["MunicipalityCollection"];
type Region = components["schemas"]["Region"];
type RegionPartition = components["schemas"]["RegionPartition"];
type PartitionVersion = components["schemas"]["PartitionVersion"];
type PartitionVersionPage = components["schemas"]["PartitionVersionPage"];
type PartitionChange = components["schemas"]["PartitionChange"];
type MultiPolygon = components["schemas"]["GeoJson.MultiPolygon"];
type Phenomenon = components["schemas"]["Phenomenon"];
type PhenomenonDefinition = components["schemas"]["PhenomenonDefinition"];
type PhenomenonChange = components["schemas"]["PhenomenonChange"];
type PhenomenonStatusChange = components["schemas"]["PhenomenonStatusChange"];
type PhenomenonIndex = components["schemas"]["PhenomenonIndex"];
type WeightingExpression = components["schemas"]["WeightingExpression"];
type IncidentReport = components["schemas"]["IncidentReport"];
type IncidentReportDraft = components["schemas"]["IncidentReportDraft"];
type IncidentReportPage = components["schemas"]["IncidentReportPage"];
type Category = components["schemas"]["Category"];
type CategoryDefinition = components["schemas"]["CategoryDefinition"];
type Subscription = components["schemas"]["Subscription"];
type SubscriptionChange = components["schemas"]["SubscriptionChange"];
type Unsubscription = components["schemas"]["Unsubscription"];
type Notification = components["schemas"]["Notification"];
type NotificationPage = components["schemas"]["NotificationPage"];

/** Makes the next role change fail with this answer, whatever it asks for. */
export interface RoleChangeFailure {
  status: 401 | 403 | 404;
  code: string;
}

/** Makes the next edit of account details fail with this answer, whatever it sends. */
export interface ProfileFailure {
  status: 400 | 401 | 403 | 404 | 409 | 503;
  code: string;
}

/** Makes the next partition save fail with this answer, whatever it sends. */
export interface SaveFailure {
  status: 400 | 401 | 403 | 409;
  code: string;
  details?: Record<string, unknown>;
}

/** Makes the next phenomenon save or status change fail with this answer, whatever it sends. */
export interface PhenomenonFailure {
  status: 400 | 401 | 403 | 409;
  code: string;
  details?: Record<string, unknown>;
}

/** Makes the next report fail with this answer, whatever it sends. */
export interface ReportFailure {
  status: 400 | 401 | 404 | 409;
  code: string;
  details?: Record<string, unknown>;
}

/** Makes the next subscription change fail with this answer, whatever it sends. */
export interface SubscriptionFailure {
  status: 400 | 401 | 403 | 404 | 409;
  code: string;
  details?: Record<string, unknown>;
}

/** Accounts created by the test before anyone signs in, such as people who signed in long ago. */
export interface SeedAccount {
  username: string;
  role: Role;
  name?: string;
  /** Defaults to one minute after the previous seed account, starting on 2026-01-01. */
  createdAt?: string;
  /** Defaults to English, which the tests are written in. */
  locale?: Locale;
}

const port = Number(process.env.MOCK_API_PORT ?? 8100);
const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3200";
/** Usernames that get the admin role on their first call, as the seeded first admin does. */
const admins = new Set(["admin"]);
/** Roles a test gives to usernames before they first sign in, by username. Cleared on reset. */
let rolesByUsername = new Map<string, Role>();

let mode: HealthMode = "ok";
let roleChangeFailure: RoleChangeFailure | undefined;
let profileFailure: ProfileFailure | undefined;
/** Subjects whose details were edited here. Their old tokens must not undo the edit, as in the API. */
let edited = new Set<string>();
/** Oldest first, keyed by the token subject. */
let accounts: { subject: string; account: Account }[] = [];

// Incident reports, newest last, with the account that filed each. The mock checks only the
// phenomenon's status, the region and the day; checking values is the API's job, covered by
// the API's own tests.
let reports: { authorId: string; report: IncidentReport }[] = [];
let nextReportId = 1;
let reportFailure: ReportFailure | undefined;
/** The files loaded so far, by phenomenon id: the same file is refused a second time. */
let loadedFiles = new Map<number, Set<string>>();
/** The rebuilds of an index history that wait or run, by phenomenon id; none means it is up to date. */
let rebuilds = new Map<number, { state: "waiting" | "running"; from: string }>();

function resetReports() {
  loadedFiles = new Map();
  rebuilds = new Map();
  reports = [];
  nextReportId = 1;
  reportFailure = undefined;
}
resetReports();

// Regions: two municipalities drawn as boxes west and east of 103.4° W. Guadalajara starts
// split in two halves, Zapopan is one region. The mock trusts saved geometry: checking the
// partition is the API's job, covered by the API's own tests.

/** A rectangle as a MultiPolygon, counter-clockwise. */
export function box(west: number, south: number, east: number, north: number): MultiPolygon {
  return {
    type: "MultiPolygon",
    coordinates: [[[[west, south], [east, south], [east, north], [west, north], [west, south]]]],
  };
}

const municipalities: MunicipalityCollection = {
  type: "FeatureCollection",
  features: [
    { type: "Feature", id: "14039", properties: { name: "Guadalajara" }, geometry: box(-103.4, 20.6, -103.3, 20.7) },
    { type: "Feature", id: "14120", properties: { name: "Zapopan" }, geometry: box(-103.5, 20.6, -103.4, 20.7) },
  ],
};

function initialRegions(): Region[] {
  const region = (id: number, name: string, population: number, municipalityCode: string, geometry: MultiPolygon): Region => ({
    type: "Feature",
    id,
    properties: { name, population, municipalityCode },
    geometry,
  });
  return [
    region(1, "Centro", 1000, "14039", box(-103.4, 20.6, -103.35, 20.7)),
    region(2, "Oblatos", 600, "14039", box(-103.35, 20.6, -103.3, 20.7)),
    region(3, "Zapopan centro", 2000, "14120", box(-103.5, 20.6, -103.4, 20.7)),
  ];
}

/** Every saved version, oldest first, with the partition as it stood. */
let versions: { summary: PartitionVersion; regions: Region[] }[] = [];
let nextRegionId = 4;
let saveFailure: SaveFailure | undefined;

function resetRegions() {
  versions = [
    {
      summary: { number: 1, createdAt: "2026-01-01T00:00:00Z", added: [1, 2, 3], changed: [], retired: [] },
      regions: initialRegions(),
    },
  ];
  nextRegionId = 4;
  saveFailure = undefined;
}
resetRegions();

// Phenomena. The mock keeps what admins save and checks only the revision and the status
// rules; checking definitions is the API's job, covered by the API's own tests.

let phenomena: Phenomenon[] = [];
let nextPhenomenonId = 1;
let phenomenonFailure: PhenomenonFailure | undefined;
/** The last computation of each phenomenon's index, by phenomenon id, as a test sets it. */
let indexes = new Map<number, PhenomenonIndex>();
/** Each phenomenon's index history, oldest first, as a test seeds it. */
let indexHistories = new Map<number, { snapshotId: number; index: PhenomenonIndex }[]>();
let nextSnapshotId = 1;
/** Where every seeded history starts. */
const indexHistorySince = "2026-11-28T06:00:00Z";

function resetPhenomena() {
  phenomena = [];
  nextPhenomenonId = 1;
  phenomenonFailure = undefined;
  indexes = new Map();
  indexHistories = new Map();
  nextSnapshotId = 1;
}
resetPhenomena();

// Categories, with the API's rules on names and on deleting one in use.

let categories: Category[] = [];
let nextCategoryId = 1;

function resetCategories() {
  categories = [];
  nextCategoryId = 1;
}
resetCategories();

// Subscriptions, with the API's rules: one per account and phenomenon, only to a published
// phenomenon, only with a verified email, and with regions of the current partition. Each has one
// unsubscribe token, kept as long as it exists.

let subscriptions: { accountId: string; token: string; subscription: Subscription }[] = [];
let subscriptionFailure: SubscriptionFailure | undefined;

function resetSubscriptions() {
  subscriptions = [];
  subscriptionFailure = undefined;
}
resetSubscriptions();

// The notification history: the mails the API recorded as sent, by the username of the account
// they went to, as the test seeds them before that account has signed in.

let notifications: { username: string; notification: Notification }[] = [];

function resetNotifications() {
  notifications = [];
}
resetNotifications();

const categoryNameKey = (name: string) =>
  name.trim().replace(/\s+/gu, " ").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function storeCategory({ name, description }: CategoryDefinition): Category | { taken: number } {
  const taken = categories.find((category) => categoryNameKey(category.name) === categoryNameKey(name));
  if (taken) {
    return { taken: taken.id };
  }
  const now = new Date().toISOString();
  const category: Category = { id: nextCategoryId++, name: name.trim().replace(/\s+/gu, " "), description, createdAt: now, updatedAt: now };
  categories.push(category);
  return category;
}

const categoriesByName = () => [...categories].sort((a, b) => a.name.localeCompare(b.name));

/** A new phenomenon starts with a refresh interval of 60 minutes, no smoothing, no color stops and no notifications, as the API's do. */
function storePhenomenon(
  definition: PhenomenonDefinition,
  status: Phenomenon["status"] = "draft",
  refreshIntervalMinutes = 60,
  indexSmoothing: Phenomenon["indexSmoothing"] = null,
  indexColorStops: number[] | null = null,
  notifications: Phenomenon["notifications"] = null,
  formalComplaint: Phenomenon["formalComplaint"] = { message: "", contacts: [] },
): Phenomenon {
  const now = new Date().toISOString();
  const phenomenon: Phenomenon = {
    id: nextPhenomenonId++,
    ...definition,
    refreshIntervalMinutes,
    indexSmoothing,
    indexColorStops,
    notifications,
    formalComplaint,
    status,
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };
  phenomena.push(phenomenon);
  return phenomenon;
}

function hasBlank(node: WeightingExpression): boolean {
  return node.kind === "blank" || (node.kind === "operation" && (hasBlank(node.left) || hasBlank(node.right)));
}

const transitions: Record<Phenomenon["status"], Phenomenon["status"][]> = { draft: ["published"], published: ["archived"], archived: ["published"] };

function partitionAt(entry: { summary: PartitionVersion; regions: Region[] }): RegionPartition {
  return { type: "FeatureCollection", version: entry.summary.number, createdAt: entry.summary.createdAt, features: entry.regions };
}

/** Applies a change as the API would once it passes its checks. */
function savePartition(change: PartitionChange, author: Account): PartitionVersion {
  const latest = versions.at(-1)!;
  const regions = new Map(latest.regions.map((region) => [region.id, region]));
  const summary: PartitionVersion = {
    number: latest.summary.number + 1,
    createdAt: new Date().toISOString(),
    author: { id: author.id, ...(author.username && { username: author.username }), ...(author.name && { name: author.name }) },
    added: [],
    changed: [],
    retired: [...change.retiredRegionIds],
  };
  for (const id of change.retiredRegionIds) {
    regions.delete(id);
  }
  for (const draft of change.regions) {
    const id = draft.id ?? nextRegionId++;
    (draft.id === undefined ? summary.added : summary.changed).push(id);
    regions.set(id, {
      type: "Feature",
      id,
      properties: { name: draft.name, population: draft.population, municipalityCode: draft.municipalityCode },
      geometry: draft.geometry,
    });
  }
  versions.push({ summary, regions: [...regions.values()] });
  return summary;
}

function send(response: ServerResponse, status: number, body?: unknown, headers: Record<string, string> = {}) {
  response.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": webOrigin,
    ...headers,
  });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}

function fail(response: ServerResponse, status: number, code: string, message: string) {
  const body: ErrorBody = { code, message };
  send(response, status, body, status === 401 ? { "www-authenticate": "Bearer" } : {});
}

async function readJson<T>(request: IncomingMessage): Promise<T> {
  let raw = "";
  for await (const chunk of request) {
    raw += (chunk as Buffer).toString();
  }
  return JSON.parse(raw || "{}") as T;
}

async function readText(request: IncomingMessage): Promise<string> {
  let raw = "";
  for await (const chunk of request) {
    raw += (chunk as Buffer).toString();
  }
  return raw;
}

/** The mock reads simple CSV only: no quoted cells. The API's own tests cover the format. */
function parseSimpleCsv(text: string): string[][] {
  return text
    .replace(/^\uFEFF/u, "")
    .split(/\r\n|\n|\r/u)
    .filter((line) => line.trim() !== "")
    .map((line) => line.split(","));
}

function sendCsv(response: ServerResponse, body: string) {
  response.writeHead(200, { "content-type": "text/csv; charset=utf-8", "access-control-allow-origin": webOrigin });
  response.end(body);
}

interface Claims {
  sub: string;
  preferred_username?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  email?: string;
  email_verified?: boolean;
}

function claimsOf(request: IncomingMessage): Claims | undefined {
  const token = request.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  const payload = token?.split(".")[1];
  if (!payload) {
    return undefined;
  }
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as Partial<Claims>;
    return typeof claims.sub === "string" ? (claims as Claims) : undefined;
  } catch {
    return undefined;
  }
}

/** The caller's account, created on first sight and refreshed from the token, as the API does. */
function accountOf(claims: Claims): Account {
  let entry = accounts.find((candidate) => candidate.subject === claims.sub);
  if (!entry) {
    const role: Role =
      (claims.preferred_username && rolesByUsername.get(claims.preferred_username)) ||
      (claims.preferred_username && admins.has(claims.preferred_username) ? "admin" : "user");
    entry = { subject: claims.sub, account: { id: randomUUID(), role, locale: "en", createdAt: new Date().toISOString() } };
    accounts.push(entry);
  }
  entry.account = edited.has(claims.sub)
    ? { ...entry.account, username: claims.preferred_username }
    : {
        ...entry.account,
        username: claims.preferred_username,
        name: claims.name,
        firstName: claims.given_name,
        lastName: claims.family_name,
        email: claims.email,
      };
  return entry.account;
}

/** A language the next `PUT /accounts/me/locale` refuses, to test the failure. */
let localeFailure: { status: 400 | 401 | 404 | 409; code: string } | undefined;

async function chooseLocale(request: IncomingMessage, response: ServerResponse, accountId: string) {
  const body = await readJson<{ locale?: unknown }>(request);
  if (localeFailure) {
    const { status, code } = localeFailure;
    localeFailure = undefined;
    return fail(response, status, code, "Mocked failure.");
  }
  const entry = accounts.find((candidate) => candidate.account.id === accountId);
  if (!entry) {
    return fail(response, 404, "account_not_found", "No account has that id.");
  }
  if (body.locale !== "es" && body.locale !== "en") {
    return fail(response, 400, "invalid_request", "Not a language.");
  }
  entry.account = { ...entry.account, locale: body.locale };
  return send(response, 200, entry.account);
}

/**
 * Changes an account's details as the API does: duplicates are refused, and nothing changes on a
 * failure. On the caller's own account the email does not change here: one sent back unchanged
 * is accepted, and any other refused, since Keycloak confirms a new one first.
 */
async function editProfile(request: IncomingMessage, response: ServerResponse, accountId: string, callerId: string) {
  const body = await readJson<Omit<AccountProfile, "email"> & { email?: string }>(request);
  if (profileFailure) {
    const { status, code } = profileFailure;
    profileFailure = undefined;
    return fail(response, status, code, "Mocked failure.");
  }
  const entry = accounts.find((candidate) => candidate.account.id === accountId);
  if (!entry) {
    return fail(response, 404, "account_not_found", "No account has that id.");
  }
  const current = entry.account.email;
  if (accountId === callerId && body.email !== undefined && body.email.toLowerCase() !== current?.toLowerCase()) {
    return fail(response, 400, "email_change_needs_confirmation", "Change your email through the identity provider.");
  }
  const email = accountId === callerId ? current : body.email;
  const taken = accounts.some(
    (candidate) => candidate !== entry && email !== undefined && candidate.account.email?.toLowerCase() === email.toLowerCase(),
  );
  if (taken) {
    return fail(response, 409, "email_already_in_use", "Another account already uses that email.");
  }
  edited.add(entry.subject);
  entry.account = {
    ...entry.account,
    firstName: body.firstName,
    lastName: body.lastName,
    name: `${body.firstName} ${body.lastName}`,
    // Keycloak keeps emails in lower case.
    email: email?.toLowerCase(),
  };
  return send(response, 200, entry.account);
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? "/", `http://localhost:${port}`);
  const route = `${request.method} ${url.pathname}`;

  // Test controls.
  if (route === "POST /__mock/health-mode") {
    mode = (await readJson<{ mode: HealthMode }>(request)).mode;
    return send(response, 200, { mode });
  }
  if (route === "POST /__mock/reset") {
    const { seed = [] } = await readJson<{ seed?: SeedAccount[] }>(request);
    mode = "ok";
    roleChangeFailure = undefined;
    profileFailure = undefined;
    localeFailure = undefined;
    edited = new Set();
    rolesByUsername = new Map();
    resetRegions();
    resetPhenomena();
    resetCategories();
    resetReports();
    resetSubscriptions();
    resetNotifications();
    const createdAt = Date.parse("2026-01-01T00:00:00Z");
    accounts = seed.map(({ username, role, name, createdAt: at, locale }, index) => ({
      subject: randomUUID(),
      account: {
        id: randomUUID(),
        username,
        ...(name && { name, firstName: name.split(" ")[0], lastName: name.split(" ").slice(1).join(" ") }),
        email: `${username}@example.test`,
        role,
        locale: locale ?? "en",
        createdAt: at ?? new Date(createdAt + index * 60_000).toISOString(),
      },
    }));
    return send(response, 200, {});
  }
  if (route === "POST /__mock/history-rebuild") {
    const { phenomenonId, state, from } = await readJson<{ phenomenonId: number; state: "up_to_date" | "waiting" | "running"; from?: string }>(request);
    if (state === "up_to_date") {
      rebuilds.delete(phenomenonId);
    } else {
      rebuilds.set(phenomenonId, { state, from: from ?? "2026-11-01" });
    }
    return send(response, 200, {});
  }
  if (route === "POST /__mock/roles") {
    rolesByUsername = new Map(Object.entries(await readJson<Record<string, Role>>(request)));
    return send(response, 200, {});
  }
  if (route === "POST /__mock/locale-failure") {
    localeFailure = await readJson<NonNullable<typeof localeFailure>>(request);
    return send(response, 200, {});
  }
  if (route === "POST /__mock/profile-failure") {
    profileFailure = await readJson<ProfileFailure>(request);
    return send(response, 200, {});
  }
  if (route === "POST /__mock/role-change-failure") {
    roleChangeFailure = await readJson<RoleChangeFailure>(request);
    return send(response, 200, {});
  }

  if (route === "POST /__mock/categories") {
    // Stores categories as if an admin had created them before the test.
    const { items } = await readJson<{ items: CategoryDefinition[] }>(request);
    return send(response, 200, { items: items.map((item) => storeCategory(item)) });
  }
  if (route === "POST /__mock/phenomena") {
    // Stores phenomena as if an admin had defined them before the test.
    const { items } = await readJson<{
      items: (PhenomenonDefinition & Partial<Pick<Phenomenon, "status" | "refreshIntervalMinutes" | "indexSmoothing" | "indexColorStops" | "notifications" | "formalComplaint">>)[];
    }>(request);
    return send(response, 200, {
      // A published or archived one gets color stops unless the test says otherwise, as the API requires them.
      items: items.map(({ status, refreshIntervalMinutes, indexSmoothing, indexColorStops, notifications, formalComplaint, ...definition }) =>
        storePhenomenon(
          definition,
          status,
          refreshIntervalMinutes,
          indexSmoothing,
          indexColorStops === undefined ? (status === undefined || status === "draft" ? null : [0, 10]) : indexColorStops,
          notifications,
          formalComplaint,
        ),
      ),
    });
  }
  if (route === "POST /__mock/indexes") {
    // Stores a computation of a phenomenon's index, as if the API had just run one.
    const index = await readJson<Omit<PhenomenonIndex, "computedAt" | "phenomenonRevision" | "partitionVersion"> & Partial<PhenomenonIndex>>(request);
    const phenomenon = phenomena.find((candidate) => candidate.id === index.phenomenonId)!;
    const stored: PhenomenonIndex = {
      computedAt: "2026-12-01T14:05:00Z",
      phenomenonRevision: phenomenon.revision,
      partitionVersion: versions.at(-1)!.summary.number,
      ...index,
    };
    indexes.set(index.phenomenonId, stored);
    return send(response, 200, stored);
  }
  if (route === "POST /__mock/index-history") {
    // Saves past computations of a phenomenon's index, as if the API had run them.
    const { phenomenonId, snapshots } = await readJson<{ phenomenonId: number; snapshots: Pick<PhenomenonIndex, "computedAt" | "regions">[] }>(request);
    const phenomenon = phenomena.find((candidate) => candidate.id === phenomenonId)!;
    const history = [
      ...(indexHistories.get(phenomenonId) ?? []),
      ...snapshots.map((snapshot) => ({
        snapshotId: nextSnapshotId++,
        index: { phenomenonId, phenomenonRevision: phenomenon.revision, partitionVersion: versions.at(-1)!.summary.number, ...snapshot },
      })),
    ].sort((a, b) => a.index.computedAt.localeCompare(b.index.computedAt));
    indexHistories.set(phenomenonId, history);
    return send(response, 200, { items: history.map(({ snapshotId, index }) => ({ snapshotId, computedAt: index.computedAt })) });
  }
  if (route === "POST /__mock/report-failure") {
    reportFailure = await readJson<ReportFailure>(request);
    return send(response, 200, {});
  }
  if (route === "POST /__mock/subscription-failure") {
    subscriptionFailure = await readJson<SubscriptionFailure>(request);
    return send(response, 200, {});
  }
  if (route === "POST /__mock/subscription-tokens") {
    // The unsubscribe link of each subscription, as its mails would carry it.
    return send(response, 200, { items: subscriptions.map(({ token, subscription }) => ({ phenomenonId: subscription.phenomenonId, token })) });
  }
  if (route === "POST /__mock/notifications") {
    // Records mails as sent to an account. A phenomenon's name is its current one unless given.
    const { username, items } = await readJson<{ username: string; items: (Omit<Notification, "phenomenonName"> & Partial<Pick<Notification, "phenomenonName">>)[] }>(request);
    for (const item of items) {
      const phenomenonName = item.phenomenonName ?? phenomena.find((candidate) => candidate.id === item.phenomenonId)?.name ?? `Phenomenon ${item.phenomenonId}`;
      notifications.push({ username, notification: { ...item, phenomenonName } });
    }
    return send(response, 200, {});
  }
  if (route === "POST /__mock/phenomenon-failure") {
    phenomenonFailure = await readJson<PhenomenonFailure>(request);
    return send(response, 200, {});
  }
  if (route === "POST /__mock/phenomenon-saved-elsewhere") {
    // Another admin saves first: the next change from the page is based on an old revision.
    const { id } = await readJson<{ id: number }>(request);
    const phenomenon = phenomena.find((candidate) => candidate.id === id)!;
    Object.assign(phenomenon, { name: `${phenomenon.name} (edited elsewhere)`, revision: phenomenon.revision + 1, updatedAt: new Date().toISOString() });
    return send(response, 200, phenomenon);
  }

  if (route === "POST /__mock/save-failure") {
    saveFailure = await readJson<SaveFailure>(request);
    return send(response, 200, {});
  }
  if (route === "POST /__mock/save-as-someone-else") {
    // Another admin saves first: the next save from the page is based on an old version.
    const latest = versions.at(-1)!;
    const someone: Account = { id: randomUUID(), username: "other-admin", role: "admin", locale: "en", createdAt: "2026-01-01T00:00:00Z" };
    const first = latest.regions[0]!;
    return send(
      response,
      200,
      savePartition({ baseVersion: latest.summary.number, regions: [{ id: first.id, ...first.properties, geometry: first.geometry }], retiredRegionIds: [] }, someone),
    );
  }

  // CORS preflight for the browser's authenticated calls.
  if (request.method === "OPTIONS") {
    return send(response, 204, undefined, {
      "access-control-allow-methods": "GET, PUT, POST, DELETE",
      "access-control-allow-headers": "authorization, content-type",
    });
  }

  if (route === "GET /health") {
    if (mode === "unreachable") {
      request.socket.destroy();
      return;
    }
    if (mode === "failed") {
      return fail(response, 503, "service_unavailable", "Mocked failure.");
    }
    const body: HealthBody = { status: "ok" };
    return send(response, 200, body);
  }

  // Public reads.
  if (route === "GET /municipalities") {
    return send(response, 200, municipalities);
  }
  if (route === "GET /region-partition") {
    return send(response, 200, partitionAt(versions.at(-1)!));
  }

  if (route === "GET /categories") {
    return send(response, 200, { items: categoriesByName() });
  }

  // Unsubscribing through a mail's link is public: the token is the authorization.
  if (route === "POST /subscriptions/unsubscribe") {
    const { token } = await readJson<Partial<Unsubscription>>(request);
    if (typeof token !== "string" || token.length === 0 || token.length > 256) {
      return fail(response, 400, "invalid_request", "A token is needed.");
    }
    const found = subscriptions.find((candidate) => candidate.token === token);
    if (!found) {
      return fail(response, 404, "subscription_not_found", "No subscription has that token.");
    }
    subscriptions = subscriptions.filter((candidate) => candidate !== found);
    return send(response, 204);
  }

  const phenomenonRoute = url.pathname.match(/^\/phenomena(?:\/(\d+)(\/status|\/index|\/index\/history|\/index\/history\/\d+)?)?$/);
  const reportRoute = url.pathname.match(/^\/phenomena\/(\d+)\/incident-reports$/);
  const loadRoute = url.pathname.match(/^\/phenomena\/(\d+)\/incident-report-loads(\/template)?$/);
  const rebuildRoute = url.pathname.match(/^\/phenomena\/(\d+)\/index\/history-rebuild$/);
  const categoryRoute = url.pathname.match(/^\/categories(?:\/(\d+))?$/);
  if (!url.pathname.startsWith("/accounts") && !url.pathname.startsWith("/region-partition/") && !phenomenonRoute && !reportRoute && !loadRoute && !rebuildRoute && !categoryRoute) {
    return fail(response, 404, "not_found", "Not declared by the mock.");
  }

  // Reading phenomena is public; admins also see drafts and archived ones.
  if (phenomenonRoute && request.method === "GET") {
    const caller = claimsOf(request);
    const isAdmin = caller !== undefined && accountOf(caller).role === "admin";
    const visible = phenomena.filter((phenomenon) => isAdmin || phenomenon.status === "published");
    if (!phenomenonRoute[1]) {
      const status = url.searchParams.get("status");
      if (status && status !== "published" && !isAdmin) {
        return fail(response, 403, "forbidden", "Admins only.");
      }
      const items = visible
        .filter((phenomenon) => !status || phenomenon.status === status)
        .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.id - b.id);
      return send(response, 200, { items });
    }
    const found = visible.find((phenomenon) => phenomenon.id === Number(phenomenonRoute[1]));
    if (!found) {
      return fail(response, 404, "phenomenon_not_found", "No such phenomenon.");
    }
    if (phenomenonRoute[2] === "/index") {
      const index = indexes.get(found.id);
      return index ? send(response, 200, index) : fail(response, 404, "index_not_computed", "Not computed yet.");
    }
    if (phenomenonRoute[2] === "/index/history") {
      const history = indexHistories.get(found.id) ?? [];
      return send(response, 200, { since: indexHistorySince, items: history.map(({ snapshotId, index }) => ({ snapshotId, computedAt: index.computedAt })) });
    }
    if (phenomenonRoute[2]?.startsWith("/index/history/")) {
      const snapshotId = Number(phenomenonRoute[2].split("/").at(-1));
      const snapshot = indexHistories.get(found.id)?.find((candidate) => candidate.snapshotId === snapshotId);
      return snapshot ? send(response, 200, snapshot.index) : fail(response, 404, "index_snapshot_not_found", "No such snapshot.");
    }
    return send(response, 200, found);
  }

  // The list of regions is public.
  if (route === "GET /region-partition/reference") {
    const lines = versions.at(-1)!.regions.map((region) => `${region.id},${region.properties.name},${region.properties.municipalityCode}`);
    return sendCsv(response, ["regionId,name,municipalityCode", ...lines].join("\r\n") + "\r\n");
  }

  const claims = claimsOf(request);
  if (!claims) {
    return fail(response, 401, "unauthorized", "No valid token.");
  }
  const me = accountOf(claims);

  if (route === "GET /accounts/me") {
    return send(response, 200, me);
  }

  if (route === "GET /accounts/me/incident-reports") {
    const limit = Number(url.searchParams.get("limit") ?? 50);
    const start = Number(url.searchParams.get("cursor") ?? 0);
    const phenomenonId = url.searchParams.get("phenomenonId");
    const mine = reports
      .filter((entry) => entry.authorId === me.id && (!phenomenonId || entry.report.phenomenonId === Number(phenomenonId)))
      .map((entry) => entry.report)
      .reverse();
    const end = start + limit;
    const body: IncidentReportPage = { items: mine.slice(start, end), ...(end < mine.length && { nextCursor: String(end) }) };
    return send(response, 200, body);
  }

  if (route === "GET /accounts/me/notifications") {
    // Most recently sent first, with an offset as the cursor, which holds only with the same filter.
    const limit = Number(url.searchParams.get("limit") ?? 50);
    const start = Number(url.searchParams.get("cursor") ?? 0);
    const phenomenonId = url.searchParams.get("phenomenonId");
    if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
      return fail(response, 400, "invalid_request", "The limit is out of range.");
    }
    if (!Number.isInteger(start) || start < 0) {
      return fail(response, 400, "invalid_cursor", "Not a cursor of this list.");
    }
    const mine = notifications
      .filter((entry) => entry.username === me.username && (!phenomenonId || entry.notification.phenomenonId === Number(phenomenonId)))
      .map((entry) => entry.notification)
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    const end = start + limit;
    const body: NotificationPage = { items: mine.slice(start, end), ...(end < mine.length && { nextCursor: String(end) }) };
    return send(response, 200, body);
  }

  const subscriptionRoute = url.pathname.match(/^\/accounts\/me\/subscriptions\/(\d+)$/);
  if (route === "GET /accounts/me/subscriptions") {
    // A subscription to a phenomenon that is no longer published is kept, but not listed.
    const items = subscriptions
      .filter((entry) => entry.accountId === me.id)
      .map((entry) => ({ entry, phenomenon: phenomena.find((candidate) => candidate.id === entry.subscription.phenomenonId) }))
      .filter(({ phenomenon }) => phenomenon?.status === "published")
      .map(({ entry, phenomenon }) => ({ ...entry.subscription, phenomenonName: phenomenon!.name }))
      .sort((a, b) => a.phenomenonName.localeCompare(b.phenomenonName));
    return send(response, 200, { items });
  }
  if (subscriptionRoute && request.method === "PUT") {
    const body = await readJson<SubscriptionChange>(request);
    if (subscriptionFailure) {
      const { status, code, details } = subscriptionFailure;
      subscriptionFailure = undefined;
      const failure: ErrorBody = { code, message: "Mocked failure.", ...(details && { details }) };
      return send(response, status, failure);
    }
    const phenomenon = phenomena.find((candidate) => candidate.id === Number(subscriptionRoute[1]));
    if (!phenomenon || (phenomenon.status !== "published" && me.role !== "admin")) {
      return fail(response, 404, "phenomenon_not_found", "No such phenomenon.");
    }
    if (phenomenon.status !== "published") {
      return fail(response, 409, "phenomenon_not_accepting_subscriptions", "Not published.");
    }
    if (claims.email_verified === false) {
      return fail(response, 403, "email_not_verified", "The email is not verified.");
    }
    const current = new Set(versions.at(-1)!.regions.map((region) => region.id));
    if (Array.isArray(body.regions)) {
      const unknown = body.regions.findIndex((regionId) => !current.has(regionId));
      if (unknown >= 0) {
        return send(response, 400, { code: "region_not_found", message: "Not in the partition.", details: { path: `/regions/${unknown}` } } satisfies ErrorBody);
      }
    }
    const regions = body.regions === "all" ? "all" : [...new Set(body.regions)];
    const now = new Date().toISOString();
    const existing = subscriptions.find((entry) => entry.accountId === me.id && entry.subscription.phenomenonId === phenomenon.id);
    if (existing) {
      // Changing the regions keeps the token, as in the API.
      existing.subscription = { ...existing.subscription, phenomenonName: phenomenon.name, regions, updatedAt: now };
      return send(response, 200, existing.subscription);
    }
    const subscription: Subscription = { phenomenonId: phenomenon.id, phenomenonName: phenomenon.name, regions, createdAt: now, updatedAt: now };
    subscriptions.push({ accountId: me.id, token: randomUUID(), subscription });
    return send(response, 200, subscription);
  }
  if (subscriptionRoute && request.method === "DELETE") {
    const existing = subscriptions.find((entry) => entry.accountId === me.id && entry.subscription.phenomenonId === Number(subscriptionRoute[1]));
    if (!existing) {
      return fail(response, 404, "subscription_not_found", "Not following it.");
    }
    subscriptions = subscriptions.filter((entry) => entry !== existing);
    return send(response, 204);
  }

  if (rebuildRoute && request.method === "GET") {
    if (me.role === "user") {
      return fail(response, 403, "forbidden", "Analysts only.");
    }
    const phenomenon = phenomena.find((candidate) => candidate.id === Number(rebuildRoute[1]));
    if (!phenomenon || (phenomenon.status !== "published" && me.role !== "admin")) {
      return fail(response, 404, "phenomenon_not_found", "No such phenomenon.");
    }
    return send(response, 200, rebuilds.get(phenomenon.id) ?? { state: "up_to_date" });
  }

  if (loadRoute) {
    if (me.role === "user") {
      return fail(response, 403, "forbidden", "Analysts only.");
    }
    const phenomenon = phenomena.find((candidate) => candidate.id === Number(loadRoute[1]));
    if (!phenomenon) {
      return fail(response, 404, "phenomenon_not_found", "No such phenomenon.");
    }
    if (loadRoute[2] && request.method === "GET") {
      const keys = phenomenon.characteristics.filter((characteristic) => !characteristic.retired).map((characteristic) => characteristic.key);
      return sendCsv(response, `${["regionId", "occurredOn", "description", ...keys].join(",")}\r\n`);
    }
    if (!loadRoute[2] && request.method === "POST") {
      const text = await readText(request);
      if (reportFailure) {
        const { status, code, details } = reportFailure;
        reportFailure = undefined;
        return send(response, status, { code, message: "Mocked failure.", ...(details && { details }) } satisfies ErrorBody);
      }
      if (phenomenon.status !== "published") {
        return fail(response, 409, "phenomenon_not_accepting_reports", "Not published.");
      }
      const seen = loadedFiles.get(phenomenon.id) ?? new Set<string>();
      if (seen.has(text)) {
        return fail(response, 409, "incident_report_load_duplicate", "Already loaded.");
      }
      const [header, ...rows] = parseSimpleCsv(text);
      const regionColumn = header?.indexOf("regionId") ?? -1;
      const dayColumn = header?.indexOf("occurredOn") ?? -1;
      if (!header || regionColumn < 0 || dayColumn < 0 || rows.length === 0) {
        return fail(response, 400, "invalid_csv_file", "Not a table of the right shape.");
      }
      const current = new Map(versions.at(-1)!.regions.map((region) => [region.id, region]));
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
      const problems: { row: number; column: string; code: string; message: string }[] = [];
      rows.forEach((cells, index) => {
        const row = index + 2;
        const regionId = Number(cells[regionColumn]);
        if (!Number.isInteger(regionId)) {
          problems.push({ row, column: "regionId", code: "invalid_region_id", message: "Not a whole number." });
        } else if (!current.has(regionId)) {
          problems.push({ row, column: "regionId", code: "region_not_found", message: "Not in the partition." });
        } else if ((cells[dayColumn] ?? "") > today) {
          problems.push({ row, column: "occurredOn", code: "occurred_in_future", message: "After today." });
        }
      });
      if (problems.length > 0) {
        return send(response, 400, { code: "invalid_incident_report_load", message: "Some rows are wrong.", details: { problems, truncated: false } } satisfies ErrorBody);
      }
      seen.add(text);
      loadedFiles.set(phenomenon.id, seen);
      // Reports about the past ask for a rebuild of the index history, from the earliest day.
      const earliest = rows.map((cells) => cells[dayColumn] ?? "").reduce((first, day) => (day < first ? day : first));
      if (earliest < today) {
        const waiting = rebuilds.get(phenomenon.id);
        rebuilds.set(phenomenon.id, { state: waiting?.state ?? "waiting", from: waiting && waiting.from < earliest ? waiting.from : earliest });
      }
      const createdAt = new Date().toISOString();
      for (const cells of rows) {
        const region = current.get(Number(cells[regionColumn]))!;
        reports.push({
          authorId: me.id,
          report: {
            id: nextReportId++,
            phenomenonId: phenomenon.id,
            phenomenonName: phenomenon.name,
            regionId: region.id,
            regionName: region.properties.name,
            occurredOn: cells[dayColumn] ?? "",
            values: {},
            createdAt,
          },
        });
      }
      return send(response, 201, { id: loadedFiles.size, phenomenonId: phenomenon.id, reportCount: rows.length, createdAt } satisfies components["schemas"]["IncidentReportLoad"]);
    }
    return fail(response, 404, "not_found", "Not declared by the mock.");
  }

  if (reportRoute && request.method === "POST") {
    const draft = await readJson<IncidentReportDraft>(request);
    if (reportFailure) {
      const { status, code, details } = reportFailure;
      reportFailure = undefined;
      const failure: ErrorBody = { code, message: "Mocked failure.", ...(details && { details }) };
      return send(response, status, failure);
    }
    const phenomenon = phenomena.find((candidate) => candidate.id === Number(reportRoute[1]));
    if (!phenomenon || (phenomenon.status !== "published" && me.role !== "admin")) {
      return fail(response, 404, "phenomenon_not_found", "No such phenomenon.");
    }
    if (phenomenon.status !== "published") {
      return fail(response, 409, "phenomenon_not_accepting_reports", "Not published.");
    }
    const region = versions.at(-1)!.regions.find((candidate) => candidate.id === draft.regionId);
    if (!region) {
      return send(response, 400, { code: "region_not_found", message: "Not in the partition.", details: { path: "/regionId" } } satisfies ErrorBody);
    }
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
    if (draft.occurredOn > today) {
      return send(response, 400, { code: "occurred_in_future", message: "After today.", details: { path: "/occurredOn" } } satisfies ErrorBody);
    }
    const report: IncidentReport = {
      id: nextReportId++,
      phenomenonId: phenomenon.id,
      phenomenonName: phenomenon.name,
      regionId: region.id,
      regionName: region.properties.name,
      occurredOn: draft.occurredOn,
      ...(draft.description !== undefined && { description: draft.description }),
      values: draft.values,
      createdAt: new Date().toISOString(),
    };
    reports.push({ authorId: me.id, report });
    return send(response, 201, report);
  }

  // Anyone may choose their own language.
  if (route === "PUT /accounts/me/locale") {
    return chooseLocale(request, response, me.id);
  }

  // Anyone may edit their own details.
  if (route === "PUT /accounts/me/profile") {
    return editProfile(request, response, me.id, me.id);
  }

  if (me.role !== "admin") {
    return fail(response, 403, "forbidden", "Admins only.");
  }

  if (route === "GET /accounts") {
    const query = url.searchParams;
    const limit = Number(query.get("limit") ?? 50);
    const start = Number(query.get("cursor") ?? 0);
    if (!Number.isInteger(limit) || limit < 1 || limit > 200 || !Number.isInteger(start) || start < 0) {
      return fail(response, 400, "invalid_request", "limit or cursor is not valid.");
    }
    // The same filters as the API: optional, combined with AND.
    const role = query.get("role");
    const text = query.get("q")?.toLowerCase();
    const from = query.has("createdFrom") ? Date.parse(query.get("createdFrom")!) : undefined;
    const before = query.has("createdBefore") ? Date.parse(query.get("createdBefore")!) : undefined;
    if (from !== undefined && before !== undefined && from >= before) {
      return fail(response, 400, "invalid_date_range", "createdFrom must be earlier than createdBefore.");
    }
    const matching = accounts
      .map((entry) => entry.account)
      .filter(
        (account) =>
          (!role || account.role === role) &&
          (!text || [account.username, account.name, account.email].some((field) => field?.toLowerCase().includes(text))) &&
          (from === undefined || Date.parse(account.createdAt) >= from) &&
          (before === undefined || Date.parse(account.createdAt) < before),
      );
    const end = start + limit;
    const body: AccountPage = {
      items: matching.slice(start, end),
      ...(end < matching.length && { nextCursor: String(end) }),
    };
    return send(response, 200, body);
  }

  if (route === "GET /region-partition/versions") {
    const limit = Number(url.searchParams.get("limit") ?? 50);
    const start = Number(url.searchParams.get("cursor") ?? 0);
    const newestFirst = versions.map((entry) => entry.summary).reverse();
    const end = start + limit;
    const body: PartitionVersionPage = {
      items: newestFirst.slice(start, end),
      ...(end < newestFirst.length && { nextCursor: String(end) }),
    };
    return send(response, 200, body);
  }
  const versionRoute = url.pathname.match(/^\/region-partition\/versions\/(\d+)$/);
  if (request.method === "GET" && versionRoute) {
    const entry = versions.find((candidate) => candidate.summary.number === Number(versionRoute[1]));
    return entry ? send(response, 200, partitionAt(entry)) : fail(response, 404, "partition_version_not_found", "No such version.");
  }
  if (route === "POST /region-partition/versions") {
    const change = await readJson<PartitionChange>(request);
    if (saveFailure) {
      const { status, code, details } = saveFailure;
      saveFailure = undefined;
      const body: ErrorBody = { code, message: "Mocked failure.", ...(details && { details }) };
      return send(response, status, body);
    }
    if (change.baseVersion !== versions.at(-1)!.summary.number) {
      return fail(response, 409, "partition_version_conflict", "The partition changed since baseVersion.");
    }
    if (change.regions.length === 0 && change.retiredRegionIds.length === 0) {
      return fail(response, 400, "empty_change", "The change changes nothing.");
    }
    return send(response, 201, savePartition(change, me));
  }

  if (route === "POST /categories") {
    const stored = storeCategory(await readJson<CategoryDefinition>(request));
    return "taken" in stored
      ? send(response, 409, { code: "category_name_taken", message: "Taken.", details: { categoryId: stored.taken } } satisfies ErrorBody)
      : send(response, 201, stored);
  }
  if (categoryRoute?.[1]) {
    const category = categories.find((candidate) => candidate.id === Number(categoryRoute[1]));
    if (!category) {
      return fail(response, 404, "category_not_found", "No such category.");
    }
    if (request.method === "DELETE") {
      if (phenomena.some((phenomenon) => phenomenon.categoryId === category.id)) {
        return fail(response, 409, "category_in_use", "A phenomenon uses it.");
      }
      categories = categories.filter((candidate) => candidate !== category);
      return send(response, 204);
    }
    if (request.method === "PUT") {
      const { name, description } = await readJson<CategoryDefinition>(request);
      const taken = categories.find((other) => other !== category && categoryNameKey(other.name) === categoryNameKey(name));
      if (taken) {
        return send(response, 409, { code: "category_name_taken", message: "Taken.", details: { categoryId: taken.id } } satisfies ErrorBody);
      }
      Object.assign(category, { name: name.trim().replace(/\s+/gu, " "), description, updatedAt: new Date().toISOString() });
      return send(response, 200, category);
    }
  }

  if (route === "POST /phenomena") {
    return send(response, 201, storePhenomenon(await readJson<PhenomenonDefinition>(request)));
  }
  if (phenomenonRoute?.[1]) {
    const phenomenon = phenomena.find((candidate) => candidate.id === Number(phenomenonRoute[1]));
    if (!phenomenon) {
      return fail(response, 404, "phenomenon_not_found", "No such phenomenon.");
    }
    if (request.method === "DELETE") {
      if (phenomenon.status !== "draft") {
        return fail(response, 409, "phenomenon_not_draft", "Only a draft can be deleted.");
      }
      phenomena = phenomena.filter((candidate) => candidate !== phenomenon);
      return send(response, 204);
    }
    if (request.method === "PUT") {
      const body = await readJson<PhenomenonChange & PhenomenonStatusChange>(request);
      if (phenomenonFailure) {
        const { status, code, details } = phenomenonFailure;
        phenomenonFailure = undefined;
        const failure: ErrorBody = { code, message: "Mocked failure.", ...(details && { details }) };
        return send(response, status, failure);
      }
      if (body.baseRevision !== phenomenon.revision) {
        return fail(response, 409, "phenomenon_revision_conflict", "The phenomenon changed since baseRevision.");
      }
      if (phenomenonRoute[2]) {
        if (!transitions[phenomenon.status].includes(body.status)) {
          return fail(response, 409, "invalid_status_transition", "Not allowed.");
        }
        if (body.status === "published" && hasBlank(phenomenon.weightingFunction)) {
          return fail(response, 400, "incomplete_weighting_function", "The function has a blank.");
        }
        if (body.status === "published" && phenomenon.categoryId === undefined) {
          return send(response, 400, { code: "phenomenon_without_category", message: "No category.", details: { path: "/categoryId" } } satisfies ErrorBody);
        }
        if (body.status === "published" && phenomenon.indexColorStops === null) {
          return send(response, 400, { code: "phenomenon_without_index_color_stops", message: "No color stops.", details: { path: "/indexColorStops" } } satisfies ErrorBody);
        }
        Object.assign(phenomenon, { status: body.status });
      } else {
        const { name, description, characteristics, weightingFunction, refreshIntervalMinutes, indexSmoothing, indexColorStops, notifications, formalComplaint, categoryId } = body;
        const wayless = formalComplaint?.contacts.findIndex((contact) => contact.phones.length + contact.emails.length === 0) ?? -1;
        if (wayless !== -1) {
          return send(response, 400, {
            code: "complaint_contact_without_way",
            message: "A contact needs a phone or an email.",
            details: { path: `/formalComplaint/contacts/${wayless}` },
          } satisfies ErrorBody);
        }
        // Omitted keeps the category, null clears it, as in the API.
        const nextCategory = categoryId === undefined ? phenomenon.categoryId : (categoryId ?? undefined);
        if (nextCategory === undefined && phenomenon.status !== "draft") {
          return send(response, 400, { code: "phenomenon_without_category", message: "No category.", details: { path: "/categoryId" } } satisfies ErrorBody);
        }
        // Omitted keeps the color stops, null clears them, which only a draft may be.
        const nextStops = indexColorStops === undefined ? phenomenon.indexColorStops : indexColorStops;
        if (nextStops === null && phenomenon.status !== "draft") {
          return send(response, 400, { code: "phenomenon_without_index_color_stops", message: "No color stops.", details: { path: "/indexColorStops" } } satisfies ErrorBody);
        }
        // As the API does, a change without an index setting keeps the current one; null stops
        // smoothing or notifications.
        Object.assign(phenomenon, {
          name,
          description,
          characteristics,
          weightingFunction,
          refreshIntervalMinutes: refreshIntervalMinutes ?? phenomenon.refreshIntervalMinutes,
          indexSmoothing: indexSmoothing === undefined ? phenomenon.indexSmoothing : indexSmoothing,
          indexColorStops: nextStops,
          notifications: notifications === undefined ? phenomenon.notifications : notifications,
          formalComplaint: formalComplaint ?? phenomenon.formalComplaint,
        });
        if (nextCategory === undefined) {
          delete phenomenon.categoryId;
        } else {
          phenomenon.categoryId = nextCategory;
        }
      }
      Object.assign(phenomenon, { revision: phenomenon.revision + 1, updatedAt: new Date().toISOString() });
      return send(response, 200, phenomenon);
    }
  }

  const profileRoute = url.pathname.match(/^\/accounts\/([^/]+)\/profile$/);
  if (request.method === "PUT" && profileRoute) {
    return editProfile(request, response, profileRoute[1]!, me.id);
  }

  const roleRoute = url.pathname.match(/^\/accounts\/([^/]+)\/role$/);
  if (request.method === "PUT" && roleRoute) {
    const { role } = await readJson<ChangeRoleBody>(request);
    if (roleChangeFailure) {
      const { status, code } = roleChangeFailure;
      roleChangeFailure = undefined;
      return fail(response, status, code, "Mocked failure.");
    }
    const entry = accounts.find((candidate) => candidate.account.id === roleRoute[1]);
    if (!entry) {
      return fail(response, 404, "account_not_found", "No account has that id.");
    }
    if (entry.account.id === me.id) {
      return fail(response, 403, "own_role_change_forbidden", "Admins cannot change their own role.");
    }
    entry.account = { ...entry.account, role };
    return send(response, 200, entry.account);
  }

  return fail(response, 404, "not_found", "Not declared by the mock.");
}

createServer((request, response) => {
  handle(request, response).catch((error: unknown) => {
    console.error(error);
    fail(response, 500, "internal_error", "The mock failed.");
  });
}).listen(port, () => console.log(`Mock API on http://localhost:${port}`));
