import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { motivoDoErro, sql } from "./psql-transporte";

const ORG_A = "90710000-0000-4000-8000-000000000001";
const ORG_B = "90710000-0000-4000-8000-000000000002";
const USER_A = "90711111-1111-4000-8000-000000000001";

function erroComoTenant(userId: string, comando: string): string | null {
  try {
    sql(`
      set role authenticated;
      select set_config('request.jwt.claims', '{"sub":"${userId}"}', false);
      ${comando};
    `);
    return null;
  } catch (err) {
    return motivoDoErro(err);
  }
}

function esperaPermissionDenied(userId: string, comando: string): void {
  const erro = erroComoTenant(userId, comando);
  expect(erro, `authenticated executou "${comando}" sem erro`).not.toBeNull();
  expect(erro).toMatch(/permission denied for table instagram_oauth_nonces/i);
}

beforeAll(() => {
  sql(`
    insert into public.organizations (id, slug, legal_name, display_name, settings) values
      ('${ORG_A}', 'instagram-nonce-acl-a', 'Instagram nonce ACL A', 'Instagram nonce ACL A', '{}'::jsonb),
      ('${ORG_B}', 'instagram-nonce-acl-b', 'Instagram nonce ACL B', 'Instagram nonce ACL B', '{}'::jsonb)
      on conflict (id) do nothing;

    insert into auth.users (id, email)
      values ('${USER_A}', 'instagram-nonce-acl@invariant.test')
      on conflict (id) do nothing;

    insert into public.user_organizations (user_id, organization_id, role, accepted_at)
      values ('${USER_A}', '${ORG_A}', 'admin', now())
      on conflict (user_id, organization_id) do nothing;

    insert into public.instagram_oauth_nonces (nonce, organization_id, user_id, expira_em)
    values
      ('instagram-nonce-acl-a', '${ORG_A}', '${USER_A}', now() + interval '10 minutes'),
      ('instagram-nonce-acl-b', '${ORG_B}', '${USER_A}', now() + interval '10 minutes')
    on conflict (nonce) do nothing;
  `);
});

afterAll(() => {
  sql(`
    delete from public.instagram_oauth_nonces
     where nonce in ('instagram-nonce-acl-a', 'instagram-nonce-acl-b');
    delete from public.user_organizations
     where user_id = '${USER_A}' and organization_id = '${ORG_A}';
    delete from auth.users where id = '${USER_A}';
    delete from public.organizations where id in ('${ORG_A}', '${ORG_B}');
  `);
});

describe("instagram_oauth_nonces é estado OAuth exclusivo do servidor", () => {
  it("mantém RLS ligada e não publica policy para o PostgREST", () => {
    expect(
      sql(
        `select relrowsecurity from pg_class where oid = 'public.instagram_oauth_nonces'::regclass;`,
      ),
    ).toBe("t");
    expect(
      sql(
        `select count(*) from pg_policies where schemaname = 'public' and tablename = 'instagram_oauth_nonces';`,
      ),
    ).toBe("0");
  });

  it("não concede privilégio de tabela a anon nem authenticated", () => {
    for (const papel of ["anon", "authenticated"]) {
      expect(
        sql(`select has_table_privilege('${papel}', 'public.instagram_oauth_nonces', 'SELECT')
          or has_table_privilege('${papel}', 'public.instagram_oauth_nonces', 'INSERT')
          or has_table_privilege('${papel}', 'public.instagram_oauth_nonces', 'UPDATE')
          or has_table_privilege('${papel}', 'public.instagram_oauth_nonces', 'DELETE');`),
      ).toBe("f");
    }
  });

  it("um JWT de tenant não lê nem o próprio nonce nem um nonce de outra organização", () => {
    esperaPermissionDenied(
      USER_A,
      `select count(*) from public.instagram_oauth_nonces where organization_id = '${ORG_A}'`,
    );
    esperaPermissionDenied(
      USER_A,
      `select count(*) from public.instagram_oauth_nonces where organization_id = '${ORG_B}'`,
    );
  });

  it("um JWT de tenant não pode inserir nem alterar nonce OAuth", () => {
    esperaPermissionDenied(
      USER_A,
      `insert into public.instagram_oauth_nonces (nonce, organization_id, user_id, expira_em)
       values ('instagram-nonce-acl-forged', '${ORG_A}', '${USER_A}', now() + interval '10 minutes')`,
    );
    esperaPermissionDenied(
      USER_A,
      `update public.instagram_oauth_nonces set usado_em = now() where nonce = 'instagram-nonce-acl-a'`,
    );
  });

  it("service_role mantém as permissões necessárias para consumir o state OAuth", () => {
    expect(
      sql(`select has_table_privilege('service_role', 'public.instagram_oauth_nonces', 'INSERT');`),
    ).toBe("t");
    expect(
      sql(`select has_table_privilege('service_role', 'public.instagram_oauth_nonces', 'DELETE');`),
    ).toBe("t");
  });
});
