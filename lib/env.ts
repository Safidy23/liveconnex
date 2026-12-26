// Les variables NEXT_PUBLIC_* doivent être lues littéralement pour être incluses dans le bundle.
export const publicEnv = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
};
export const isConfigured = Boolean(publicEnv.url && publicEnv.anonKey);
