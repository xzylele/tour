// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // supabase/functions เป็นโค้ด Deno (Edge Functions) ไม่ใช่ของแอป
    ignores: ['dist/*', 'supabase/functions/**'],
  },
]);
