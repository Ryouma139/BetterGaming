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

/** 記事で選んだ商品と推しコメント */
export interface Pick {
  code: string;
  comment: string;
}

export const COMMENT_MAX = 100;

/** 紹介商品の選択欄。選んだ商品には推しコメント(任意)を書ける */
export const productPickerHtml = (products: PickProduct[], chosen: Map<string, string>, legend: string): string => `
  <fieldset class="picker">
    <legend>${esc(legend)}</legend>
    ${products.map(p => {
      const on = chosen.has(p.code);
      return `<div class="pick-row">
        <label class="pick"><input type="checkbox" name="products" value="${esc(p.code)}"${on ? " checked" : ""}>
          <span>${esc(p.name)}</span><small>${p.score}点</small></label>
        <input class="pick-comment" name="comment:${esc(p.code)}" maxlength="${COMMENT_MAX}" placeholder="推しコメント(任意・${COMMENT_MAX}文字まで)" value="${esc(chosen.get(p.code) ?? "")}"${on ? "" : " hidden"}>
      </div>`;
    }).join("") || `<p class="fine">掲載中の商品がありません。</p>`}
  </fieldset>`;

/** 紹介商品を MAX_PRODUCTS 個までに制限し、選んだ商品だけ推しコメント欄を出す */
export function bindProductLimit(form: HTMLFormElement, msg: HTMLElement): void {
  form.addEventListener("change", e => {
    const t = e.target as HTMLInputElement;
    if (t.name !== "products") return;
    if (t.checked && form.querySelectorAll('input[name="products"]:checked').length > MAX_PRODUCTS) {
      t.checked = false;
      msg.innerHTML = notice(`紹介できる商品は${MAX_PRODUCTS}つまでです。`, "warn");
    }
    const comment = t.closest(".pick-row")?.querySelector<HTMLInputElement>(".pick-comment");
    if (comment) comment.hidden = !t.checked;
  });
}

/** フォームから選んだ商品と推しコメントを読む(並びは画面の順) */
export function readPicks(form: HTMLFormElement): Pick[] {
  const fd = new FormData(form);
  return fd.getAll("products").map(String).map(code => ({
    code,
    comment: String(fd.get(`comment:${code}`) ?? "").trim().slice(0, COMMENT_MAX),
  }));
}

/** 記事の紹介商品を更新する。
    推薦の履歴(DB のトリガー)に余計な「取り下げ→追加」が残らないよう、全部消して入れ直すのではなく、
    外した商品だけ削除・新しく選んだ商品だけ追加・変わった推しコメントと並び順だけ更新する */
export async function replaceArticleProducts(articleId: string, picks: Pick[]): Promise<void> {
  if (!db) return;
  const codes = picks.map(p => p.code);
  const [cur, prods] = await Promise.all([
    db.from("article_products").select("product_id, position, comment").eq("article_id", articleId),
    codes.length ? db.from("products").select("id, code").in("code", codes) : Promise.resolve({ data: [], error: null }),
  ]);
  if (cur.error) throw cur.error;
  if (prods.error) throw prods.error;
  const idByCode = new Map(((prods.data ?? []) as { id: string; code: string }[]).map(p => [p.code, p.id]));
  const existing = new Map(((cur.data ?? []) as { product_id: string; position: number; comment: string }[]).map(r => [r.product_id, r]));
  const wanted = picks.flatMap((p, i) => (idByCode.has(p.code) ? [{ product_id: idByCode.get(p.code)!, position: i, comment: p.comment }] : []));
  const wantedIds = new Set(wanted.map(w => w.product_id));

  const removed = [...existing.keys()].filter(id => !wantedIds.has(id));
  if (removed.length) {
    const r = await db.from("article_products").delete().eq("article_id", articleId).in("product_id", removed);
    if (r.error) throw r.error;
  }
  for (const w of wanted) {
    const old = existing.get(w.product_id);
    if (!old) {
      const r = await db.from("article_products").insert({ article_id: articleId, ...w });
      if (r.error) throw r.error;
    } else if (old.position !== w.position || (old.comment ?? "") !== w.comment) {
      const r = await db.from("article_products").update({ position: w.position, comment: w.comment })
        .eq("article_id", articleId).eq("product_id", w.product_id);
      if (r.error) throw r.error;
    }
  }
}

/** 新しい記事の slug(URL の識別子) */
export const newSlug = (prefix: string): string => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
