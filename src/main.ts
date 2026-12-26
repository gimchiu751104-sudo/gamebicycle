import { TaiwanCyclingGame } from './game';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  if (!canvas || !uiRoot) {
    throw new Error('Missing #game-canvas or #ui-root');
  }

  // Wait briefly for offline font to be ready without blocking boot
  if (document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]);
  }

  const game = new TaiwanCyclingGame(canvas, uiRoot);
  await game.init();
}

void bootstrap();
