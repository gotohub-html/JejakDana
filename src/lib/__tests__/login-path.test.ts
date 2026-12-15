import { expect, test } from "bun:test";
import { loginHref, safeNextPath } from "../login-path";

function destination(path: string) {
  const url = new URL(path, "https://example.test");
  const login = new URL(loginHref(url.pathname, url.searchParams), url);
  expect(login.pathname).toBe("/masuk");
  return safeNextPath(login.searchParams.get("next"));
}

test("masuk mempertahankan cek ulang, cek perbaikan dan hak jawab", () => {
  for (const path of [
    "/proyek/CM-01/cek?temuan=ver-cm01-3",
    "/proyek/CM-01/cek?perbaikan=id%2F1%26a%3Db",
    "/kelola?proyek=CM-10&tab=hak_jawab",
    "/kelola?proyek=CM-02&tab=pencairan",
    "/admin/moderasi",
    "/proyek/CM-01/lapor",
  ]) {
    expect(destination(path)).toBe(path);
  }
});

test("parameter lain dibuang tanpa mengubah permintaan cek yang ambigu", () => {
  expect(destination("/kelola?tab=termin&galat=1&code=abc")).toBe("/kelola?tab=termin");
  expect(destination("/proyek/CM-01?temuan=abc")).toBe("/proyek/CM-01");
  const path = "/proyek/CM-01/cek?temuan=a&temuan=b&perbaikan=c";
  expect(destination(path + "&ref=awal")).toBe(path);
});

test("halaman masuk tidak menumpuk next atau mengembalikan tujuan luar", () => {
  expect(destination("/masuk?next=%2Fkelola%3Ftab%3Dhak_jawab")).toBe("/kelola?tab=hak_jawab");
  for (const path of ["/masuk", "/masuk?next=/", "/masuk#lagi", "//example.test", "/\\example.test", "/\n/tujuan"]) {
    expect(safeNextPath(path)).toBe("/");
  }
});
