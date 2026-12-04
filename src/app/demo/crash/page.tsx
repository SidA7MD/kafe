import { connection } from "next/server";

// A Server Component that crashes: captured by src/instrumentation.ts → onRequestError (server level).
export default async function CrashPage() {
  await connection();
  const expo = (await loadTemporaryExhibition()) as unknown as { title: string } | undefined;
  return <p>Exposition du jour : {expo!.title.toUpperCase()}</p>;
}

async function loadTemporaryExhibition() {
  return undefined; // the exhibition service returned nothing
}
