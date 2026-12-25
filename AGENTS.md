<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

# Project documents

Specs, plans, notes and the changelog live in `docs/`; `docs/README.md` explains the layout. Write them in Vietnamese, keeping Thai UI terms as they appear in the product.

These paths override the superpowers defaults. Do not create `docs/superpowers/`.

- **Specs / design docs** (brainstorming): `docs/specs/<topic>.md`, no date in the name. One file per topic: if one exists, update it instead of adding another. Keep the `Trạng thái: … Cập nhật: DD/MM/YYYY` line under the title current.
- **Implementation plans** (writing-plans): `docs/plans/YYYY-MM-DD-<feature>.md`, linking the spec they implement.
- **Notes**: `docs/notes/YYYY-MM-DD-<topic>.md` for decisions, findings and incidents whose reason is not obvious from the code.
- **Changelog**: when a change is noticeable to customers, staff or operators, add one line at the top of `docs/changelog.md` under today's date, in the same commit as the code. Skip refactors and test-only changes.

Small fixes need no spec or plan. Read the related spec before changing a feature that has one.

# Shared names

Reuse these before writing a new literal or helper. `apps/api/tests/test_conventions.py` and the type checker enforce most of it.

**API (`apps/api/maehai`): English and codes, never wording**
- The API does not know what people read. It sends codes, enum values and facts; the front ends put them into Thai or English.
- Refuse with `raise ApiError(409, msg.BELOW_RESERVED(reserved=4))`, never `HttpError`. The response is `{"code", "detail", "params"}`; `detail` is English for logs. See `core/errors.py`.
- A message is a constant in the app's `messages.py` (`core/messages.py` when several apps use it): `X = Message("X", "English text with {name}")`. The code is the constant's name and is part of the API: do not rename one lightly.
- Order events, the activity log and notices store facts in `data` (`amount_satang=…`), not sentences. `detail` is only for text a person typed.
- No `*_label` fields. Send the enum value.
- Thai is allowed only in `notifications/texts.py` (LINE messages go straight to people) and in seed data.
- `core/enums.py`: `Role`, `Perm`, `Audit`, `RunState`, `CampaignStatus`. An enum that belongs to one model stays beside it (`OrderStatus`, `OrderEventKind`, `Document.Kind`).
- Helpers: `core/money.py` (`format_thb`), `core/dates.py` (whole days in Thailand), `core/numbering.py` (order and slip numbers), `core/images.py` (uploads), `core/periods.py` (discount limits and dates), `core/auth.py` (`actor_of`), `payments/promptpay.py` (PromptPay numbers and QR), `payments/services.py` (`awaiting_refund`: the only place that says what is owed back), `payments/online.py` (`sync`: the only way a TrueMoney payment is settled), `reports/overview.py` (every sales figure staff see) with `reports/windows.py` (the days it covers and compares), `inventory/quantity.py`.

**Front ends**
- Enums and message codes come from the API: import them from `@maehai/api-client`. After changing one, run `pnpm gen:api`; TypeScript then reports every code or value without wording.
- Wording for codes and enum values: `packages/api-client/src/text/messages.ts` and `labels.ts`, Thai and English side by side. Use `noticeText`, `label`, `discountText`, `orderEventText`.
- `packages/ui`: money, dates, order status pills. Used by both the shop and the back office.
- Back office: `lib/queries.ts` (query keys, `useRefresh`), `lib/options.ts` with `<Options>`, `<BusyButton>`, `<CardTable>` (every list table: cards on phones), `lib/datetime.ts`, `lib/status.ts` (`orderPill`), `lib/auditLabels.ts`, `lib/unsaved.ts` (every long form), `lib/toast.ts` (success messages come from `meta.done` of the mutation).
