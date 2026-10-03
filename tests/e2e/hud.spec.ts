import { test, expect } from '@playwright/test';
import path from 'path';
import { _electron as electron } from '@playwright/test';

test.describe('Meeting Memory HUD E2E Verification', () => {
  test('launches Electron HUD with secure settings, creates meeting and generates prep brief', async () => {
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
        typeof window.meetingMemory.getMeetingState === 'function' &&
        typeof window.meetingMemory.createMeeting === 'function' &&
        typeof window.meetingMemory.recoverAbandonedThought === 'function'
      );
    });
    expect(hasPreloadApi).toBe(true);

    // Verify initial demo title is rendered
    const meetingTitleElement = window.locator('text=SEARCH DEMO');
    await expect(meetingTitleElement.first()).toBeVisible();

    // Open Meeting Setup Modal
    const setupButton = window.locator('button[title="Meeting Setup & Prep Brief"]');
    await setupButton.click();

    // Verify Setup Modal is opened
    const setupHeading = window.locator('text=New Meeting Setup');
    await expect(setupHeading).toBeVisible();

    // Click "Prepare Meeting Brief"
    const prepareButton = window.locator('button:has-text("Prepare Meeting Brief")');
    await prepareButton.click();

    // Verify Pre-Meeting Brief is displayed
    const briefHeading = window.locator('text=Pre-Meeting Brief');
    await expect(briefHeading).toBeVisible();

    // Verify extracted sections
    const objectiveText = window.locator('text=Demonstrate the new search experience');
    await expect(objectiveText.first()).toBeVisible();

    const talkingPointsSection = window.locator('text=Key Talking Points');
    await expect(talkingPointsSection).toBeVisible();

    // Start meeting
    const startMeetingBtn = window.locator('button:has-text("Start Meeting HUD")');
    await startMeetingBtn.click();

    // Verify modal closes and meeting title updates to newly created meeting
    await expect(setupHeading).not.toBeVisible();
    const updatedTitle = window.locator('text=Sprint Demo — Search Improvements');
    await expect(updatedTitle.first()).toBeVisible();

    // Open Debug Monitor to verify Live Transcript UI
    const debugBtn = window.locator('button[title="Toggle Inspection / Debug Mode"]');
    await debugBtn.click();

    const liveTranscriptSection = window.locator('text=LIVE TRANSCRIPT');
    await expect(liveTranscriptSection).toBeVisible();

    const abandonedThoughtsSection = window.locator('text=ABANDONED THOUGHTS (UC4)');
    await expect(abandonedThoughtsSection).toBeVisible();

    const questionsSection = window.locator('text=QUESTIONS');
    await expect(questionsSection).toBeVisible();

    // Trigger canonical fumble simulation inside Debug Panel
    const simulateFumbleBtn = window.locator('button:has-text("Simulate Fumble")');
    await simulateFumbleBtn.click();

    // Wait for the simulated turn to appear in the transcript history
    const transcriptText = window.locator('text=The reason we chose Algolia was');
    await expect(transcriptText.first()).toBeVisible({ timeout: 10000 });

    // Also verify the second fumble utterance
    const fumbleUtterance = window.locator('text=uh basically so');
    await expect(fumbleUtterance.first()).toBeVisible({ timeout: 10000 });

    // Verify proactive recovery intervention is detected and displayed in debug monitor
    const activeIntervention = window.locator('text=ACTIVE INTERVENTION');
    await expect(activeIntervention.first()).toBeVisible({ timeout: 10000 });

    // Close debug panel via its close button and verify proactive recovery cue card is surfaced in HUD
    const closeDebugBtn = window.locator('button[title="Close Debug Monitor"]');
    await closeDebugBtn.click();
    const cueHeader = window.locator('text=YOU WERE SAYING...');
    await expect(cueHeader.first()).toBeVisible({ timeout: 10000 });

    // End meeting via header button
    const endMeetingBtn = window.locator('button[title="End Meeting"]');
    await expect(endMeetingBtn.first()).toBeVisible();
    await endMeetingBtn.click();

    // Verify canonical End Meeting prompt appears
    const endMeetingHeader = window.locator('text=Meeting ended.');
    await expect(endMeetingHeader.first()).toBeVisible({ timeout: 5000 });

    const discardedNotice = window.locator('text=Your live meeting data has been discarded.');
    await expect(discardedNotice.first()).toBeVisible({ timeout: 5000 });

    // Click "Save selected outcomes"
    const saveOutcomesBtn = window.locator('button:has-text("Save selected outcomes")');
    await expect(saveOutcomesBtn.first()).toBeVisible();
    await saveOutcomesBtn.click();

    // Verify feedback message
    const copiedMsg = window.locator('text=Outcomes copied to clipboard');
    await expect(copiedMsg.first()).toBeVisible({ timeout: 5000 });

    // Click "Discard everything"
    const discardBtn = window.locator('button:has-text("Discard everything")');
    await expect(discardBtn.first()).toBeVisible();
    await discardBtn.click();

    // Verify modal is dismissed
    await expect(endMeetingHeader).not.toBeVisible({ timeout: 5000 });

    await electronApp.close();
  });
});
