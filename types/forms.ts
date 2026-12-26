export type FormState = {
  error?: string;
  success?: string;
  fields?: Record<string, string[] | undefined>;
  values?: Record<string, string | undefined>;
} | null;
