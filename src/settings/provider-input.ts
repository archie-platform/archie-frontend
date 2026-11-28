import type { ModelProviderInput } from "../lib/api.ts";

export interface ProviderValues {
  name: string;
  class: string;
  base_url: string;
  api_key_credential_id?: string;
}

export function providerInput(values: ProviderValues): ModelProviderInput {
  return {
    name: values.name.trim(),
    class: values.class,
    base_url: values.base_url.trim() || undefined,
    api_key_credential_id: values.api_key_credential_id,
  };
}

export function canCreateProvider(name: string, classId: string, baseURL: string, defaultBaseURL?: string): boolean {
  return !!name.trim() && !!classId && (!!baseURL.trim() || !!defaultBaseURL?.trim());
}
