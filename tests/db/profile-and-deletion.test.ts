import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createOrder, createUser, type Db } from "./harness";

let db: Db;
let ama: string;
let kofi: string;

const profile = async (id: string) =>
  (await db.query<{ full_name: string | null; phone: string | null; role: string }>(`select full_name, phone, role from public.profiles where id = $1`, [id])).rows[0];

beforeAll(async () => {
  db = await createDb();
  ama = await createUser(db, "ama@example.com", { full_name: "Ama" });
  kofi = await createUser(db, "kofi@example.com", { full_name: "Kofi" });
});
afterAll(async () => {
  await db.close();
});

describe("customers editing their own details", () => {
  it("lets a customer change their own name and phone number", async () => {
    await as(db, { userId: ama }, () =>
      db.query(`update public.profiles set full_name = 'Ama Mensah', phone = '+233241234567' where id = $1`, [ama]),
    );
    expect(await profile(ama)).toMatchObject({ full_name: "Ama Mensah", phone: "+233241234567" });
  });

  it("never lets them change their role", async () => {
    await expect(
      as(db, { userId: ama }, () => db.query(`update public.profiles set role = 'admin' where id = $1`, [ama])),
    ).rejects.toThrow(/permission denied/i);
    expect((await profile(ama)).role).toBe("customer");
  });

  it("never lets them change someone else's details", async () => {
    await as(db, { userId: ama }, () => db.query(`update public.profiles set full_name = 'Taken over' where id = $1`, [kofi]));
    expect((await profile(kofi)).full_name).toBe("Kofi");
  });

  it("refuses a phone number that isn't in international form", async () => {
    await expect(
      as(db, { userId: ama }, () => db.query(`update public.profiles set phone = '0241234567' where id = $1`, [ama])),
    ).rejects.toThrow();
  });
});

describe("deleting an account", () => {
  it("removes the profile but keeps the customer's orders, unlinked", async () => {
    const orderId = await createOrder(db, { userId: kofi });
    await db.query(`delete from auth.users where id = $1`, [kofi]);

    expect(await profile(kofi)).toBeUndefined();
    const order = (await db.query<{ user_id: string | null; customer_name: string }>(`select user_id, customer_name from public.orders where id = $1`, [orderId])).rows[0];
    expect(order).toEqual({ user_id: null, customer_name: "Test Customer" });
  });
});
