import { GET, POST } from "@/app/api/subscriptions/route";
import { prisma } from "@/lib/prisma";
import { createUser, disconnect, makeRequest, resetDb } from "../helpers";

const VALID = { plan: "MONTHLY" };

type TestUser = Awaited<ReturnType<typeof createUser>>;

beforeEach(resetDb);
afterAll(disconnect);

function post(body: unknown, user?: TestUser | null) {
  return makeRequest("/api/subscriptions", { method: "POST", body, ...(user ? { user } : {}) });
}

describe("POST /api/subscriptions", () => {
  it("rejects anonymous calls with 401", async () => {
    const res = await POST(await post(VALID));

    expect(res.status).toBe(401);
  });

  it("forbids non-client roles with 403", async () => {
    const manager = await createUser("MANAGER");
    const res = await POST(await post(VALID, manager));

    expect(res.status).toBe(403);
  });

  it("rejects an unknown plan with 400", async () => {
    const client = await createUser("CLIENT");
    const res = await POST(await post({ plan: "YEARLY" }, client));

    expect(res.status).toBe(400);
    expect((await res.json()).fieldErrors.plan).toBeDefined();
  });

  it("creates the monthly subscription", async () => {
    const client = await createUser("CLIENT");

    const res = await POST(await post(VALID, client));
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.subscription).toMatchObject({
      plan: "MONTHLY",
      planName: "Abonnement mensuel",
      hoursIncluded: 30,
      hoursUsed: 0,
      hoursRemaining: 30,
      priceMillimes: 20_000,
      discountPercent: 20,
      status: "ACTIVE",
      active: true,
    });
    const saved = await prisma.subscription.findFirst({ where: { userId: client.id } });
    expect(saved).not.toBeNull();
    expect(saved!.endAt.getTime()).toBeGreaterThan(saved!.startAt.getTime());
  });

  it("refuses a second active subscription", async () => {
    const client = await createUser("CLIENT");
    const first = await POST(await post(VALID, client));
    expect(first.status).toBe(201);

    const second = await POST(await post(VALID, client));

    expect(second.status).toBe(409);
    expect(await prisma.subscription.count({ where: { userId: client.id } })).toBe(1);
  });
});

describe("GET /api/subscriptions", () => {
  it("rejects anonymous calls with 401", async () => {
    const res = await GET(await makeRequest("/api/subscriptions"));

    expect(res.status).toBe(401);
  });

  it("forbids non-client roles with 403", async () => {
    const manager = await createUser("MANAGER");
    const res = await GET(await makeRequest("/api/subscriptions", { user: manager }));

    expect(res.status).toBe(403);
  });

  it("returns null when the client has no subscription", async () => {
    const client = await createUser("CLIENT");

    const res = await GET(await makeRequest("/api/subscriptions", { user: client }));

    expect(res.status).toBe(200);
    expect((await res.json()).subscription).toBeNull();
  });

  it("returns the active subscription", async () => {
    const client = await createUser("CLIENT");
    await POST(await post(VALID, client));

    const res = await GET(await makeRequest("/api/subscriptions", { user: client }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.subscription).toMatchObject({ plan: "MONTHLY", active: true, hoursRemaining: 30 });
  });
});
