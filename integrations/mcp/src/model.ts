import { z } from "zod";
import { addHttpIfMissing } from "../../../apps/web/src/utils/url-validator";

export const state = z.enum(["quero", "comprei", "arquivado"]);
export const folderName = z
  .string()
  .trim()
  .min(1)
  .max(48)
  .regex(/^[^\x00-\x1F]+$/);
const title = z.string().trim().min(1).max(180);
const note = z.string().trim().max(1000);
const price = z.number().int().min(0).max(999999999).nullable();
export const create = z.strictObject({
  url: z.string().trim().min(3).max(4096),
  title: title.optional(),
  folder: folderName.optional(),
  note: note.optional(),
  priceCents: price.optional(),
  favorite: z.boolean().optional(),
});
export const edit = create
  .omit({ url: true })
  .extend({ id: z.uuid(), state: state.optional() });
export const filters = z.strictObject({
  q: z.string().trim().max(140).optional(),
  folder: folderName.optional(),
  state: state.optional(),
  favorite: z.boolean().optional(),
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).max(1000000).optional(),
});
export type NewItem = z.infer<typeof create>;
export type EditItem = z.infer<typeof edit>;
export type Item = Required<NewItem> & {
  id: string;
  state: z.infer<typeof state>;
  createdAt: string;
  source: "web" | "milo";
};
export type Folder = { name: string; count: number };
export class InputError extends Error {}
export function normalize(raw: string) {
  const input = raw.trim();
  if (
    /[\s\\\x00-\x1F]/.test(input) ||
    (/^[a-z][a-z0-9+.-]*:/i.test(input) && !/^https?:\/\//i.test(input))
  )
    throw new InputError("Use um endereço http ou https.");
  let u: URL;
  try {
    u = new URL(
      addHttpIfMissing(input.replace(/^https?:/i, (m) => m.toLowerCase())),
    );
  } catch {
    throw new InputError("Confira o endereço do link.");
  }
  if (
    !/^https?:$/.test(u.protocol) ||
    u.username ||
    u.password ||
    !u.hostname.includes(".") ||
    u.hostname.endsWith(".local")
  )
    throw new InputError("Use um link válido, sem credenciais.");
  if (
    [...u.searchParams.keys()].some((k) =>
      /^(access_token|token|signature|x-amz-signature|password|api_key|secret|id_token|refresh_token)$/i.test(
        k,
      ),
    )
  )
    throw new InputError("Use um link público, sem tokens de acesso.");
  // Keep meaningful parameters, variant selectors and hash-based routes.
  const kept = u.search
    .slice(1)
    .split("&")
    .filter(
      (k) => !/^(utm_[^=]*|fbclid|gclid|msclkid|mc_eid|igshid)=/i.test(k),
    );
  u.search = kept.join("&");
  if (u.href.length > 2048) throw new InputError("O link é muito longo.");
  return u.href;
}
export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export function inferFolder(s: string) {
  const categories: [string, RegExp][] = [
    [
      "Cuidados",
      /perfume|fragrancia|parfum|sephora|skincare|cosmetico|hidratante/,
    ],
    [
      "Tecnologia",
      /monitor|teclado|notebook|macbook|mouse|headphone|fone\b|smartphone|iphone|apple\.com|camera|placa de video|kabum|ipad|oled/,
    ],
    [
      "Casa",
      /cadeira|sofa|mesa\b|decoracao|luminaria|cozinha|colchao|cafeteira|moveis/,
    ],
    [
      "Estilo",
      /tenis|sneaker|calcado|camisa|camiseta|calca|moletom|oculos|roupa|jaqueta|vestuario|relogio|nike\.com/,
    ],
    ["Livros", /livro|livraria|kindle|books?|editora/],
    ["Viagens", /voo|passagem|airbnb|hotel|booking\.com|hospedagem|viagem/],
  ];
  const text = fold(s);
  return categories.find(([, re]) => re.test(text))?.[0] ?? "Geral";
}
export function suggestTitle(url: string) {
  const u = new URL(url),
    slug = u.pathname.split("/").filter(Boolean).pop() || "";
  let pretty = slug;
  try {
    pretty = decodeURIComponent(slug);
  } catch {}
  if (!pretty.includes("-") || pretty.length > 130)
    return u.hostname.replace(/^www\./, "");
  return pretty
    .replace(/\.(html?|php)$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/^./, (s) => s.toUpperCase());
}
