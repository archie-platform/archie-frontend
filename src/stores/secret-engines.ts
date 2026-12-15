import { defineStore } from "pinia";
import { ref } from "vue";
import { errors } from "@/copy/errors";
import { api, describeError, type ExtensionScope } from "@/lib/api";

export interface SecretEngine { name: string; version?: string; managed: boolean; scope: ExtensionScope }

export const useSecretEnginesStore = defineStore("secret-engines", () => {
  const engines = ref<SecretEngine[] | null>(null);
  const error = ref("");
  let generation = 0;
  async function load() {
    const current = ++generation;
    try {
      const accepted = await api.extensions("secret-engines");
      if (current !== generation) return;
      engines.value = accepted.map((e) => ({ name: e.name, version: e.version, managed: !!e.managed, scope: e.scope }));
      error.value = "";
    } catch (cause) {
      if (current !== generation) return;
      error.value = describeError(cause, errors.common.unknown);
    }
  }
  return { engines, error, load };
});
