import { expect, it } from "vitest";
import { replaceFile } from "../src/node.js";

it("si otro programa tiene tomado el archivo, reintenta", () => {
  let times = 0;
  const busy = () => { if (++times < 4) throw Object.assign(new Error(), { code: "EPERM" }); };
  replaceFile("a", "b", busy);
  expect(times).toBe(4);
});
it("si no se libera nunca, avisa", () => {
  expect(() => replaceFile("a", "b", () => { throw Object.assign(new Error(), { code: "EPERM" }); })).toThrow();
});
it("por otro problema no espera", () => {
  let times = 0;
  expect(() => replaceFile("a", "b", () => { times++; throw Object.assign(new Error(), { code: "ENOENT" }); })).toThrow();
  expect(times).toBe(1);
});
