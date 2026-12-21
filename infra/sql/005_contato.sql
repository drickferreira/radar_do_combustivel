-- Mensagens do formulário de contato do hotsite.
CREATE TABLE IF NOT EXISTS contato_mensagens (
  id BIGSERIAL PRIMARY KEY,
  tipo TEXT NOT NULL,
  mensagem TEXT NOT NULL,
  cidade TEXT,
  email TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
