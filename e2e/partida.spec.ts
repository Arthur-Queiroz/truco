import { type Browser, type Page, expect, test } from '@playwright/test';

async function novoJogador(browser: Browser, apelido: string, url = '/') {
  // contexto separado = localStorage separado = jogador diferente
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(url);
  await page.getByLabel('Seu apelido').fill(apelido);
  return page;
}

async function jogarUmaCartaSeForAVez(page: Page) {
  const carta = page.locator('.carta-mao:not(.inativa)').first();
  if (await carta.isVisible().catch(() => false)) {
    await carta.click();
    await carta.click().catch(() => {});
    return true;
  }
  return false;
}

test('criar sala, entrar pelo link, iniciar e jogar uma mão', async ({ browser }) => {
  const ana = await novoJogador(browser, 'Ana');
  await ana.getByRole('button', { name: 'Criar sala' }).click();
  await ana.getByRole('button', { name: '1x1' }).click();
  await ana.getByRole('dialog').getByRole('button', { name: 'Criar sala' }).click();
  await expect(ana).toHaveURL(/\/s\/[A-Z0-9]{5}$/);
  const link = ana.url();

  const bia = await novoJogador(browser, 'Bia', link);
  await bia.getByRole('button', { name: /^Entrar na sala [A-Z0-9]{5}$/ }).click();
  await expect(bia.getByText('Ana ★')).toBeVisible();

  await ana.getByRole('button', { name: /Sentar na cadeira 1/ }).click();
  await expect(ana.getByRole('button', { name: 'Começar partida' })).toBeDisabled();
  await bia.getByRole('button', { name: /Sentar na cadeira 2/ }).click();
  await ana.getByRole('button', { name: 'Começar partida' }).click();

  await expect(ana.locator('.carta-mao')).toHaveCount(3);
  await expect(bia.locator('.carta-mao')).toHaveCount(3);

  // joga até a primeira mão terminar (placar sai do 0 x 0 ou alguém pede truco)
  const placar = async () => (await ana.locator('.pontos').allTextContents()).map(Number);
  await expect(async () => {
    await jogarUmaCartaSeForAVez(ana);
    await jogarUmaCartaSeForAVez(bia);
    const [a, b] = await placar();
    expect(a + b).toBeGreaterThan(0);
  }).toPass({ timeout: 40_000, intervals: [700] });
});

test('sala privada não aparece na home', async ({ browser }) => {
  const ana = await novoJogador(browser, 'Ana');
  await ana.getByRole('button', { name: 'Criar sala' }).click();
  await ana.getByRole('dialog').getByLabel('Nome da sala').fill('Mesa secreta');
  await ana.getByRole('button', { name: 'Só com o link' }).click();
  await ana.getByRole('dialog').getByRole('button', { name: 'Criar sala' }).click();
  await expect(ana).toHaveURL(/\/s\//);

  const curioso = await novoJogador(browser, 'Curioso');
  await expect(curioso.getByRole('heading', { name: 'Mesas abertas' })).toBeVisible();
  await curioso.waitForTimeout(1000); // a lista chega pelo WebSocket
  await expect(curioso.getByText('Mesa secreta')).toHaveCount(0);
});
