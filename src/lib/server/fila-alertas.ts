import { randomUUID } from 'node:crypto';
import { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } from '$app/env/private';
import { ErroBling, getOne } from './bling';
import { identificarModalidade } from './modalidade';

const prefixo = 'notylla:alertas:v1:';
const pendentes = prefixo + 'pendentes';
const alertas = prefixo + 'expressos';
const chegadas = prefixo + 'chegadas';
const trava = prefixo + 'trava';
const umDia = 86_400_000;

export function filaConfigurada() {
    return !!UPSTASH_REDIS_REST_URL && !!UPSTASH_REDIS_REST_TOKEN;
}

async function redis<T>(...comando: (string | number)[]): Promise<T> {
    if (!UPSTASH_REDIS_REST_URL || !UPSTASH_REDIS_REST_TOKEN) throw new Error('Fila não configurada.');
    const url = new URL(UPSTASH_REDIS_REST_URL);
    if (url.protocol !== 'https:') throw new Error('A fila precisa de HTTPS.');
    const resposta = await fetch(url, {
        method: 'POST',
        headers: {
            authorization: 'Bearer ' + UPSTASH_REDIS_REST_TOKEN,
            'content-type': 'application/json'
        },
        body: JSON.stringify(comando),
        cache: 'no-store',
        signal: AbortSignal.timeout(3_000)
    });
    if (!resposta.ok) throw new Error('Não foi possível acessar a fila.');
    const retorno = await resposta.json() as { result: T; error?: string };
    if (retorno.error || !('result' in retorno)) throw new Error('Falha no armazenamento da fila.');
    return retorno.result;
}

// Registra o ID e marca o pedido como recebido numa única operação.
// Reentregas do Bling recebem sucesso, mas não entram de novo na fila.
const enfileirar = `
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', ARGV[3])
if redis.call('ZADD', KEYS[2], 'NX', ARGV[2], ARGV[1]) == 1 then
  redis.call('ZADD', KEYS[1], ARGV[2], ARGV[1])
  return 1
end
return 0`;

export async function guardarPedido(id: string) {
    const agora = Date.now();
    await redis<number>('EVAL', enfileirar, 2, pendentes, chegadas, id, agora, agora - 7 * umDia);
}

// Só uma instância do site pode consultar um pedido por vez, mesmo em Vercel.
const reservar = `
if redis.call('GET', KEYS[2]) then return {} end
local ids = redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', ARGV[1], 'LIMIT', 0, 1)
if #ids == 0 then return {} end
redis.call('SET', KEYS[2], ARGV[2], 'PX', 45000)
return {ids[1], redis.call('ZSCORE', KEYS[3], ids[1]) or '0'}`;

// Concluir e salvar o alerta são atômicos: não dá para remover o pedido e perder o aviso.
const concluir = `
if redis.call('GET', KEYS[3]) ~= ARGV[1] then return 0 end
if ARGV[3] == 'adiar' then
  redis.call('ZADD', KEYS[1], ARGV[4], ARGV[2])
else
  if ARGV[3] == 'expressa' then
    redis.call('ZADD', KEYS[2], 'NX', ARGV[4], ARGV[2])
  end
  redis.call('ZREM', KEYS[1], ARGV[2])
end
redis.call('DEL', KEYS[3])
return 1`;

export async function processarProximoPedido(token: string): Promise<string | null> {
    const dono = randomUUID();
    const [id, recebido] = await redis<string[]>('EVAL', reservar, 3, pendentes, trava, chegadas, Date.now(), dono);
    if (!id) return null;

    let destino = 'concluir';
    let quando = Date.now();
    let aviso: string | null = null;
    if (quando - Number(recebido) < umDia) {
        try {
            const modalidade = identificarModalidade(await getOne(id, token));
            if (modalidade.tipo === 'pendente') {
                // O pedido pode chegar antes da modalidade. Volta para a fila, sem tocar o sino.
                destino = 'adiar';
                quando = Date.now() + 60_000;
            } else if (modalidade.tipo === 'expressa') {
                destino = 'expressa';
                quando = Date.now();
            }
        } catch (erro) {
            destino = 'adiar';
            const espera = erro instanceof ErroBling && erro.status === 429 ? erro.tentarEm ?? 60 : 60;
            quando = Date.now() + Math.max(60, espera) * 1_000;
            if (erro instanceof ErroBling && erro.status === 401) aviso = 'O Bling recusou o token. Renove o token no Vercel para continuar.';
            else if (erro instanceof ErroBling && erro.status === 429) aviso = 'O Bling pediu uma pausa. O pedido continua na fila.';
            else aviso = 'Uma consulta falhou. O pedido continua na fila para nova tentativa.';
        }
    }

    await redis<number>('EVAL', concluir, 3, pendentes, alertas, trava, dono, id, destino, quando);
    return aviso;
}

const listar = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
return redis.call('ZREVRANGE', KEYS[1], 0, -1, 'WITHSCORES')`;

export async function listarAlertas() {
    const valores = await redis<(string | number)[]>('EVAL', listar, 1, alertas, Date.now() - umDia);
    const lista: { id: string; hora: number }[] = [];
    for (let i = 0; i + 1 < valores.length; i += 2) {
        lista.push({ id: String(valores[i]), hora: Number(valores[i + 1]) });
    }
    return lista;
}
