import { defineStore } from "pinia";
import { ref } from "vue";
import { errors } from "@/copy/errors";
import { api, describeError, type Extension } from "@/lib/api";

export type SecretEngine = Extension;

export const useSecretEnginesStore = defineStore("secret-engines", () => {
  const engines = ref<SecretEngine[] | null>(null);
  const error = ref("");
  const actionError = ref("");
  let generation = 0;
  async function load() {
    const current = ++generation;
    try {
      const accepted = await api.extensions("secret-engines");
      if (current !== generation) return;
      engines.value = accepted;
      error.value = "";
    } catch (cause) {
      if (current !== generation) return;
      error.value = describeError(cause, errors.common.unknown);
    }
  }
  async function override(id: string, scope: "org" | "person", off: boolean): Promise<void> {
    actionError.value = "";
    try {
      await api.putInstallationOverride(id, scope, off);
    } catch (cause) {
      actionError.value = describeError(cause, errors.common.unknown);
      return;
    }
    await load();
  }
  return { engines, error, actionError, load, override };
});
