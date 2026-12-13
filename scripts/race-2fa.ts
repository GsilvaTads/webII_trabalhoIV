import 'dotenv/config';
import { createClient } from 'redis';
import { RedisTwoFactorChallengeStore } from '../src/adapters/redis/RedisTwoFactorChallengeStore.js';
import { RedisSessionStore } from '../src/adapters/redis/RedisSessionStore.js';
import { SystemClock } from '../src/adapters/time/SystemClock.js';
import { VerifyTwoFactorUseCase } from '../src/application/commands/VerifyTwoFactorUseCase.js';
import type { LoginAttemptWriter } from '../src/application/ports/LoginAttemptPorts.js';
import { loadConfig } from '../src/config.js';

async function main() {
  const config = loadConfig(process.env);
  const redisClient = createClient({ url: config.redis.url }) as unknown as ConstructorParameters<typeof RedisTwoFactorChallengeStore>[0];

  redisClient.on('error', (err) => {
    console.error('Erro no cliente Redis:', err.message);
  });

  await redisClient.connect();

  try {
    const clock = new SystemClock();
    const challengeStore = new RedisTwoFactorChallengeStore(redisClient, clock);
    const sessionStore = new RedisSessionStore(redisClient, clock);

    // Lookup mínimo para o teste de concorrência contra o Redis real
    const testUser = {
      id: 'race-test-user-id',
      email: 'race-test@example.com',
    };

    const userLookup = {
      async findByEmail(email: string) {
        return email === testUser.email ? testUser : null;
      },
    };

    const attemptWriter: LoginAttemptWriter = {
      async record(entry) {
        console.log('[AttemptWriter]', entry.status, entry.email);
      },
    };

    const verifyTwoFactorUseCase = new VerifyTwoFactorUseCase(
      userLookup,
      challengeStore,
      sessionStore,
      attemptWriter,
      clock,
      config.redis.sessionTtlSeconds,
      config.redis.maxCodeAttempts,
    );

    const challengeId = `race-${Date.now()}`;
    const code = '123456';
    const ttlSeconds = config.redis.twoFactorTtlSeconds;
    const expiresAtEpochSec = clock.nowSeconds() + ttlSeconds;

    // 1. Grava um desafio 2FA válido no Redis real com TTL
    await challengeStore.save(
      {
        challengeId,
        userId: testUser.id,
        email: testUser.email,
        code,
        expiresAtEpochSec,
      },
      ttlSeconds,
    );

    // 2. Dispara duas verificações simultâneas com o mesmo challengeId e code
    const [first, second] = await Promise.allSettled([
      verifyTwoFactorUseCase.execute({ challengeId, code }),
      verifyTwoFactorUseCase.execute({ challengeId, code }),
    ]);

    const fulfilled = [first, second].filter((r) => r.status === 'fulfilled');
    const rejected = [first, second].filter((r) => r.status === 'rejected');

    console.log('--- Resultado da disputa concorrente (Redis real) ---');
    console.log('Sucessos:', fulfilled.length);
    console.log('Falhas:', rejected.length);

    if (fulfilled.length > 0 && fulfilled[0].status === 'fulfilled') {
      console.log('Token emitido para o vencedor (expiresIn):', fulfilled[0].value.expiresIn);
    }
    if (rejected.length > 0 && rejected[0].status === 'rejected') {
      console.log('Erro da chamada perdedora:', rejected[0].reason instanceof Error ? rejected[0].reason.name : String(rejected[0].reason));
    }

    // Limpa a chave de tentativas caso tenha sido criada e garante consistência
    await challengeStore.invalidate(challengeId);

    if (fulfilled.length !== 1 || rejected.length !== 1) {
      throw new Error(
        `Esperado exatamente 1 sucesso e 1 falha, mas obtive ${fulfilled.length} sucesso(s) e ${rejected.length} falha(s).`,
      );
    }

    console.log('OK: apenas uma verificação venceu graças ao GETDEL atômico no Redis.');
  } finally {
    await redisClient.quit();
  }
}

main().catch((err) => {
  console.error('Falha no script de concorrência:', err);
  process.exit(1);
});