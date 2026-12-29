import { expect, test } from "vitest";
import type { EmailAccount, UsableEmail } from "../types";
import { appendAlias, patchEmailGroups, toListAccount, upsertEmails } from "./listPatches";

const email = (id: number, status: "active" | "inactive" = "active"): UsableEmail => ({
  id,
  address: `u${id}@example.com`,
  label: "",
  kind: "primary",
  status,
});

test("upsertEmails merges by id and inserts new active mail before inactive ones", () => {
  const list = [email(1), email(2, "inactive")];
  const next = upsertEmails(list, [{ ...email(1), label: "renamed" }, email(3)]);
  expect(next.map((e) => e.id)).toEqual([1, 3, 2]);
  expect(next[0].label).toBe("renamed");
});

test("patchEmailGroups rewrites the embedded group and keeps identity when untouched", () => {
  const grouped = { ...email(1), group: { id: 9, name: "old", color: "red" } };
  const list = [grouped, email(2)];
  const next = patchEmailGroups(list, { id: 9, name: "new", color: "blue" } as never);
  expect(next[0].group?.name).toBe("new");
  expect(next[1]).toBe(list[1]);
  expect(patchEmailGroups(list, { id: 5, name: "x", color: "x" } as never)).toBe(list);
});

test("toListAccount drops credentials and links aliases to the account", () => {
  const account = {
    id: 4,
    provider: "imap",
    primary_address: "a@example.com",
    display_name: "A",
    status: "active",
    imap_password: "secret",
    client_id: "cid",
    usable_emails: [email(10), { ...email(11), kind: "alias" }],
  } as EmailAccount;
  const listed = toListAccount(account);
  expect(listed).not.toHaveProperty("imap_password");
  expect(listed).not.toHaveProperty("client_id");
  expect(listed.usable_emails.every((u) => u.email_account_id === 4)).toBe(true);
  expect(listed.primary_usable_email?.id).toBe(10);
  const withAlias = appendAlias([listed], 4, { ...email(12), kind: "alias" });
  expect(withAlias[0].usable_emails.map((u) => u.id)).toEqual([10, 11, 12]);
});
