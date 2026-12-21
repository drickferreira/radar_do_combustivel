import type { FastifyInstance } from 'fastify';
import { getPool } from '../db.js';

type ContatoBody = {
  tipo?: string;
  mensagem?: string;
  cidade?: string;
  email?: string;
  website?: string; // honeypot: humano não preenche
};

const TIPOS = new Set([
  'Sugestão',
  'Problema no app',
  'Informação errada de um posto',
  'Outro',
]);

async function enviarEmail(m: Required<Omit<ContatoBody, 'website'>>) {
  const key = process.env.RESEND_API_KEY;
  const destino = process.env.CONTATO_EMAIL;
  if (!key || !destino) {
    throw new Error(
      `configuração de e-mail ausente (RESEND_API_KEY=${key ? 'ok' : 'faltando'}, CONTATO_EMAIL=${destino ? 'ok' : 'faltando'})`,
    );
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'Radar do Combustível <onboarding@resend.dev>',
      to: [destino],
      reply_to: m.email || undefined,
      subject: `[Radar do Combustível] ${m.tipo}`,
      text: [
        `Tipo: ${m.tipo}`,
        `Cidade/UF: ${m.cidade || '-'}`,
        `E-mail do remetente: ${m.email || '-'}`,
        '',
        m.mensagem,
      ].join('\n'),
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Resend ${res.status}: ${body.slice(0, 300)}`);
  }
  return true;
}

export async function contatoRoutes(app: FastifyInstance) {
  app.post<{ Body: ContatoBody }>(
    '/contato',
    {
      config: { rateLimit: { max: 5, timeWindow: '1 hour' } },
      schema: {
        body: {
          type: 'object',
          required: ['tipo', 'mensagem'],
          properties: {
            tipo: { type: 'string', maxLength: 60 },
            mensagem: { type: 'string', minLength: 3, maxLength: 4000 },
            cidade: { type: 'string', maxLength: 120 },
            email: { type: 'string', maxLength: 200 },
            website: { type: 'string', maxLength: 200 },
          },
          additionalProperties: false,
        },
      },
    },
    async (req, reply) => {
      const b = req.body ?? {};
      if (b.website) return { ok: true }; // bot: finge sucesso
      const tipo = (b.tipo ?? '').trim();
      const mensagem = (b.mensagem ?? '').trim();
      const cidade = (b.cidade ?? '').trim();
      const email = (b.email ?? '').trim();
      if (!TIPOS.has(tipo) || mensagem.length < 3) {
        return reply.code(400).send({ error: 'Dados inválidos', statusCode: 400 });
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return reply.code(400).send({ error: 'E-mail inválido', statusCode: 400 });
      }

      await getPool().query(
        'INSERT INTO contato_mensagens (tipo, mensagem, cidade, email) VALUES ($1,$2,$3,$4)',
        [tipo, mensagem, cidade || null, email || null],
      );

      // E-mail é best-effort: a mensagem já está salva no banco.
      try {
        await enviarEmail({ tipo, mensagem, cidade, email });
      } catch (err) {
        app.log.error(err, 'falha ao enviar e-mail de contato');
      }
      return { ok: true };
    },
  );
}
