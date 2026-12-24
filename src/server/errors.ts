/** 利用者に見せる理由つきで、処理を断る */
export class RejectedError extends Error {
  override name = "RejectedError";
}
