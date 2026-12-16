import test from "node:test";
import assert from "node:assert/strict";
import { normalize, inferFolder, create, edit } from "../src/model";
test("links repetidos sem perder variante", () => {
  assert.equal(
    normalize("www.site.com/produto?utm_source=ad&cor=preto&gclid=123#tamanho"),
    "https://www.site.com/produto?cor=preto#tamanho",
  );
  assert.notEqual(normalize("loja.com/?id=2"), normalize("loja.com/?id=1"));
});
test("rejeita links com segredo e protocolos inseguros", () => {
  for (const bad of [
    "javascript:alert(1)",
    "ftp://site.com",
    "http://user:secret@loja.com",
    "example.com/?token=secret",
    "localhost",
  ])
    assert.throws(() => normalize(bad));
});
test("categorias de compra", () => {
  for (const [text, folder] of [
    ["Tênis Nike", "Estilo"],
    ["Monitor OLED", "Tecnologia"],
    ["sephora.com.br", "Cuidados"],
    ["pendente", "Geral"],
  ])
    assert.equal(inferFolder(text), folder);
});
test("valida preço, identificação e campos de escrita", () => {
  assert.throws(() => create.parse({ url: "loja.com", priceCents: -1 }));
  assert.throws(() => edit.parse({ id: "01", state: "arquivado" }));
  assert.throws(() => create.parse({ url: "loja.com", userId: "outra conta" }));
});
