"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isConfigured, publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { forgotSchema, loginSchema, resetSchema, signupSchema } from "@/lib/validations";
import type { FormState } from "@/types/forms";

const NOT_CONFIGURED: FormState = { error: "Supabase n'est pas encore configuré (voir .env.example)." };

function parse<T extends z.ZodType>(schema: T, data: FormData) {
  const values = Object.fromEntries(data) as Record<string, string>;
  const result = schema.safeParse(values);
  // On ne renvoie jamais les mots de passe au navigateur.
  const kept = { email: values.email, username: values.username, display_name: values.display_name };
  if (result.success) return { data: result.data as z.infer<T>, kept, state: null };
  return { data: null, kept, state: { fields: z.flattenError(result.error).fieldErrors, values: kept } as FormState };
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  if (!isConfigured) return NOT_CONFIGURED;
  const { data, state, kept } = parse(loginSchema, form);
  if (!data) return state;
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(data);
  if (error) {
    return {
      values: kept,
      error: error.code === "email_not_confirmed" ? "Confirmez d'abord votre adresse e-mail." : "E-mail ou mot de passe incorrect.",
    };
  }
  redirect("/feed");
}

function signupError(code?: string) {
  const messages: Record<string, string> = {
    over_email_send_rate_limit: "Trop d'e-mails envoyés par Supabase. Réessayez dans une heure.",
    over_request_rate_limit: "Trop de tentatives. Patientez quelques minutes.",
    email_address_not_authorized: "L'envoi d'e-mails n'est pas autorisé pour cette adresse (SMTP à configurer).",
    email_address_invalid: "Cette adresse e-mail est refusée.",
    user_already_exists: "Un compte existe déjà avec cette adresse.",
    weak_password: "Mot de passe trop faible : choisissez-en un plus long et varié.",
    signup_disabled: "Les inscriptions sont désactivées dans Supabase.",
  };
  return messages[code ?? ""] ?? `Inscription impossible (${code ?? "erreur inconnue"}).`;
}

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  if (!isConfigured) return NOT_CONFIGURED;
  const { data, state, kept } = parse(signupSchema, form);
  if (!data) return state;
  const supabase = await createClient();
  const { email, password, username, display_name } = data;
  const { data: result, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { username, display_name }, emailRedirectTo: `${publicEnv.appUrl}/auth/confirm` },
  });
  if (error) {
    // Code et statut uniquement : aucune donnée personnelle dans les journaux.
    console.error("signup:", error.status, error.code);
    return { values: kept, error: signupError(error.code) };
  }
  if (result.session) redirect("/feed");
  return { success: "Si cette adresse est disponible, un e-mail de confirmation vient d'être envoyé." };
}

export async function forgotPassword(_: FormState, form: FormData): Promise<FormState> {
  if (!isConfigured) return NOT_CONFIGURED;
  const { data, state } = parse(forgotSchema, form);
  if (!data) return state;
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(data.email, {
    redirectTo: `${publicEnv.appUrl}/auth/confirm?next=/reset-password`,
  });
  return { success: "Si un compte existe, un lien de réinitialisation a été envoyé." };
}

export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  if (!isConfigured) return NOT_CONFIGURED;
  const { data, state } = parse(resetSchema, form);
  if (!data) return state;
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: data.password });
  if (error) return { error: "Lien expiré ou mot de passe refusé. Redemandez un lien." };
  redirect("/feed");
}
