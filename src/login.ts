/* メールの確認コード(OTP)でのログインフォーム。「集まる」と管理画面で共通
   ① メールアドレスに確認コードを送る → ② 届いたコードを入力してログイン
   はじめての方は、この手順でアカウントも作られる(管理画面では、管理者でなければ入れない) */
import { db } from "./db";
import { notice } from "./ui";
import { esc } from "./util";

export function mountOtpLogin(container: HTMLElement, onSignedIn: () => void): void {
  container.innerHTML = `
    <form class="form" data-otp="send">
      <label>メールアドレス<input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>
      <button class="btn btn-gold" type="submit">確認コードを送る</button>
    </form>
    <form class="form" data-otp="verify" hidden>
      <p class="fine" data-otp="sent-to"></p>
      <label>確認コード<input name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456"></label>
      <div class="app-actions">
        <button class="btn btn-gold" type="submit">ログイン</button>
        <button class="btn btn-outline" type="button" data-otp="back">メールアドレスを入れ直す</button>
      </div>
    </form>
    <div data-otp="msg" role="status"></div>`;

  const sendForm = container.querySelector<HTMLFormElement>('[data-otp="send"]')!;
  const verifyForm = container.querySelector<HTMLFormElement>('[data-otp="verify"]')!;
  const msg = container.querySelector<HTMLElement>('[data-otp="msg"]')!;
  let email = "";

  sendForm.addEventListener("submit", async e => {
    e.preventDefault();
    if (!db) return;
    email = String(new FormData(sendForm).get("email") ?? "").trim();
    const btn = sendForm.querySelector("button")!;
    btn.disabled = true;
    const { error } = await db.auth.signInWithOtp({ email });
    btn.disabled = false;
    if (error) { msg.innerHTML = notice(`送信できませんでした: ${esc(error.message)}`, "warn"); return; }
    msg.innerHTML = "";
    container.querySelector('[data-otp="sent-to"]')!.textContent = `${email} に確認コードを送りました。メールに書かれたコードを入力してください。`;
    sendForm.hidden = true;
    verifyForm.hidden = false;
    verifyForm.querySelector<HTMLInputElement>('[name="code"]')!.focus();
  });

  container.querySelector('[data-otp="back"]')!.addEventListener("click", () => {
    verifyForm.hidden = true;
    sendForm.hidden = false;
    msg.innerHTML = "";
  });

  verifyForm.addEventListener("submit", async e => {
    e.preventDefault();
    if (!db) return;
    const token = String(new FormData(verifyForm).get("code") ?? "").replace(/\s/g, "");
    const btn = verifyForm.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    btn.disabled = true;
    const { error } = await db.auth.verifyOtp({ email, token, type: "email" });
    btn.disabled = false;
    if (error) { msg.innerHTML = notice(`ログインできませんでした: ${esc(error.message)}`, "warn"); return; }
    onSignedIn();
  });
}
