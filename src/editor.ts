/* 記事の編集フォームの部品。「集まる」(寄稿者)と管理画面で共通 */
import { db } from "./db";
import type { ArticleSection } from "./types";
import { notice } from "./ui";
import { esc } from "./util";

export const KINDS = ["観戦記", "商品紹介", "比較・選び方", "知識・情報", "ライフスタイル"];
export const MAX_PRODUCTS = 6;

/** 紹介商品の選択肢 */
export interface PickProduct {
  code: string;
  name: string;
  score: number;
}

export const kindOptions = (current?: string): string => {
  const list = current && !KINDS.includes(current) ? [current, ...KINDS] : KINDS;
  return list.map(k => `<option${current === k ? " selected" : ""}>${esc(k)}</option>`).join("");
};

export const sectionEditorHtml = (s: Partial<ArticleSection> = {}): string => `
  <fieldset class="sec-editor">
    <legend>セクション</legend>
    <label>見出し<input name="heading" maxlength="60" value="${esc(s.heading ?? "")}"></label>
    <label>本文(空行で段落を分けます)<textarea name="body" rows="6">${esc((s.body ?? []).join("\n\n"))}</textarea></label>
    <label>箇条書き(任意・1行に1つ)<textarea name="points" rows="3">${esc((s.points ?? []).join("\n"))}</textarea></label>
    <label>ワンポイント(任意)<input name="tip" maxlength="200" value="${esc(s.tip ?? "")}"></label>
    <button class="btn-link" type="button" data-remove-sec>このセクションを削除</button>
  </fieldset>`;

/** セクション一覧の HTML(id="sec-list")と追加ボタン(id="add-sec") */
export const sectionsHtml = (sections: ArticleSection[]): string => `
  <div id="sec-list">${(sections.length ? sections : [{}]).map(sectionEditorHtml).join("")}</div>
  <button class="btn btn-outline" type="button" id="add-sec">+ セクションを追加</button>`;

export function bindSections(root: HTMLElement): void {
  const list = root.querySelector<HTMLElement>("#sec-list")!;
  root.querySelector("#add-sec")!.addEventListener("click", () => list.insertAdjacentHTML("beforeend", sectionEditorHtml()));
  list.addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest("[data-remove-sec]");
    if (b && list.children.length > 1) b.closest("fieldset")?.remove();
  });
}

export function readSections(root: HTMLElement): ArticleSection[] {
  return [...root.querySelectorAll<HTMLFieldSetElement>("#sec-list .sec-editor")].flatMap(fs => {
    const v = (n: string) => (fs.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${n}"]`)?.value ?? "").trim();
    const heading = v("heading");
    const body = v("body").split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
    const points = v("points").split("\n").map(t => t.trim()).filter(Boolean);
    const tip = v("tip");
    if (!heading && body.length === 0) return [];
    return [{ heading, body, ...(points.length ? { points } : {}), ...(tip ? { tip } : {}) }];
  });
}

export const productPickerHtml = (products: PickProduct[], chosen: Set<string>, legend: string): string => `
  <fieldset class="picker">
    <legend>${esc(legend)}</legend>
    ${products.map(p => `<label class="pick"><input type="checkbox" name="products" value="${esc(p.code)}"${chosen.has(p.code) ? " checked" : ""}>
      <span>${esc(p.name)}</span><small>${p.score}点</small></label>`).join("") || `<p class="fine">掲載中の商品がありません。</p>`}
  </fieldset>`;

/** 紹介商品を MAX_PRODUCTS 個までに制限する */
export function bindProductLimit(form: HTMLFormElement, msg: HTMLElement): void {
  form.addEventListener("change", e => {
    const t = e.target as HTMLInputElement;
    if (t.name === "products" && t.checked && form.querySelectorAll('input[name="products"]:checked').length > MAX_PRODUCTS) {
      t.checked = false;
      msg.innerHTML = notice(`紹介できる商品は${MAX_PRODUCTS}つまでです。`, "warn");
    }
  });
}

/** 記事の紹介商品を、選んだ順に入れ替える */
export async function replaceArticleProducts(articleId: string, codes: string[]): Promise<void> {
  if (!db) return;
  const del = await db.from("article_products").delete().eq("article_id", articleId);
  if (del.error) throw del.error;
  if (!codes.length) return;
  const { data, error } = await db.from("products").select("id, code").in("code", codes);
  if (error) throw error;
  const idByCode = new Map((data as { id: string; code: string }[]).map(p => [p.code, p.id]));
  const rows = codes.flatMap((c, i) => (idByCode.has(c) ? [{ article_id: articleId, product_id: idByCode.get(c)!, position: i }] : []));
  const ins = await db.from("article_products").insert(rows);
  if (ins.error) throw ins.error;
}

/** 新しい記事の slug(URL の識別子) */
export const newSlug = (prefix: string): string => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
