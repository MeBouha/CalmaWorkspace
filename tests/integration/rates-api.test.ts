import { prisma } from "@/lib/prisma";
import { GET, PUT } from "@/app/api/manager/rates/route";
import { createUser, disconnect, makeRequest, resetDb } from "../helpers";

beforeEach(resetDb);
afterAll(disconnect);

const grid = (overrides: Record<string, { hourlyMillimes: number; dailyMillimes: number }> = {}) => ({
  rates: (["INDIVIDUAL", "MULTI_PERSON", "MEETING", "TRAINING"] as const).map((type) => ({
    type,
    ...(overrides[type] ?? { hourlyMillimes: 3000, dailyMillimes: 15000 }),
  })),
});

describe("GET /api/manager/rates", () => {
  it("rejects anonymous with 401", async () => {
    const res = await GET(await makeRequest("/api/manager/rates"));
    expect(res.status).toBe(401);
  });

  it("rejects a client with 403", async () => {
    const client = await createUser("CLIENT");
    const res = await GET(await makeRequest("/api/manager/rates", { user: client }));
    expect(res.status).toBe(403);
  });

  it("returns the grid to a manager", async () => {
    const manager = await createUser("MANAGER");
    const res = await GET(await makeRequest("/api/manager/rates", { user: manager }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.rates).toHaveLength(4);
  });
});

describe("PUT /api/manager/rates", () => {
  it("rejects a client with 403", async () => {
    const client = await createUser("CLIENT");
    const res = await PUT(
      await makeRequest("/api/manager/rates", { method: "PUT", body: grid(), user: client }),
    );
    expect(res.status).toBe(403);
  });

  it("saves the grid for a manager", async () => {
    const manager = await createUser("MANAGER");
    const res = await PUT(
      await makeRequest("/api/manager/rates", {
        method: "PUT",
        body: grid({ MEETING: { hourlyMillimes: 9500, dailyMillimes: 47000 } }),
        user: manager,
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.rates.find((r: { type: string }) => r.type === "MEETING")).toMatchObject({
      hourlyMillimes: 9500,
      dailyMillimes: 47000,
    });
    expect(await prisma.roomRate.count()).toBe(4);
  });

  it("rejects a daily rate below the hourly rate", async () => {
    const manager = await createUser("MANAGER");
    const res = await PUT(
      await makeRequest("/api/manager/rates", {
        method: "PUT",
        body: grid({ MEETING: { hourlyMillimes: 9000, dailyMillimes: 5000 } }),
        user: manager,
      }),
    );
    expect(res.status).toBe(400);
  });

  it("rejects a negative rate", async () => {
    const manager = await createUser("MANAGER");
    const res = await PUT(
      await makeRequest("/api/manager/rates", {
        method: "PUT",
        body: grid({ MEETING: { hourlyMillimes: -1, dailyMillimes: 5000 } }),
        user: manager,
      }),
    );
    expect(res.status).toBe(400);
  });

  it("rejects an incomplete grid", async () => {
    const manager = await createUser("MANAGER");
    const res = await PUT(
      await makeRequest("/api/manager/rates", {
        method: "PUT",
        body: { rates: [{ type: "MEETING", hourlyMillimes: 8000, dailyMillimes: 40000 }] },
        user: manager,
      }),
    );
    expect(res.status).toBe(400);
  });

  it("rejects a duplicated room type", async () => {
    const manager = await createUser("MANAGER");
    const res = await PUT(
      await makeRequest("/api/manager/rates", {
        method: "PUT",
        body: {
          rates: [
            { type: "MEETING", hourlyMillimes: 8000, dailyMillimes: 40000 },
            { type: "MEETING", hourlyMillimes: 8000, dailyMillimes: 40000 },
            { type: "INDIVIDUAL", hourlyMillimes: 3000, dailyMillimes: 15000 },
            { type: "TRAINING", hourlyMillimes: 12000, dailyMillimes: 60000 },
          ],
        },
        user: manager,
      }),
    );
    expect(res.status).toBe(400);
  });
});
