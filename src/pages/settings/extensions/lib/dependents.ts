import type { Credential, Extension } from "@/lib/api";

export interface Dependent {
  kind: "installation" | "credential";
  label: string;
}

function refTo(engine: string, value: string): boolean {
  return value !== "stored" && value.startsWith(`${engine}:`);
}

export function dependentsOf(name: string, installations: Extension[], credentials: Credential[]): Dependent[] {
  const out: Dependent[] = [];
  for (const ext of installations) {
    if (ext.package === name && ext.scope !== "instance") {
      out.push({ kind: "installation", label: `${ext.name} (${ext.scope} installation)` });
    } else if (Object.entries(ext.settings).some(([key, value]) => key.endsWith("_ref") && refTo(name, value))) {
      out.push({ kind: "installation", label: `${ext.name} (secret reference)` });
    }
  }
  for (const credential of credentials) {
    if (Object.values(credential.fields).some((value) => refTo(name, value))) out.push({ kind: "credential", label: credential.name });
  }
  return out;
}
