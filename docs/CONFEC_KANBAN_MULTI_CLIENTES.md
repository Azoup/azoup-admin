# Tickets Confec — vários clientes por card

## Migration

Rode no Supabase compartilhado:

`supabase/sql/migration_confec_kanban_card_clientes.sql`

## Modelo

- `confec_kanban_cards.cliente_id` continua sendo o **principal** (pendência / compatibilidade).
- `confec_kanban_card_clientes` guarda **todos** os clientes do ticket (principal incluso, `position` 0 = primeiro).
- No formulário: multi-select; o primeiro selecionado vira o principal.
