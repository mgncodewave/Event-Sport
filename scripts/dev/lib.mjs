import { execSync } from "node:child_process";

/** Clés de la pile Supabase LOCALE (lues dans `supabase status`, jamais saisies à la main). */
export function localSupabase() {
  let output;
  try {
    output = execSync(
      "pnpm exec supabase status -o env" +
        " --override-name api.url=NEXT_PUBLIC_SUPABASE_URL" +
        " --override-name auth.anon_key=NEXT_PUBLIC_SUPABASE_ANON_KEY" +
        " --override-name auth.service_role_key=SUPABASE_SERVICE_ROLE_KEY",
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
  } catch {
    throw new Error("Supabase ne répond pas. Vérifiez que Docker Desktop est lancé, puis exécutez `pnpm db:start`.");
  }
  const values = Object.fromEntries(
    output
      .split(/\r?\n/)
      .map((line) => /^([A-Z0-9_]+)="?(.*?)"?$/.exec(line.trim()))
      .filter(Boolean)
      .map((match) => [match[1], match[2]]),
  );
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) {
    if (!values[key])
      throw new Error(`Clé ${key} introuvable dans « supabase status » (version de la CLI inattendue ?).`);
  }
  return {
    url: values.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: values.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    serviceRoleKey: values.SUPABASE_SERVICE_ROLE_KEY,
  };
}
