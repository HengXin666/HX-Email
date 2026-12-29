import type { TempCode, TempMessage, UsableEmail } from "../../types";
import { request } from "../core";

const noStore = (signal?: AbortSignal): RequestInit => ({ cache: "no-store", signal });

export const tempMailApi = {
  createTempMail: (label: string) =>
    request<UsableEmail>("/temp-mail/cf/mailboxes", {
      method: "POST",
      body: JSON.stringify({ address: null, label }),
    }),

  archiveTempMail: (id: number) =>
    request<UsableEmail>(`/temp-mail/${id}/archive`, { method: "POST" }),

  tempMessages: (id: number, signal?: AbortSignal) =>
    request<{ messages: TempMessage[] }>(`/temp-mail/${id}/messages`, noStore(signal)).then(
      (r) => r.messages,
    ),

  tempCodes: (id: number, signal?: AbortSignal) =>
    request<{ codes: TempCode[] }>(`/temp-mail/${id}/codes`, noStore(signal)).then((r) => r.codes),

  tempLinks: (id: number, signal?: AbortSignal) =>
    request<{ links: Array<{ message_id: string; url: string }> }>(
      `/temp-mail/${id}/verification-links`,
      noStore(signal),
    ).then((r) => r.links),
};
