import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  containsVietnamese,
  intlLocale,
  localeCookieString,
  resolveLocale,
} from "../src/i18n/config.ts";

test("English is the default whenever no valid preference exists", () => {
  assert.equal(DEFAULT_LOCALE, "en");
  assert.equal(resolveLocale(undefined), "en");
  assert.equal(resolveLocale(""), "en");
  assert.equal(resolveLocale("fr"), "en");
  assert.equal(resolveLocale("VI"), "en");
  assert.equal(resolveLocale("vi"), "vi");
  assert.equal(resolveLocale("en"), "en");
});

test("the preference cookie is site-wide, long-lived and carries only the locale", () => {
  const cookie = localeCookieString("vi");
  assert.equal(LOCALE_COOKIE, "hm_locale");
  assert.match(cookie, /^hm_locale=vi; /);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /Max-Age=31536000/);
  assert.match(cookie, /SameSite=Lax/);
  assert.doesNotMatch(cookie, /HttpOnly|Domain=/i);
});

test("dates and numbers use a locale-specific Intl tag", () => {
  assert.equal(intlLocale("vi"), "vi-VN");
  assert.equal(intlLocale("en"), "en-GB");
});

test("Vietnamese backend text is recognised so English UI can substitute a translation", () => {
  assert.equal(containsVietnamese("Không tìm thấy endpoint"), true);
  assert.equal(containsVietnamese("Đã huỷ"), true);
  assert.equal(containsVietnamese("Room not found"), false);
  assert.equal(containsVietnamese("CANDIDATE_PPO #1"), false);
});
