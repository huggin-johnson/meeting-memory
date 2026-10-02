import { app, BrowserWindow, globalShortcut } from 'electron';
import { logger, IPC_CHANNELS, Intervention } from '@meeting-memory/shared';
import { createHudWindow, getHudWindow } from './windows/hudWindow';
import { registerIpcHandlers } from './ipc/registerIpc';

// Enforce single instance
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  logger.warn('Another instance of Meeting Memory is already running. Quitting.');
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = getHudWindow();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    logger.info('Electron app ready. Initializing Meeting Memory HUD...');

    // Register all IPC handlers first
    registerIpcHandlers();

    // Create and show HUD window
    createHudWindow();

    // Register global shortcut for explicit recovery (Ctrl + Space)
    try {
      const shortcut = 'CommandOrControl+Space';
      const registered = globalShortcut.register(shortcut, () => {
        logger.info(`Manual recovery triggered via global shortcut: ${shortcut}`);
        const win = getHudWindow();
        if (win && !win.isDestroyed()) {
          // Trigger fallback intervention
          const fallbackIntervention: Intervention = {
            id: `manual-${Date.now()}`,
            type: 'recovery',
            title: 'MANUAL RECOVERY',
            text: 'Why we chose Algolia',
            supportingPoints: ['Existing infrastructure', 'Lower DB load', 'Faster search'],
            confidence: 1.0,
            relevance: 1.0,
            urgency: 1.0,
            distractionCost: 0,
            sourceIds: ['slide-14'],
            createdAt: Date.now(),
          };
          win.webContents.send(IPC_CHANNELS.ON_INTERVENTION_UPDATE, fallbackIntervention);
        }
      });

      if (!registered) {
        logger.warn(`Failed to register global shortcut: ${shortcut}`);
      } else {
        logger.info(`Registered global shortcut successfully: ${shortcut}`);
      }
    } catch (err) {
      logger.error('Error registering global shortcut', err);
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createHudWindow();
      }
    });
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
