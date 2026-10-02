import { test, expect } from '@playwright/test';
import path from 'path';
import { _electron as electron } from '@playwright/test';

test.describe('Meeting Memory HUD E2E Verification', () => {
  test('launches Electron HUD with secure settings and renders placeholder meeting', async () => {
    // Ensure ELECTRON_RUN_AS_NODE is stripped from child environment
    const cleanEnv: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) {
      if (key !== 'ELECTRON_RUN_AS_NODE' && value !== undefined) {
        cleanEnv[key] = value;
      }
    }
    cleanEnv['NODE_ENV'] = 'production';
    cleanEnv['TEST_PROD_BUILD'] = '1';

    const appPath = path.resolve(__dirname, '../../apps/desktop');
    const electronApp = await electron.launch({
      args: [appPath],
      env: cleanEnv,
    });

    const window = await electronApp.firstWindow();
    await window.waitForLoadState('domcontentloaded');

    // Title should be Meeting Memory
    const title = await window.title();
    expect(title).toBe('Meeting Memory');

    // Verify secure context (nodeIntegration: false, contextIsolation: true)
    const isNodeAvailable = await window.evaluate(() => {
      // @ts-expect-error test check
      return typeof process !== 'undefined' && typeof process.versions === 'object';
    });
    expect(isNodeAvailable).toBe(false);

    // Verify safe meetingMemory preload API is exposed
    const hasPreloadApi = await window.evaluate(() => {
      // @ts-expect-error test check
      return (
        typeof window.meetingMemory === 'object' &&
        typeof window.meetingMemory.getMeetingState === 'function'
      );
    });
    expect(hasPreloadApi).toBe(true);

    // Check meeting title is rendered
    const meetingTitleElement = window.locator('text=SEARCH DEMO');
    await expect(meetingTitleElement.first()).toBeVisible();

    // Check status pill LISTENING is rendered
    const statusPill = window.locator('text=LISTENING');
    await expect(statusPill.first()).toBeVisible();

    // Check proactive recovery cue is rendered
    const cueTitle = window.locator('text=YOU WERE SAYING...');
    await expect(cueTitle).toBeVisible();

    const cueText = window.locator('text=Why we chose Algolia');
    await expect(cueText).toBeVisible();

    await electronApp.close();
  });
});
