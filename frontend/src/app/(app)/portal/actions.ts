"use server";
import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";
import { callForm, fields, type FormState } from "@/lib/actions";

export async function createTicket(_p: FormState, fd: FormData): Promise<FormState> {
  const state = await callForm(() => api("/api/portal/tickets", { json: fields(fd) }));
  if (state.ok) revalidatePath("/portal/support");
  return state;
}
