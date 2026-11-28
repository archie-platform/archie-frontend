import { getAssertion } from "@/accounts/accounts";
import { api, ApiError, type Approval } from "@/lib/api";

/** Answers an approval. The server asks for a fresh passkey assertion
 * (428) when approving an action that can't be undone; the person confirms
 * with their passkey and the answer is sent again with it. */
export async function answerApproval(id: string, approved: boolean): Promise<Approval> {
  try {
    return await api.answerApproval(id, approved);
  } catch (cause) {
    if (!(cause instanceof ApiError) || cause.status !== 428) throw cause;
  }
  const confirmation = await api.beginApprovalConfirmation(id);
  const credential = await getAssertion(confirmation.options);
  return api.answerApproval(id, approved, { token: confirmation.token, credential });
}
