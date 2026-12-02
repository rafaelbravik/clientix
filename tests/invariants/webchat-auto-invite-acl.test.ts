import { describe, expect, it } from "vitest";

import { sql } from "./gov-helpers";

describe("convite automático WebChat: fronteira server-only", () => {
  it("mantém a tabela privada com RLS forçada e sem grants diretos", () => {
    const result = sql(`
      select
        (select relrowsecurity::text || '|' || relforcerowsecurity::text
           from pg_class where oid = 'public.webchat_auto_invites'::regclass) || '|' ||
        has_table_privilege('anon','public.webchat_auto_invites','SELECT')::text || ',' ||
        has_table_privilege('authenticated','public.webchat_auto_invites','SELECT')::text || ',' ||
        has_table_privilege('service_role','public.webchat_auto_invites','SELECT')::text || '|' ||
        has_table_privilege('anon','public.webchat_auto_invites','INSERT')::text || ',' ||
        has_table_privilege('authenticated','public.webchat_auto_invites','INSERT')::text || ',' ||
        has_table_privilege('service_role','public.webchat_auto_invites','INSERT')::text;
    `);

    expect(result).toBe("true|true|false,false,false|false,false,false");
  });

  it("libera a reserva somente pela função ao service_role", () => {
    const result = sql(`
      select
        has_function_privilege('anon','public.fn_webchat_auto_invite_reserve(uuid,uuid,text,timestamptz)','EXECUTE')::text || '|' ||
        has_function_privilege('authenticated','public.fn_webchat_auto_invite_reserve(uuid,uuid,text,timestamptz)','EXECUTE')::text || '|' ||
        has_function_privilege('service_role','public.fn_webchat_auto_invite_reserve(uuid,uuid,text,timestamptz)','EXECUTE')::text;
    `);

    expect(result).toBe("false|false|true");
  });
});
