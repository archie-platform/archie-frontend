import { defineStore } from "pinia";
import { ref } from "vue";
import { errors } from "@/copy/errors";
import { api, describeError } from "@/lib/api";

export interface SecretEngine { name: string; version?: string; source: string }

export const useSecretEnginesStore = defineStore("secret-engines", () => {
  const engines = ref<SecretEngine[] | null>(null);
  const error = ref("");
  let generation = 0;
  async function load() {
    const current = ++generation;
    try {
      const accepted = await api.extensions("secret-engines");
      engines.value = accepted.map((e) => ({ name: e.name, version: e.version, source: e.path || e.url || "" }));
      if (current !== generation) return;
      error.value = "";
    } catch (cause) {
      if (current !== generation) return;
      error.value = describeError(cause, errors.common.unknown);
    }
  }
  return { engines, error, load };
});
