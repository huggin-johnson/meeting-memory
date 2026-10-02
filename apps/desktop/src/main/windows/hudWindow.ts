import { BrowserWindow, screen } from 'electron';
import path from 'path';
import { HUD_DIMENSIONS, DEFAULT_HUD_SETTINGS, HudSettings, logger } from '@meeting-memory/shared';

let hudWindow: BrowserWindow | null = null;
let currentSettings: HudSettings = { ...DEFAULT_HUD_SETTINGS };

export function getHudWindow(): BrowserWindow | null {
  return hudWindow;
}

export function getCurrentSettings(): HudSettings {
  return currentSettings;
}

export function updateCurrentSettings(newSettings: Partial<HudSettings>): HudSettings {
  currentSettings = { ...currentSettings, ...newSettings };
  if (hudWindow) {
    applySettingsToWindow(hudWindow, currentSettings);
  }
  return currentSettings;
}

function applySettingsToWindow(win: BrowserWindow, settings: HudSettings): void {
  // Always on top
  win.setAlwaysOnTop(settings.alwaysOnTop, 'screen-saver');

  // Opacity
  win.setOpacity(Math.max(0.2, Math.min(1.0, settings.opacity)));

  // Windows Screen-Share Capture Protection (WDA_EXCLUDEFROMCAPTURE)
  try {
    win.setContentProtection(settings.captureProtection);
    logger.debug(`HUD content protection set to: ${settings.captureProtection}`);
  } catch (err) {
    logger.warn('Failed to set content protection on window', { error: String(err) });
  }

  // Click-through if enabled
  win.setIgnoreMouseEvents(settings.clickThrough, { forward: true });
}

export function createHudWindow(): BrowserWindow {
  if (hudWindow) {
    if (hudWindow.isMinimized()) hudWindow.restore();
    hudWindow.focus();
    return hudWindow;
  }

  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth } = primaryDisplay.workAreaSize;

  // Position in top-right corner with 24px margin
  const initialWidth = HUD_DIMENSIONS.DEFAULT_WIDTH;
  const initialHeight = HUD_DIMENSIONS.DEFAULT_HEIGHT;
  const initialX = Math.round(screenWidth - initialWidth - 24);
  const initialY = 48;

  hudWindow = new BrowserWindow({
    x: initialX,
    y: initialY,
    width: initialWidth,
    height: initialHeight,
    minWidth: HUD_DIMENSIONS.MIN_WIDTH,
    minHeight: HUD_DIMENSIONS.MIN_HEIGHT,
    maxWidth: HUD_DIMENSIONS.MAX_WIDTH,
    maxHeight: HUD_DIMENSIONS.MAX_HEIGHT,
    frame: false,
    transparent: true,
    hasShadow: true,
    alwaysOnTop: currentSettings.alwaysOnTop,
    skipTaskbar: false,
    backgroundColor: '#00000000',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, '../preload/index.js'),
    },
  });

  applySettingsToWindow(hudWindow, currentSettings);

  const isDev = process.env.NODE_ENV !== 'production' && !process.env.TEST_PROD_BUILD;
  const devServerPort = process.env.VITE_DEV_SERVER_PORT || 5173;

  if (isDev) {
    hudWindow.loadURL(`http://localhost:${devServerPort}`);
  } else {
    hudWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  hudWindow.on('closed', () => {
    hudWindow = null;
  });

  logger.info('HUD window initialized successfully');
  return hudWindow;
}

export function toggleHudCollapse(forceState?: boolean): boolean {
  if (!hudWindow) return false;

  const targetState = forceState !== undefined ? forceState : !currentSettings.collapsed;
  currentSettings.collapsed = targetState;

  const pos = hudWindow.getPosition();
  const size = hudWindow.getSize();
  const currentX = pos[0] ?? 0;
  const currentY = pos[1] ?? 0;
  const currentWidth = size[0] ?? HUD_DIMENSIONS.DEFAULT_WIDTH;

  if (targetState) {
    // Collapse to compact pill
    hudWindow.setSize(currentWidth, HUD_DIMENSIONS.COLLAPSED_HEIGHT, true);
  } else {
    // Expand to full HUD
    hudWindow.setSize(currentWidth, HUD_DIMENSIONS.DEFAULT_HEIGHT, true);
  }

  hudWindow.setPosition(currentX, currentY);
  return targetState;
}
